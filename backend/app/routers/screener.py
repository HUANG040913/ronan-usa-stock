from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from app.auth import require_auth
from app.models import (
    AiDevicesResponse,
    GammaStrikeResponse,
    ScreenerListResponse,
)
from app.services.screener import screener_service

router = APIRouter(
    prefix="/api/screener",
    tags=["screener"],
    dependencies=[Depends(require_auth)],
)


@router.get("/tech50", response_model=ScreenerListResponse)
async def get_tech50(refresh: bool = Query(default=False)) -> ScreenerListResponse:
    return await screener_service.get_screener_list("tech50", force_refresh=refresh)


@router.get("/semi30", response_model=ScreenerListResponse)
async def get_semi30(refresh: bool = Query(default=False)) -> ScreenerListResponse:
    return await screener_service.get_screener_list("semi30", force_refresh=refresh)


@router.get("/gamma-strike", response_model=GammaStrikeResponse)
async def get_gamma_strike(refresh: bool = Query(default=False)) -> GammaStrikeResponse:
    return await screener_service.get_gamma_strike(force_refresh=refresh)


@router.get("/ai-devices", response_model=AiDevicesResponse)
async def get_ai_devices(refresh: bool = Query(default=False)) -> AiDevicesResponse:
    return await screener_service.get_ai_devices(force_refresh=refresh)
