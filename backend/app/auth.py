from __future__ import annotations

import hashlib
import hmac
import time

from fastapi import HTTPException, Request, Response, status

from app.config import get_settings

AUTH_COOKIE_NAME = "us_stock_session"
SESSION_TTL_SECONDS = 60 * 60 * 24 * 30  # 30 days


def _sign_token(expires_at: int) -> str:
    settings = get_settings()
    payload = f"v1:{expires_at}"
    sig = hmac.new(
        settings.app_secret_key.encode("utf-8"),
        payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return f"{payload}:{sig}"


def verify_token(token: str | None) -> bool:
    if not token:
        return False
    parts = token.split(":")
    if len(parts) != 3 or parts[0] != "v1":
        return False
    try:
        expires_at = int(parts[1])
    except ValueError:
        return False
    if expires_at < int(time.time()):
        return False
    expected = _sign_token(expires_at)
    return hmac.compare_digest(token, expected)


def is_auth_enabled() -> bool:
    return bool(get_settings().app_password.strip())


def is_authenticated(request: Request) -> bool:
    if not is_auth_enabled():
        return True
    cookie = request.cookies.get(AUTH_COOKIE_NAME)
    if verify_token(cookie):
        return True
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return verify_token(auth_header[7:].strip())
    return False


def require_auth(request: Request) -> None:
    if not is_authenticated(request):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )


def set_auth_cookie(response: Response, request: Request) -> str:
    expires_at = int(time.time()) + SESSION_TTL_SECONDS
    token = _sign_token(expires_at)
    is_https = (
        request.url.scheme == "https"
        or request.headers.get("x-forwarded-proto") == "https"
    )
    response.set_cookie(
        key=AUTH_COOKIE_NAME,
        value=token,
        max_age=SESSION_TTL_SECONDS,
        httponly=True,
        samesite="lax",
        secure=is_https,
        path="/",
    )
    return token


def clear_auth_cookie(response: Response) -> None:
    response.delete_cookie(key=AUTH_COOKIE_NAME, path="/")
