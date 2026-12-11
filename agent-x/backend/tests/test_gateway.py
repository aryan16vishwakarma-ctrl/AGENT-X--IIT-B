import concurrent.futures
import json
import tempfile
import time
import unittest
from pathlib import Path

from eth_account import Account
from eth_account.messages import encode_defunct
from app.chain import recover
from app.gateway import Gateway
from app.security import canonical


class RegistryFixture:
    config = {"address": "fixture", "instance": "unit"}
    online = True
    valid = True

    def identity(self, key):
        if not self.online:
            raise ConnectionError()
        return self.owner, bytes.fromhex(key), self.expiry, False

    def allowed(self, key, grant, action, resource):
        return self.valid and grant == 1 and action == 1 and resource == 1


class GatewayTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.registry = RegistryFixture()
        self.user = Account.create()
        self.registry.owner = self.user.address
        self.g = Gateway(Path(self.tmp.name), self.registry, recover)
        self.addCleanup(self.g.engine.dispose)
        self.c = self.g.prepare(self.user.address, "Research Agent", "Research", "Lab")
        self.registry.expiry = self.c["expiry"]
        proof = self.user.sign_message(
            encode_defunct(text=canonical(self.c).decode())
        ).signature.hex()
        self.proof = proof
        with self.g.db() as db:
            db.execute("UPDATE agents SET proof=?, tx='fixture'", (proof,))
            self.enc = db.execute("SELECT encrypted FROM agents").fetchone()[0]

    def packet(self, resource="project"):
        p = self.g.challenge(self.c["id"], 1, "read", resource)
        return p, self.g.vault.sign(self.enc, p)

    def send(self):
        return self.g.submit(*self.packet())

    def test_passport(self):
        self.assertTrue(self.g.credential_ok(self.c, self.proof))
        self.assertFalse(
            self.g.credential_ok(
                {**self.c, "issuer": Account.create().address}, self.proof
            )
        )
        self.assertFalse(self.g.credential_ok(self.c, "00" * 65))

    def test_invalid_signature_and_copied_id(self):
        p, s = self.packet()
        self.assertEqual(
            self.g.submit(p, "00" * 64)["body"]["reason"], "Invalid agent signature"
        )
        _, other = self.g.vault.issue()
        self.assertEqual(
            self.g.submit(p, self.g.vault.sign(other, p))["body"]["decision"], "denied"
        )

    def test_expired_challenge(self):
        p, s = self.packet()
        p["expires"] = int(time.time()) - 1
        with self.g.db() as db:
            db.execute(
                "UPDATE challenges SET payload=? WHERE nonce=?",
                (canonical(p).decode(), p["nonce"]),
            )
        self.assertEqual(
            self.g.submit(p, self.g.vault.sign(self.enc, p))["body"]["reason"],
            "Challenge expired",
        )

    def test_replay_and_concurrency(self):
        packet = self.packet()
        with concurrent.futures.ThreadPoolExecutor(2) as executor:
            results = list(
                executor.map(
                    lambda _: self.g.submit(*packet)["body"]["decision"], range(2)
                )
            )
        self.assertCountEqual(results, ["allowed", "denied"])
        self.assertEqual(
            self.g.submit(*packet)["body"]["reason"], "Challenge already consumed"
        )

    def test_wrong_scope(self):
        self.assertEqual(
            self.g.submit(*self.packet("budget"))["body"]["decision"], "denied"
        )

    def test_fail_closed(self):
        self.registry.online = False
        self.assertEqual(self.send()["body"]["decision"], "denied")

    def test_held_review_revalidates(self):
        receipts = [self.send() for _ in range(10)]
        held = next(r for r in receipts if r["body"]["decision"] == "held")
        self.registry.valid = False
        result = self.g.review(self.user.address, held["body"]["requestId"], True)
        self.assertEqual(result["body"]["decision"], "denied")
        with self.assertRaises(ValueError):
            self.g.review(self.user.address, held["body"]["requestId"], True)

    def test_receipt_persistence_and_tamper(self):
        receipt = self.send()
        reopened = Gateway(Path(self.tmp.name), self.registry, recover)
        self.addCleanup(reopened.engine.dispose)
        with reopened.db() as db:
            saved = json.loads(db.execute("SELECT receipt FROM audit").fetchone()[0])
        self.assertTrue(reopened.vault.check(saved))
        receipt["body"]["outcome"] = "edited"
        self.assertFalse(reopened.vault.check(receipt))

    def test_review_after_passport_expiry_is_denied(self):
        for _ in range(12):
            held = self.send()
            if held["body"]["decision"] == "held":
                break
        self.assertEqual(held["body"]["decision"], "held")
        self.registry.expiry = int(time.time()) - 1
        result = self.g.review(self.user.address, held["body"]["requestId"], True)
        self.assertEqual(result["body"]["decision"], "denied")

    def test_independent_receipt_key_and_cross_owner_review(self):
        for _ in range(12):
            held = self.send()
            if held["body"]["decision"] == "held":
                break
        with self.assertRaises(ValueError):
            self.g.review(Account.create().address, held["body"]["requestId"], True)
        result = self.g.review(self.user.address, held["body"]["requestId"], True)
        self.assertEqual(result["body"]["decision"], "allowed")
        with tempfile.TemporaryDirectory() as other:
            from app.security import Vault

            self.assertFalse(Vault(Path(other)).check(result))
