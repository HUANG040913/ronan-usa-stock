#!/usr/bin/env python3
"""Generate VAPID public/private keys for iOS PWA Web Push notifications.

Usage:
    python3 scripts/generate_vapid.py
"""
from __future__ import annotations

import base64
import secrets

from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives import serialization


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def main() -> None:
    private_key = ec.generate_private_key(ec.SECP256R1())
    raw_private = private_key.private_numbers().private_value.to_bytes(32, "big")
    raw_public = private_key.public_key().public_bytes(
        encoding=serialization.Encoding.X962,
        format=serialization.PublicFormat.UncompressedPoint,
    )

    print("# 請將以下三行貼入你的 .env 檔案：")
    print(f"VAPID_PUBLIC_KEY={_b64url(raw_public)}")
    print(f"VAPID_PRIVATE_KEY={_b64url(raw_private)}")
    print(f"APP_SECRET_KEY={secrets.token_urlsafe(32)}")


if __name__ == "__main__":
    main()
