"""Acceptance exercise against a disposable, seeded, loopback instance."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from seed_demo import call, client, sign, web, Web3


def check():
    owner = web.eth.accounts[0]
    challenge = call("auth/challenge", {"address": owner})
    session = call(
        "auth/verify",
        {"nonce": challenge["nonce"], "signature": sign(owner, challenge["message"])},
    )
    client.headers["Authorization"] = "Bearer " + session["token"]
    cfg = call("blockchain/status")
    contract = web.eth.contract(address=cfg["address"], abi=cfg["abi"])
    agents = {p["credential"]["name"]: p for p in call("agents")}
    grants = {g["agent"]: g for g in call("missions") if g["active"]}

    def agent(name):
        p = agents[name]
        return p["credential"]["id"], grants[p["credential"]["id"]]["id"]

    def packet(name, resource):
        did, grant = agent(name)
        p = call(
            "challenge", dict(agent=did, grant=grant, resource=resource, action="read")
        )
        return dict(payload=p, **call("demo/sign", p))

    def submit(name, resource):
        return call("actions", packet(name, resource))

    def verdict(receipt, wanted):
        assert receipt["body"]["decision"] == wanted, receipt["body"]["reason"]
        assert call("audit/verify", receipt)["valid"]

    for passport in agents.values():
        assert call("agents/" + passport["credential"]["id"] + "/verify", passport)[
            "valid"
        ]
    single = packet("Research Agent", "project")
    verdict(call("actions", single), "allowed")
    verdict(call("actions", single), "denied")
    altered = packet("Research Agent", "project")
    altered["signature"] = "00" * 64
    verdict(call("actions", altered), "denied")
    verdict(submit("Finance Agent", "project"), "denied")
    held = None
    for _ in range(12):
        held = submit("Finance Agent", "budget")
        if held["body"]["decision"] == "held":
            break
    verdict(held, "held")
    master = agent("Master Agent")[1]
    tx = contract.functions.revokeGrant(master).transact({"from": owner})
    assert web.eth.wait_for_transaction_receipt(tx).status == 1
    verdict(
        call(
            "security/reviews/" + held["body"]["requestId"] + "/decision",
            {"approve": True},
        ),
        "denied",
    )
    verdict(submit("Research Agent", "project"), "denied")
    auditor = submit("Independent Auditor", "policy")
    verdict(auditor, "allowed")
    auditor["body"]["outcome"] = "edited"
    assert not call("audit/verify", auditor)["valid"]
    assert sum(g["active"] for g in call("missions")) == 1
    print(
        "PASS: real passports, signed read, replay denial, invalid signature, resource enforcement, ML hold, owner revalidation, cascade, independent auditor, evidence tampering."
    )


if __name__ == "__main__":
    check()
