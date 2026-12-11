import json
import os
import time
from pathlib import Path
from urllib.parse import urlparse

import requests
from web3 import Web3
from eth_account import Account
from eth_account.messages import encode_defunct

ROOT = Path(__file__).resolve().parents[2]


def recover(message, signature):
    return Account.recover_message(encode_defunct(text=message), signature=signature)


class Chain:
    def __init__(self):
        self.config = json.loads(
            (ROOT / "blockchain/deployments/local.json").read_text()
        )
        rpc = os.getenv("AGENT_RPC", "http://127.0.0.1:8545")
        if urlparse(rpc).hostname not in ("127.0.0.1", "localhost"):
            raise ValueError("A loopback RPC is required")
        _session = requests.Session()
        _session.trust_env = False
        self.web = Web3(Web3.HTTPProvider(rpc, request_kwargs={"timeout": 3}, session=_session))
        self.contract = self.web.eth.contract(
            address=self.config["address"], abi=self.config["abi"]
        )

    def block(self):
        if self.web.eth.chain_id != 31337 or not self.web.eth.get_code(
            self.contract.address
        ):
            raise RuntimeError("Local registry unavailable")
        return self.web.eth.block_number

    def key_id(self, public):
        return Web3.keccak(bytes.fromhex(public))

    def identity(self, public):
        self.block()
        return self.contract.functions.getAgent(self.key_id(public)).call()

    def grants(self):
        block = self.block()
        count = self.contract.functions.count().call(block_identifier=block)
        rows = []
        for i in range(1, count + 1):
            key, parent, start, expiry, actions, resources, remaining, revoked = (
                self.contract.functions.getGrant(i).call(block_identifier=block)
            )
            active = self.contract.functions.isGrantValid(i, actions, resources).call(
                block_identifier=block
            )
            rows.append(
                dict(
                    id=i,
                    key="0x" + key.hex(),
                    parent=parent,
                    start=start,
                    expiry=expiry,
                    actions=actions,
                    resources=resources,
                    remaining=remaining,
                    revoked=revoked,
                    active=active and time.time() < expiry,
                )
            )
        return rows

    def allowed(self, public, grant, action, resource):
        block = self.block()
        g = self.contract.functions.getGrant(grant).call(block_identifier=block)
        return (
            time.time() < g[3]
            and g[0] == self.key_id(public)
            and self.contract.functions.isGrantValid(grant, action, resource).call(
                block_identifier=block
            )
        )
