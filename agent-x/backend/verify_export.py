"""Verify an exported passport or signed receipt using an independently supplied trust reference."""

import argparse
import json
import time
from pathlib import Path

from app.chain import Chain, recover
from app.security import canonical, did, digest, verify


def main():
    p = argparse.ArgumentParser()
    p.add_argument("file", type=Path)
    p.add_argument(
        "--gateway-key",
        help="Previously trusted public gateway key (hex), for receipts",
    )
    args = p.parse_args()
    value = json.loads(args.file.read_text(encoding="utf-8"))
    if "body" in value:
        if not args.gateway_key:
            p.error("Provide the gateway public key recorded for this deployment")
        signed = {"body": value["body"], "hash": value["hash"]}
        valid = digest(signed["body"]) == signed["hash"] and verify(
            args.gateway_key, signed, value["signature"]
        )
    else:
        chain = Chain()
        c = value["credential"]
        public = bytes.fromhex(c["publicKey"])
        owner, key, expiry, revoked = chain.identity(c["publicKey"])
        valid = (
            c["id"] == did(public)
            and c["issuer"] == owner == recover(canonical(c).decode(), value["proof"])
            and key == public
            and expiry == c["expiry"]
            and time.time() < expiry
            and not revoked
            and c["chainId"] == chain.config["chainId"]
            and c["registry"] == chain.config["address"]
            and c["instance"] == chain.config["instance"]
        )
    print("Verified" if valid else "Invalid")
    return 0 if valid else 1


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (ValueError, KeyError, TypeError, ConnectionError) as exc:
        print("Verification failed:", exc)
        raise SystemExit(1)
