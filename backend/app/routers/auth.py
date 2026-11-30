from __future__ import annotations

import hmac

from fastapi import APIRouter, HTTPException, Request, Response, status

from app.auth import (
    clear_auth_cookie,
    is_auth_enabled,
    is_authenticated,
    set_auth_cookie,
)
from app.config import get_settings
from app.models import LoginRequest

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.get("/status")
def auth_status(request: Request) -> dict[str, bool]:
    return {
        "auth_enabled": is_auth_enabled(),
        "authenticated": is_authenticated(request),
    }


@router.post("/login")
def login(payload: LoginRequest, request: Request, response: Response) -> dict[str, bool]:
    if not is_auth_enabled():
        return {"ok": True, "authenticated": True}

    expected = get_settings().app_password.strip()
    if not hmac.compare_digest(payload.password.strip(), expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="密碼錯誤",
        )

    set_auth_cookie(response, request)
    return {"ok": True, "authenticated": True}


@router.post("/logout")
def logout(response: Response) -> dict[str, bool]:
    clear_auth_cookie(response)
    return {"ok": True}
