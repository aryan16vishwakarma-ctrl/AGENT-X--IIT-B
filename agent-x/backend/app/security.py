import base64
import hashlib
import json
import os
from pathlib import Path

from cryptography.fernet import Fernet
from cryptography.hazmat.primitives.asymmetric.ed25519 import (
    Ed25519PrivateKey,
    Ed25519PublicKey,
)

ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"


def canonical(data):
    # Protocol inputs use integers, ASCII keys and UTF-8 strings only.
    return json.dumps(
        data, sort_keys=True, ensure_ascii=False, separators=(",", ":"), allow_nan=False
    ).encode()


def digest(data):
    return hashlib.sha256(canonical(data)).hexdigest()


def did(public):
    value = int.from_bytes(b"\xed\x01" + public, "big")
    result = ""
    while value:
        value, digit = divmod(value, 58)
        result = ALPHABET[digit] + result
    return "did:key:z" + result


def verify(public, payload, signature):
    try:
        Ed25519PublicKey.from_public_bytes(bytes.fromhex(public)).verify(
            bytes.fromhex(signature), canonical(payload)
        )
        return True
    except Exception:
        return False


def secret(path, generate):
    try:
        return path.read_bytes()
    except FileNotFoundError:
        value = generate()
        with os.fdopen(
            os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb"
        ) as out:
            out.write(value)
        return value


class Vault:
    def __init__(self, directory):
        directory.mkdir(parents=True, exist_ok=True, mode=0o700)
        self.cipher = Fernet(secret(directory / "vault.key", Fernet.generate_key))
        key = secret(
            directory / "gateway.enc",
            lambda: self.cipher.encrypt(
                Ed25519PrivateKey.generate().private_bytes_raw()
            ),
        )
        self.gateway = Ed25519PrivateKey.from_private_bytes(self.cipher.decrypt(key))

    def issue(self):
        key = Ed25519PrivateKey.generate()
        return key.public_key().public_bytes_raw().hex(), self.cipher.encrypt(
            key.private_bytes_raw()
        )

    def sign(self, encrypted, payload):
        return (
            Ed25519PrivateKey.from_private_bytes(self.cipher.decrypt(encrypted))
            .sign(canonical(payload))
            .hex()
        )

    def seal(self, body):
        envelope = {"body": body, "hash": digest(body)}
        return {**envelope, "signature": self.gateway.sign(canonical(envelope)).hex()}

    def check(self, receipt):
        try:
            envelope = {k: receipt[k] for k in ("body", "hash")}
            return digest(receipt["body"]) == receipt["hash"] and verify(
                self.gateway.public_key().public_bytes_raw().hex(),
                envelope,
                receipt["signature"],
            )
        except (KeyError, TypeError, ValueError):
            return False
