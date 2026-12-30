"""HTTP security headers, log secret scrubbing, and production startup checks."""

from __future__ import annotations

import logging

from fastapi import Request
from starlette.middleware.base import BaseHTTPMiddleware

from app.core.config import Settings
from app.core.security import scrub_secrets


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Attach standard defensive HTTP headers to every API response."""

    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault(
            "Permissions-Policy", "camera=(), microphone=(), geolocation=()"
        )
        if request.url.path.startswith("/api/v1/auth/"):
            response.headers["Cache-Control"] = "no-store"
            response.headers["Pragma"] = "no-cache"
        return response


class SecretScrubbingLogFilter(logging.Filter):
    """Filter that redacts configured secrets before log records are emitted."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            record.msg = scrub_secrets(record.msg)
        if record.args:
            if isinstance(record.args, tuple):
                record.args = tuple(
                    scrub_secrets(arg) if isinstance(arg, str) else arg for arg in record.args
                )
            elif isinstance(record.args, dict):
                record.args = {
                    k: scrub_secrets(v) if isinstance(v, str) else v
                    for k, v in record.args.items()
                }
        return True


def install_secret_log_filter() -> None:
    root_logger = logging.getLogger()
    if not any(isinstance(f, SecretScrubbingLogFilter) for f in root_logger.filters):
        root_logger.addFilter(SecretScrubbingLogFilter())
    for name in ("dinesh_ai", "dinesh_ai.errors", "uvicorn", "uvicorn.error"):
        logger = logging.getLogger(name)
        if not any(isinstance(f, SecretScrubbingLogFilter) for f in logger.filters):
            logger.addFilter(SecretScrubbingLogFilter())


def validate_production_security(settings: Settings) -> None:
    """Fail fast in production if insecure defaults are detected."""
    if settings.app_env != "production":
        return

    secret = settings.jwt_secret_key.strip()
    if (
        len(secret) < 32
        or "change-me" in secret.lower()
        or "change_me" in secret.lower()
        or "dev-only" in secret.lower()
    ):
        raise RuntimeError(
            "Insecure JWT_SECRET_KEY in production. "
            "Set a strong random value (at least 32 characters) in backend/.env."
        )

    if any(origin == "*" for origin in settings.cors_origin_list):
        raise RuntimeError(
            "Wildcard '*' CORS_ORIGINS is not allowed in production. "
            "Specify explicit frontend origins."
        )

    if settings.app_debug:
        raise RuntimeError("APP_DEBUG must be false when APP_ENV=production.")
