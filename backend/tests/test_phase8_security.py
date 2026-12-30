"""Phase 8 authentication, rate limiting, security headers, and log redaction tests."""

from __future__ import annotations

import logging
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.core.config import Settings, get_settings
from app.core.security_headers import SecretScrubbingLogFilter, validate_production_security
from app.db.init_db import init_database
from app.db.session import get_db
from app.main import app


@pytest.fixture()
def sec_client(monkeypatch):
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("JWT_SECRET_KEY", "test-phase-8-strong-secret-key-0123456789abcdef")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-ant-phase8-super-secret-value")
    monkeypatch.setenv("AUTH_RATE_LIMIT_REQUESTS_PER_MINUTE", "3")
    get_settings.cache_clear()

    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = Path(tmpdir) / "phase8.db"
        test_engine = create_engine(
            f"sqlite:///{db_path.as_posix()}",
            connect_args={"check_same_thread": False},
            future=True,
        )

        @event.listens_for(test_engine, "connect")
        def _fk_on(dbapi_connection, _record):
            cur = dbapi_connection.cursor()
            cur.execute("PRAGMA foreign_keys=ON")
            cur.close()

        TestingSessionLocal = sessionmaker(bind=test_engine, future=True)
        with TestingSessionLocal() as db:
            init_database(test_engine, db)

        def override_get_db():
            db = TestingSessionLocal()
            try:
                yield db
            finally:
                db.close()

        app.dependency_overrides[get_db] = override_get_db
        with TestClient(app) as client:
            yield client
        app.dependency_overrides.clear()
        test_engine.dispose()
        get_settings.cache_clear()


def test_security_headers_and_auth_no_store(sec_client: TestClient) -> None:
    health = sec_client.get("/health")
    assert health.headers["X-Content-Type-Options"] == "nosniff"
    assert health.headers["X-Frame-Options"] == "DENY"
    assert health.headers["Referrer-Policy"] == "strict-origin-when-cross-origin"
    assert "camera=()" in health.headers["Permissions-Policy"]

    login = sec_client.post(
        "/api/v1/auth/login",
        json={"email": "nobody@example.com", "password": "Password1"},
    )
    assert login.headers.get("Cache-Control") == "no-store"


def test_auth_rate_limiting_enforces_429(sec_client: TestClient) -> None:
    statuses = [
        sec_client.post(
            "/api/v1/auth/login",
            json={"email": "nobody@example.com", "password": "WrongPassword1"},
        ).status_code
        for _ in range(4)
    ]
    assert statuses[:3] == [401, 401, 401]
    assert statuses[3] == 429

    rate_resp = sec_client.post(
        "/api/v1/auth/login",
        json={"email": "nobody@example.com", "password": "WrongPassword1"},
    )
    assert "Retry-After" in rate_resp.headers
    assert rate_resp.json()["error"]["code"] == "rate_limit_exceeded"


def test_password_strength_and_change_password_flow(sec_client: TestClient, monkeypatch) -> None:
    monkeypatch.setenv("AUTH_RATE_LIMIT_REQUESTS_PER_MINUTE", "20")
    get_settings.cache_clear()
    app.state.rate_limiter.reset()

    # Weak passwords rejected
    assert (
        sec_client.post(
            "/api/v1/auth/register",
            json={"email": "w@example.com", "full_name": "W", "password": "onlyletters"},
        ).status_code
        == 422
    )
    assert (
        sec_client.post(
            "/api/v1/auth/register",
            json={"email": "w@example.com", "full_name": "W", "password": "12345678"},
        ).status_code
        == 422
    )

    reg = sec_client.post(
        "/api/v1/auth/register",
        json={"email": "sec@example.com", "full_name": "Sec", "password": "OldPassword1"},
    )
    assert reg.status_code == 201
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    # Wrong current password rejected
    assert (
        sec_client.post(
            "/api/v1/auth/change-password",
            headers=headers,
            json={"current_password": "WrongPassword1", "new_password": "NewPassword2"},
        ).status_code
        == 401
    )

    # Reusing same password rejected
    assert (
        sec_client.post(
            "/api/v1/auth/change-password",
            headers=headers,
            json={"current_password": "OldPassword1", "new_password": "OldPassword1"},
        ).status_code
        == 400
    )

    # Valid update works
    ok = sec_client.post(
        "/api/v1/auth/change-password",
        headers=headers,
        json={"current_password": "OldPassword1", "new_password": "NewPassword2"},
    )
    assert ok.status_code == 200

    # Old password fails, new password succeeds
    assert (
        sec_client.post(
            "/api/v1/auth/login",
            json={"email": "sec@example.com", "password": "OldPassword1"},
        ).status_code
        == 401
    )
    assert (
        sec_client.post(
            "/api/v1/auth/login",
            json={"email": "sec@example.com", "password": "NewPassword2"},
        ).status_code
        == 200
    )


def test_tampered_and_expired_jwt_rejected(sec_client: TestClient) -> None:
    settings = get_settings()
    wrong_key_tok = jwt.encode(
        {
            "sub": "fake-user",
            "exp": int((datetime.now(timezone.utc) + timedelta(minutes=10)).timestamp()),
            "type": "access",
        },
        "wrong-signing-key-padded-to-more-than-32-bytes",
        algorithm="HS256",
    )
    assert (
        sec_client.get(
            "/api/v1/auth/me", headers={"Authorization": f"Bearer {wrong_key_tok}"}
        ).status_code
        == 401
    )

    expired_tok = jwt.encode(
        {
            "sub": "fake-user",
            "exp": int((datetime.now(timezone.utc) - timedelta(minutes=5)).timestamp()),
            "type": "access",
        },
        settings.jwt_secret_key,
        algorithm="HS256",
    )
    assert (
        sec_client.get(
            "/api/v1/auth/me", headers={"Authorization": f"Bearer {expired_tok}"}
        ).status_code
        == 401
    )


def test_secret_scrubbing_log_filter(monkeypatch) -> None:
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-ant-log-filter-secret-999999")
    get_settings.cache_clear()
    filt = SecretScrubbingLogFilter()
    record = logging.LogRecord(
        name="dinesh_ai",
        level=logging.ERROR,
        pathname=__file__,
        lineno=1,
        msg="Failed using key %s",
        args=("sk-ant-log-filter-secret-999999",),
        exc_info=None,
    )
    filt.filter(record)
    assert "sk-ant-log-filter-secret-999999" not in record.getMessage()
    assert "[REDACTED]" in record.getMessage()
    get_settings.cache_clear()


def test_production_security_guard_rejects_insecure_defaults() -> None:
    with pytest.raises(RuntimeError, match="JWT_SECRET_KEY"):
        validate_production_security(
            Settings(app_env="production", app_debug=False, jwt_secret_key="dev-only-insecure")
        )
    with pytest.raises(RuntimeError, match="CORS_ORIGINS"):
        validate_production_security(
            Settings(
                app_env="production",
                app_debug=False,
                jwt_secret_key="a" * 40,
                cors_origins="*",
            )
        )
    with pytest.raises(RuntimeError, match="APP_DEBUG"):
        validate_production_security(
            Settings(
                app_env="production",
                app_debug=True,
                jwt_secret_key="a" * 40,
                cors_origins="https://dinesh.example.com",
            )
        )
    # Valid production config passes
    validate_production_security(
        Settings(
            app_env="production",
            app_debug=False,
            jwt_secret_key="a" * 40,
            cors_origins="https://dinesh.example.com",
        )
    )
