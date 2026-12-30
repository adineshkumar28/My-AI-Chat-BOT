"""Thread-safe in-memory sliding-window rate limiter middleware.

Replaceable with a Redis-backed limiter for multi-worker deployments.
"""

from __future__ import annotations

import threading
import time
from collections import defaultdict, deque

from fastapi import Request, status
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.core.config import get_settings


class SlidingWindowRateLimiter:
    """In-memory per-(bucket, client_ip) sliding-window limiter."""

    def __init__(self, window_seconds: float = 60.0) -> None:
        self._window = window_seconds
        self._lock = threading.Lock()
        self._buckets: dict[tuple[str, str], deque[float]] = defaultdict(deque)

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()

    def allow(self, bucket: str, client_key: str, limit: int) -> tuple[bool, int]:
        """Return (allowed, retry_after_seconds)."""
        now = time.monotonic()
        cutoff = now - self._window
        key = (bucket, client_key)
        with self._lock:
            queue = self._buckets[key]
            while queue and queue[0] <= cutoff:
                queue.popleft()
            if len(queue) >= limit:
                retry_after = max(1, int(self._window - (now - queue[0])) + 1)
                return False, retry_after
            queue.append(now)
            # Light cleanup to prevent unbounded growth across many ephemeral IPs
            if len(self._buckets) > 4096:
                stale = [k for k, q in self._buckets.items() if not q or q[-1] <= cutoff]
                for k in stale:
                    del self._buckets[k]
            return True, 0


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Apply separate rate limits to auth routes and general API endpoints."""

    def __init__(self, app, limiter: SlidingWindowRateLimiter) -> None:
        super().__init__(app)
        self._limiter = limiter

    async def dispatch(self, request: Request, call_next):
        path = request.url.path
        if request.method == "OPTIONS" or path in ("/", "/health", "/api/v1/health"):
            return await call_next(request)

        settings = get_settings()
        client_ip = request.client.host if request.client else "unknown"

        if path.startswith("/api/v1/auth/"):
            bucket = "auth"
            limit = settings.auth_rate_limit_requests_per_minute
        elif path.startswith("/api/"):
            bucket = "api"
            limit = settings.rate_limit_requests_per_minute
        else:
            return await call_next(request)

        allowed, retry_after = self._limiter.allow(bucket, client_ip, limit)
        if not allowed:
            return JSONResponse(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                headers={"Retry-After": str(retry_after)},
                content={
                    "error": {
                        "code": "rate_limit_exceeded",
                        "message": "Too many requests. Please slow down and retry shortly.",
                    }
                },
            )
        return await call_next(request)
