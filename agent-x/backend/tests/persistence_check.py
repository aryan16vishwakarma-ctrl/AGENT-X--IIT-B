"""Validate evidence and revocation after restarting the live acceptance instance."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from seed_demo import call, client, sign, web

owner = web.eth.accounts[0]
c = call("auth/challenge", {"address": owner})
session = call(
    "auth/verify", {"nonce": c["nonce"], "signature": sign(owner, c["message"])}
)
client.headers["Authorization"] = "Bearer " + session["token"]
records = call("audit")
assert records and all(call("audit/verify", r)["valid"] for r in records)
assert sum(g["active"] for g in call("missions")) == 1
master = next(
    p["credential"]["id"]
    for p in call("agents")
    if p["credential"]["name"] == "Master Agent"
)
assert any(g["agent"] == master and g["revoked"] for g in call("missions"))
assert any(r["body"]["reviewOf"] and r["body"]["decision"] == "denied" for r in records)
print(
    f"PASS: {len(records)} signed receipts and the revoked master grant survived a clean restart."
)
