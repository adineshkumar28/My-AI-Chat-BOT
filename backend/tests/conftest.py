"""Shared pytest fixtures resetting in-memory rate limiter between tests."""

from __future__ import annotations

import pytest

from app.main import app


@pytest.fixture(autouse=True)
def reset_rate_limiter() -> None:
    limiter = getattr(app.state, "rate_limiter", None)
    if limiter is not None:
        limiter.reset()
