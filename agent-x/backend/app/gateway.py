import json
import secrets
import sqlite3
import time
from contextlib import contextmanager
from uuid import uuid4

from .security import Vault, canonical, did, verify
from .observer import Observer
from .models import database

ACTIONS = {"read": 1, "acknowledge": 2}
DOCS = {
    "project": (1, "Project Report", "Agent X Labs approved the local passport pilot."),
    "budget": (
        2,
        "Budget Summary",
        "The synthetic test allocation is 500 development units.",
    ),
    "policy": (
        4,
        "Access Policy",
        "Read access requires a current mission and a verified signature.",
    ),
}


class Gateway:
    def __init__(self, path, chain, recover):
        self.path, self.chain, self.recover = path, chain, recover
        self.vault = Vault(path)
        self.observer = Observer(path)
        self.engine = database(path / "gateway.sqlite")
        with self.db() as db:
            db.executemany(
                "INSERT OR IGNORE INTO documents VALUES(?,?,?)",
                [(k, v[1], v[2]) for k, v in DOCS.items()],
            )

    @contextmanager
    def db(self):
        connection = self.engine.raw_connection()
        db = connection.driver_connection
        db.row_factory = sqlite3.Row
        try:
            db.execute("BEGIN IMMEDIATE")
            yield db
            db.commit()
        except BaseException:
            db.rollback()
            raise
        finally:
            connection.close()

    def prepare(self, owner, name, purpose, kind):
        pub, enc = self.vault.issue()
        now = int(time.time())
        cred = dict(
            version=1,
            issuer=owner,
            id=did(bytes.fromhex(pub)),
            publicKey=pub,
            name=name,
            purpose=purpose,
            kind=kind,
            created=now,
            expiry=now + 86400 * 30,
            chainId=31337,
            registry=self.chain.config["address"],
            instance=self.chain.config["instance"],
        )
        with self.db() as db:
            db.execute(
                "INSERT INTO agents VALUES(?,?,?,?,?,NULL,NULL)",
                (cred["id"], owner, pub, enc, canonical(cred).decode()),
            )
        return cred

    def credential_ok(self, credential, proof):
        c = credential
        try:
            owner, key, expiry, revoked = self.chain.identity(c["publicKey"])
            return (
                owner == c["issuer"] == self.recover(canonical(c).decode(), proof)
                and c["registry"] == self.chain.config["address"]
                and c["instance"] == self.chain.config["instance"]
                and c["chainId"] == 31337
                and key.hex() == c["publicKey"]
                and c["id"] == did(key)
                and int(time.time()) < c["expiry"] == expiry
                and not revoked
            )
        except Exception:
            return False

    def challenge(self, agent, grant, action, resource):
        p = dict(
            nonce=secrets.token_hex(32),
            agent=agent,
            grant=grant,
            action=action,
            resource=resource,
            chainId=31337,
            registry=self.chain.config["address"],
            instance=self.chain.config["instance"],
            expires=int(time.time()) + 45,
        )
        with self.db() as db:
            if not db.execute(
                "SELECT 1 FROM agents WHERE did=? AND proof IS NOT NULL", (agent,)
            ).fetchone():
                raise ValueError("Registered passport required")
            db.execute(
                "INSERT INTO challenges(nonce,payload) VALUES(?,?)",
                (p["nonce"], canonical(p).decode()),
            )
        return p

    def authorize(self, agent, p):
        if not self.credential_ok(json.loads(agent["credential"]), agent["proof"]):
            return False, "Passport invalid or registry unavailable"
        try:
            valid = self.chain.allowed(
                agent["pub"], p["grant"], ACTIONS[p["action"]], DOCS[p["resource"]][0]
            )
        except Exception:
            return False, "Chain verification unavailable"
        return valid, (
            "Mission verified" if valid else "Mission inactive or outside scope"
        )

    def perform(self, db, p, request):
        if p["action"] == "read":
            return db.execute(
                "SELECT content FROM documents WHERE id=?", (p["resource"],)
            ).fetchone()[0]
        db.execute(
            "INSERT INTO acknowledgements VALUES(?,?,?)",
            (request, p["resource"], p["agent"]),
        )
        return "Acknowledgement recorded"

    def record(self, db, agent, p, sig, decision, reason, risk, stages, prior=None):
        request = str(uuid4())
        outcome = (
            self.perform(db, p, request)
            if decision == "allowed"
            else "No document operation executed"
        )
        body = dict(
            requestId=request,
            agent=p["agent"],
            owner=agent["owner"],
            grant=p["grant"],
            action=p["action"],
            resource=p["resource"],
            timestamp=int(time.time()),
            decision=decision,
            reason=reason,
            risk=risk,
            outcome=outcome,
            signedRequest={"payload": p, "signature": sig},
            stages=stages,
            reviewOf=prior,
        )
        receipt = self.vault.seal(body)
        db.execute(
            "INSERT INTO audit VALUES(?,?,?,?,?,?,?)",
            (
                request,
                agent["owner"],
                p["agent"],
                p["resource"],
                decision,
                body["timestamp"],
                canonical(receipt).decode(),
            ),
        )
        return receipt

    def submit(self, p, sig):
        with self.db() as db:
            agent = db.execute(
                "SELECT * FROM agents WHERE did=? AND proof IS NOT NULL", (p["agent"],)
            ).fetchone()
            if not agent:
                raise ValueError("Unknown identity")
            row = db.execute(
                "SELECT * FROM challenges WHERE nonce=?", (p["nonce"],)
            ).fetchone()
            stages = ["Identity received"]
            valid = False
            if not row or json.loads(row["payload"]) != p:
                reason = "Challenge mismatch"
            elif row["used"]:
                reason = "Challenge already consumed"
            elif int(time.time()) >= p["expires"]:
                reason = "Challenge expired"
            elif not verify(agent["pub"], p, sig):
                reason = "Invalid agent signature"
            else:
                db.execute("UPDATE challenges SET used=1 WHERE nonce=?", (p["nonce"],))
                stages += ["Challenge matched", "Signature verified"]
                valid, reason = self.authorize(agent, p)
            risk = {"category": "unassessed"}
            decision = "denied"
            if valid:
                stages.append("Mission validated")
                rows = db.execute(
                    "SELECT resource,decision FROM audit WHERE did=? AND ts>? ORDER BY rowid",
                    (p["agent"], int(time.time()) - 60),
                ).fetchall()
                risk = self.observer.assess(rows, p["resource"])
                stages.append("Risk assessed")
                decision = "held" if risk["category"] == "review" else "allowed"
                reason = (
                    "Behaviour requires owner review" if decision == "held" else reason
                )
            receipt = self.record(
                db, agent, p, sig, decision, reason, risk, stages + [decision]
            )
            if decision == "held":
                db.execute(
                    "INSERT INTO reviews VALUES(?,?,?,?)",
                    (
                        receipt["body"]["requestId"],
                        agent["owner"],
                        canonical(receipt).decode(),
                        "pending",
                    ),
                )
            return receipt

    def review(self, owner, request, approve):
        with self.db() as db:
            row = db.execute(
                "SELECT * FROM reviews WHERE id=? AND owner=? AND state='pending'",
                (request, owner),
            ).fetchone()
            if not row:
                raise ValueError("No pending review")
            body = json.loads(row["payload"])["body"]
            p = body["signedRequest"]["payload"]
            agent = db.execute(
                "SELECT * FROM agents WHERE did=?", (p["agent"],)
            ).fetchone()
            valid, reason = (
                self.authorize(agent, p) if approve else (False, "Declined by owner")
            )
            decision = "allowed" if valid else "denied"
            receipt = self.record(
                db,
                agent,
                p,
                body["signedRequest"]["signature"],
                decision,
                reason,
                body["risk"],
                ["Owner reviewed", reason, decision],
                request,
            )
            db.execute("UPDATE reviews SET state=? WHERE id=?", (decision, request))
            return receipt
