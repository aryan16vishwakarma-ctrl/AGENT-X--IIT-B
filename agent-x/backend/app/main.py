import asyncio
import hashlib
import json
import os
import secrets
import time
from typing import Literal
from pathlib import Path

from fastapi import (
    Depends,
    FastAPI,
    Header,
    HTTPException,
    WebSocket,
    WebSocketDisconnect,
)
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from web3 import Web3

from .chain import Chain, ROOT, recover
from .gateway import Gateway
from .security import canonical

chain = Chain()
gateway = Gateway(ROOT / "runtime" / chain.config["instance"], chain, recover)
app = FastAPI(title="Agent X Labs")
origins = [
    f"http://{host}:{os.getenv('FRONTEND_PORT','5173')}"
    for host in ("localhost", "127.0.0.1")
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.exception_handler(ValueError)
async def bad_input(request, exc):
    from fastapi.responses import JSONResponse

    return JSONResponse(status_code=400, content={"detail": str(exc)})


def lookup(db, query, args=()):
    row = db.execute(query, args).fetchone()
    if not row:
        raise HTTPException(404, "Record unavailable")
    return row


def owner(authorization: str = Header(default="")):
    hashed = hashlib.sha256(authorization.removeprefix("Bearer ").encode()).hexdigest()
    with gateway.db() as db:
        row = db.execute(
            "SELECT owner FROM sessions WHERE token=? AND expiry>?",
            (hashed, int(time.time())),
        ).fetchone()
        if not row:
            raise HTTPException(401, "Connect and sign with your local wallet")
        return row[0]


class Wallet(BaseModel):
    address: str = Field(max_length=42)


class Login(BaseModel):
    nonce: str = Field(max_length=128)
    signature: str = Field(max_length=256)


@app.post("/api/auth/challenge")
def login_challenge(w: Wallet):
    address = Web3.to_checksum_address(w.address)
    nonce = secrets.token_hex(32)
    expiry = int(time.time()) + 90
    message = f"Agent X local sign-in\nOwner {address}\nRegistry {chain.config['address']}\nChain 31337\nNonce {nonce}\nExpires {expiry}"
    with gateway.db() as db:
        db.execute(
            "INSERT INTO auth VALUES(?,?,?,?)", (nonce, address, message, expiry)
        )
    return dict(nonce=nonce, message=message)


@app.post("/api/auth/verify")
def login(data: Login):
    with gateway.db() as db:
        row = lookup(
            db,
            "SELECT * FROM auth WHERE nonce=? AND expiry>?",
            (data.nonce, int(time.time())),
        )
        if recover(row["message"], data.signature) != row["owner"]:
            raise HTTPException(403, "Incorrect signature")
        db.execute("DELETE FROM auth WHERE nonce=?", (data.nonce,))
        token = secrets.token_urlsafe(32)
        db.execute(
            "INSERT INTO sessions VALUES(?,?,?)",
            (
                hashlib.sha256(token.encode()).hexdigest(),
                row["owner"],
                int(time.time()) + 3600,
            ),
        )
        return {"token": token, "owner": row["owner"]}


class Profile(BaseModel):
    name: str = Field(min_length=1, max_length=48)
    purpose: str = Field(min_length=1, max_length=120)
    kind: str = Field(default="Assistant", max_length=40)


@app.post("/api/agents")
def prepare(data: Profile, address=Depends(owner)):
    return gateway.prepare(address, data.name, data.purpose, data.kind)


class Finish(BaseModel):
    signature: str = Field(max_length=256)
    tx: str = Field(pattern=r"^0x[0-9a-fA-F]{64}$")


@app.post("/api/agents/{did}/confirm")
def confirm(did: str, data: Finish, address=Depends(owner)):
    with gateway.db() as db:
        row = lookup(db, "SELECT * FROM agents WHERE owner=? AND did=?", (address, did))
        cred = json.loads(row["credential"])
        if not gateway.credential_ok(cred, data.signature):
            raise ValueError("Owner proof or on-chain identity check failed")
        receipt = chain.web.eth.get_transaction_receipt(data.tx)
        events = chain.contract.events.Registered().process_receipt(receipt)
        if receipt.status != 1 or not any(
            e.address == chain.contract.address
            and e.args.agent == chain.key_id(row["pub"])
            and e.args.owner == address
            for e in events
        ):
            raise ValueError("Registration transaction does not match passport")
        db.execute(
            "UPDATE agents SET proof=?, tx=? WHERE did=?",
            (data.signature, data.tx, did),
        )
    return {"registered": True}


@app.get("/api/agents")
def agents(address=Depends(owner)):
    with gateway.db() as db:
        rows = db.execute(
            "SELECT credential,proof,tx FROM agents WHERE owner=? AND proof IS NOT NULL ORDER BY rowid",
            (address,),
        ).fetchall()
    return [
        dict(
            credential=json.loads(r[0]),
            proof=r[1],
            tx=r[2],
            verified=gateway.credential_ok(json.loads(r[0]), r[1]),
        )
        for r in rows
    ]


@app.get("/api/agents/{did}")
def passport(did: str, address=Depends(owner)):
    return next((a for a in agents(address) if a["credential"]["id"] == did), None) or (
        _ for _ in ()
    ).throw(HTTPException(404, "Unknown agent"))


class Credential(BaseModel):
    credential: dict
    proof: str


@app.post("/api/agents/{did}/verify")
def verify_pass(did: str, data: Credential):
    return {
        "valid": data.credential.get("id") == did
        and gateway.credential_ok(data.credential, data.proof)
    }


@app.get("/api/network")
@app.get("/api/missions")
def missions(address=Depends(owner)):
    with gateway.db() as db:
        keys = {
            "0x" + chain.key_id(r["pub"]).hex(): r["did"]
            for r in db.execute(
                "SELECT * FROM agents WHERE owner=? AND proof IS NOT NULL", (address,)
            )
        }
    return [dict(**g, agent=keys[g["key"]]) for g in chain.grants() if g["key"] in keys]


class GrantInput(BaseModel):
    agent: str
    actions: int = Field(ge=1, le=3)
    resources: int = Field(ge=1, le=7)
    expiry: int = Field(gt=0, lt=2**63)
    depth: int = Field(ge=0, le=2)


def tx(method, args):
    return {"to": chain.contract.address, "method": method, "args": args}


def grant_args(data, address):
    with gateway.db() as db:
        a = lookup(
            db,
            "SELECT * FROM agents WHERE owner=? AND did=? AND proof IS NOT NULL",
            (address, data.agent),
        )
    cred = json.loads(a["credential"])
    if (
        not gateway.credential_ok(cred, a["proof"])
        or not time.time() < data.expiry <= cred["expiry"]
    ):
        raise ValueError("An active agent and valid mission expiry are required")
    return [
        "0x" + chain.key_id(a["pub"]).hex(),
        data.actions,
        data.resources,
        data.expiry,
        data.depth,
    ]


@app.post("/api/missions")
def issue(data: GrantInput, address=Depends(owner)):
    return tx("issueGrant", grant_args(data, address))


@app.post("/api/missions/{grant}/delegate")
def delegate(grant: int, data: GrantInput, address=Depends(owner)):
    parent = next(
        (g for g in missions(address) if g["id"] == grant and g["active"]), None
    )
    if (
        not parent
        or data.depth >= parent["remaining"]
        or data.expiry > parent["expiry"]
        or data.actions & ~parent["actions"]
        or data.resources & ~parent["resources"]
    ):
        raise ValueError("Delegation exceeds an active parent permission")
    return tx("delegateGrant", [grant] + grant_args(data, address))


@app.post("/api/missions/{grant}/revoke")
def revoke_grant(grant: int, address=Depends(owner)):
    if not any(g["id"] == grant for g in missions(address)):
        raise HTTPException(403, "Own mission required")
    return tx("revokeGrant", [grant])


class Intent(BaseModel):
    agent: str = Field(max_length=100)
    grant: int = Field(gt=0, lt=2**63)
    action: Literal["read", "acknowledge"]
    resource: Literal["project", "budget", "policy"]


class Payload(Intent):
    nonce: str = Field(pattern="^[a-f0-9]{64}$")
    expires: int
    chainId: int
    registry: str = Field(max_length=42)
    instance: str = Field(max_length=64)


class Signed(BaseModel):
    payload: Payload
    signature: str = Field(max_length=128)


@app.post("/api/challenge")
def challenge(data: Intent):
    return gateway.challenge(**data.model_dump())


@app.post("/api/demo/sign")
def demo_sign(data: Payload, address=Depends(owner)):
    p = data.model_dump()
    with gateway.db() as db:
        row = lookup(
            db,
            "SELECT encrypted FROM agents WHERE did=? AND owner=?",
            (p["agent"], address),
        )
        matched = lookup(
            db, "SELECT payload FROM challenges WHERE nonce=?", (p["nonce"],)
        )
        if json.loads(matched[0]) != p:
            raise ValueError("Unrecognized challenge")
        return {"signature": gateway.vault.sign(row[0], p)}


@app.post("/api/actions")
def execute(data: Signed):
    return gateway.submit(data.payload.model_dump(), data.signature)


@app.get("/api/security/events")
@app.get("/api/audit")
def audit(address=Depends(owner)):
    with gateway.db() as db:
        return [
            json.loads(r[0])
            for r in db.execute(
                "SELECT receipt FROM audit WHERE owner=? ORDER BY rowid DESC",
                (address,),
            )
        ]


@app.get("/api/audit/{request}")
def evidence(request: str, address=Depends(owner)):
    with gateway.db() as db:
        return json.loads(
            lookup(
                db,
                "SELECT receipt FROM audit WHERE owner=? AND id=?",
                (address, request),
            )[0]
        )


@app.post("/api/audit/verify")
def verify_receipt(data: dict):
    return {"valid": gateway.vault.check(data)}


@app.get("/api/security/reviews")
def reviews(address=Depends(owner)):
    with gateway.db() as db:
        return [
            json.loads(r[0])
            for r in db.execute(
                "SELECT payload FROM reviews WHERE owner=? AND state='pending'",
                (address,),
            )
        ]


class Verdict(BaseModel):
    approve: bool


@app.post("/api/security/reviews/{request}/decision")
def decide(request: str, data: Verdict, address=Depends(owner)):
    return gateway.review(address, request, data.approve)


@app.get("/api/blockchain/status")
def status():
    try:
        return {**chain.config, "online": True, "block": chain.block()}
    except Exception:
        return {**chain.config, "online": False, "block": None}


@app.get("/api/blockchain/events")
def transactions(address=Depends(owner)):
    chain.block()
    result = []
    for event in ("Registered", "Issued", "IdentityRevoked", "Revoked"):
        for log in getattr(chain.contract.events, event)().get_logs(
            from_block=0, to_block="latest"
        ):
            result.append(
                dict(
                    event=event,
                    tx=Web3.to_hex(log.transactionHash),
                    block=log.blockNumber,
                    index=log.logIndex,
                )
            )
    return sorted(result, key=lambda r: (r["block"], r["index"]), reverse=True)


@app.get("/api/health")
def health():
    return {
        "gateway": "ready",
        "registryOnline": status()["online"],
        "receiptPublicKey": gateway.vault.gateway.public_key().public_bytes_raw().hex(),
    }


@app.get("/api/dashboard/metrics")
def metrics(address=Depends(owner)):
    a = agents(address)
    g = missions(address)
    logs = audit(address)
    return dict(
        registered=len(a),
        verified=sum(x["verified"] for x in a),
        active=sum(x["active"] for x in g),
        revoked=sum(x["revoked"] for x in g),
        pending=len(reviews(address)),
        blocked=sum(x["body"]["decision"] == "denied" for x in logs),
    )


@app.websocket("/ws/events")
async def stream(ws: WebSocket):
    if ws.headers.get("origin") not in origins:
        await ws.close(code=1008)
        return
    await ws.accept()
    try:
        token = await asyncio.wait_for(ws.receive_text(), 5)
        last = ""
        while True:
            address = owner("Bearer " + token)
            with gateway.db() as db:
                row = db.execute(
                    "SELECT id FROM audit WHERE owner=? ORDER BY rowid DESC LIMIT 1",
                    (address,),
                ).fetchone()
            current = row[0] if row else None
            if current != last:
                await ws.send_json({"latestReceipt": current})
                last = current
            try:
                incoming = await asyncio.wait_for(ws.receive(), timeout=1)
                if incoming["type"] == "websocket.disconnect":
                    return
            except asyncio.TimeoutError:
                pass
    except (WebSocketDisconnect, RuntimeError, HTTPException, asyncio.TimeoutError):
        return


from .demo_routes import routes

app.include_router(routes(chain, owner))
