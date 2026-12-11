"""Seed only the loopback Hardhat development account and synthetic documents."""

import json
import os
import sys
import time
from urllib.parse import urlparse
import httpx
import requests
from web3 import Web3

API = os.getenv("VITE_API", "http://127.0.0.1:8000") + "/api"
RPC = os.getenv("AGENT_RPC", "http://127.0.0.1:8545")
if any(urlparse(u).hostname not in ("127.0.0.1", "localhost") for u in (API, RPC)):
    raise ValueError("Loopback demo only")
client = httpx.Client(base_url=API + "/", timeout=45, trust_env=False)
_session = requests.Session()
_session.trust_env = False
web = Web3(Web3.HTTPProvider(RPC, session=_session))


def call(path, data=None):
    result = client.get(path) if data is None else client.post(path, json=data)
    result.raise_for_status()
    return result.json()


def sign(owner, message):
    result = web.provider.make_request(
        "personal_sign", [Web3.to_hex(message.encode()), owner]
    )
    return result["result"]


def seed():
    assert web.eth.chain_id == 31337
    owner = web.eth.accounts[0]
    a = call("auth/challenge", dict(address=owner))
    session = call(
        "auth/verify", dict(nonce=a["nonce"], signature=sign(owner, a["message"]))
    )
    client.headers["Authorization"] = "Bearer " + session["token"]
    cfg = call("blockchain/status")
    registry = web.eth.contract(address=cfg["address"], abi=cfg["abi"])
    names = [
        "Master Agent",
        "Research Agent",
        "Document Assistant",
        "Finance Agent",
        "Independent Auditor",
    ]
    existing = {
        a["credential"]["name"]: a["credential"]
        for a in call("agents")
        if a["verified"]
    }
    for name in names:
        if name in existing:
            continue
        c = call(
            "agents",
            dict(
                name=name,
                purpose="Agent X Labs synthetic document workflow",
                kind="Demo agent",
            ),
        )
        proof = sign(
            owner,
            json.dumps(c, ensure_ascii=False, separators=(",", ":"), sort_keys=True),
        )
        key = bytes.fromhex(c["publicKey"])
        tx = registry.functions.registerAgent(
            Web3.keccak(key), key, c["expiry"]
        ).transact({"from": owner})
        web.eth.wait_for_transaction_receipt(tx)
        call(
            "agents/" + c["id"] + "/confirm", dict(signature=proof, tx=Web3.to_hex(tx))
        )
        existing[name] = c
    rows = call("missions")
    by_agent = {g["agent"]: g for g in rows if g["active"]}
    end = int(time.time()) + 3600
    for i, name in enumerate(names):
        c = existing[name]
        if c["id"] in by_agent:
            continue
        parent = 0 if i in (0, 4) else by_agent[existing[names[0]]["id"]]["id"]
        expiry = (
            end
            if not parent
            else min(end, by_agent[existing[names[0]]["id"]]["expiry"])
        )
        args = (
            Web3.keccak(bytes.fromhex(c["publicKey"])),
            3 if i == 0 else 1,
            [7, 1, 1, 2, 4][i],
            expiry,
            2 if i == 0 else 0,
        )
        method = (
            registry.functions.delegateGrant(parent, *args)
            if parent
            else registry.functions.issueGrant(*args)
        )
        web.eth.wait_for_transaction_receipt(method.transact({"from": owner}))
        by_agent[c["id"]] = next(
            g
            for g in reversed(call("missions"))
            if g["active"] and g["agent"] == c["id"]
        )
    print("Seeded Agent X Labs • five registered identities and active missions")
    return existing, by_agent


if __name__ == "__main__":
    seed()
