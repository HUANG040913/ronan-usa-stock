from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import init_db
from app.routers import alerts, auth, earnings, push, screener, stocks, watchlist
from app.services.alert_worker import check_alerts_once

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    init_db()
    scheduler: AsyncIOScheduler | None = None

    if settings.enable_scheduler:
        scheduler = AsyncIOScheduler()
        scheduler.add_job(
            check_alerts_once,
            "interval",
            seconds=max(15, settings.alert_check_interval_seconds),
            id="price_alert_checker",
            max_instances=1,
            coalesce=True,
        )
        scheduler.start()
        logger.info(
            "Alert scheduler started (interval=%ss)",
            settings.alert_check_interval_seconds,
        )

    try:
        yield
    finally:
        if scheduler is not None:
            scheduler.shutdown(wait=False)


app = FastAPI(
    title="US Stock iOS PWA API",
    version="1.0.0",
    lifespan=lifespan,
)

# Helpful during local Vite dev server; production runs same-origin via Caddy
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


app.include_router(auth.router)
app.include_router(watchlist.router)
app.include_router(stocks.router)
app.include_router(earnings.router)
app.include_router(alerts.router)
app.include_router(push.router)
app.include_router(screener.router)
