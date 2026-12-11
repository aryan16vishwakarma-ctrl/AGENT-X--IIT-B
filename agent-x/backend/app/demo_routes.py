import os
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from web3.exceptions import ContractLogicError, Web3RPCError
from .chain import ROOT


class DepthProbe(BaseModel):
    grant: int = Field(ge=1, lt=2**63)


class Reset(BaseModel):
    instance: str


def routes(chain, owner):
    router = APIRouter()

    @router.get("/api/blockchain/time")
    def block_time():
        block = chain.block()
        return {"timestamp": chain.web.eth.get_block(block).timestamp}

    @router.post("/api/demo/depth-check")
    def depth_check(data: DepthProbe, address=Depends(owner)):
        chain.block()
        grant = chain.contract.functions.getGrant(data.grant).call()
        if chain.contract.functions.getAgent(grant[0]).call()[0] != address:
            raise HTTPException(403, "Own demo mission required")
        # eth_call evaluates the real contract, and leaves its storage untouched.
        try:
            chain.contract.functions.delegateGrant(
                data.grant, grant[0], grant[4], grant[5], grant[3], grant[6]
            ).call({"from": address})
        except (ContractLogicError, Web3RPCError) as exc:
            if "parent scope" not in str(exc):
                raise
            return {
                "reason": "Contract rejected a child retaining the parent delegation depth."
            }
        return {"reason": "Unexpected contract acceptance."}

    @router.post("/api/demo/reset")
    def reset(data: Reset, address=Depends(owner)):
        if (
            os.getenv("AGENT_SUPERVISED") != "1"
            or data.instance != chain.config["instance"]
            or address != chain.web.eth.accounts[0]
        ):
            raise HTTPException(
                403, "Managed local demo wallet and current instance required"
            )
        (ROOT / "runtime" / "reset.request").write_text(data.instance)
        return {
            "message": "Archiving this local demo and starting a fresh instance. Reconnect in a few seconds."
        }

    return router
