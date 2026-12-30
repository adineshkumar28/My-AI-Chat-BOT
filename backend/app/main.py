"""FastAPI application factory and entrypoint for Dinesh AI."""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.api.routes.health import router as health_router
from app.core.config import get_settings
from app.core.errors import register_exception_handlers
from app.core.rate_limit import RateLimitMiddleware, SlidingWindowRateLimiter
from app.core.security_headers import (
    SecurityHeadersMiddleware,
    install_secret_log_filter,
    validate_production_security,
)
from app.db.init_db import init_database
from app.db.session import SessionLocal, engine


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Initialize SQLite tables, security checks, and configurable model tiers."""
    install_secret_log_filter()
    validate_production_security(get_settings())
    db = SessionLocal()
    try:
        init_database(engine, db)
    finally:
        db.close()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    install_secret_log_filter()

    application = FastAPI(
        title=f"{settings.app_name} API",
        version="0.8.0",
        description="Backend API for Dinesh AI personal multi-model assistant.",
        lifespan=lifespan,
    )

    limiter = SlidingWindowRateLimiter(window_seconds=60.0)
    application.state.rate_limiter = limiter

    application.add_middleware(SecurityHeadersMiddleware)
    application.add_middleware(RateLimitMiddleware, limiter=limiter)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )

    register_exception_handlers(application)

    @application.get("/")
    def root() -> dict[str, str]:
        return {
            "app": settings.app_name,
            "version": "0.8.0",
            "docs": "/docs",
            "health": "/health",
        }

    # Unversioned /health for quick frontend & uptime probes
    application.include_router(health_router)
    # Versioned REST API
    application.include_router(api_router, prefix="/api/v1")

    return application


app = create_app()
