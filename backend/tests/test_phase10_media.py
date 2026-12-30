"""Phase 10 external image and video (Runway/Kling) provider tests."""

from __future__ import annotations

import tempfile
from pathlib import Path
from types import SimpleNamespace

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.db.init_db import init_database
from app.db.session import get_db
from app.main import app


@pytest.fixture()
def media_client(monkeypatch):
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("JWT_SECRET_KEY", "test-phase-10-strong-secret-key-0123456789abcdef")
    monkeypatch.setenv("IMAGE_GEN_PROVIDER", "none")
    monkeypatch.setenv("IMAGE_GEN_API_KEY", "")
    monkeypatch.setenv("IMAGE_GEN_BASE_URL", "")
    monkeypatch.setenv("RUNWAY_API_KEY", "")
    monkeypatch.setenv("RUNWAY_BASE_URL", "")
    monkeypatch.setenv("KLING_API_KEY", "")
    monkeypatch.setenv("KLING_BASE_URL", "")
    get_settings.cache_clear()

    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = Path(tmpdir) / "phase10.db"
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
            reg = client.post(
                "/api/v1/auth/register",
                json={"email": "media@example.com", "full_name": "M", "password": "StrongPassword1"},
            )
            headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}
            yield client, headers
        app.dependency_overrides.clear()
        test_engine.dispose()
        get_settings.cache_clear()


def test_media_providers_unconfigured_returns_503_and_hides_secrets(media_client) -> None:
    client, headers = media_client
    status_resp = client.get("/api/v1/media/providers", headers=headers)
    assert status_resp.status_code == 200
    body = status_resp.json()
    assert body["image"]["configured"] is False
    assert body["video"]["runway_configured"] is False
    assert body["video"]["kling_configured"] is False

    img = client.post(
        "/api/v1/media/image",
        headers=headers,
        json={"prompt": "Minimalist desk workspace", "aspect_ratio": "16:9"},
    )
    assert img.status_code == 503
    assert img.json()["error"]["code"] == "provider_not_configured"

    vid = client.post(
        "/api/v1/media/video",
        headers=headers,
        json={"provider": "runway", "prompt": "Slow dolly in", "duration_seconds": 5},
    )
    assert vid.status_code == 503
    assert vid.json()["error"]["code"] == "provider_not_configured"


def test_configured_image_and_video_providers_delegate_cleanly(media_client, monkeypatch) -> None:
    client, headers = media_client
    monkeypatch.setenv("IMAGE_GEN_PROVIDER", "custom-flux")
    monkeypatch.setenv("IMAGE_GEN_API_KEY", "img-secret-key-123456")
    monkeypatch.setenv("IMAGE_GEN_BASE_URL", "https://image.example.invalid/v1/generate")
    monkeypatch.setenv("KLING_API_KEY", "kling-secret-key-123456")
    monkeypatch.setenv("KLING_BASE_URL", "https://kling.example.invalid/v1/videos")
    get_settings.cache_clear()

    class _FakeAsyncClient:
        def __init__(self, **_kw):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *_args):
            return False

        async def post(self, url, json=None, headers=None):
            assert "Bearer " in headers["Authorization"]
            if "image.example" in url:
                return SimpleNamespace(
                    status_code=200,
                    json=lambda: {"status": "completed", "url": "https://cdn.example.invalid/out.png", "id": "img_1"},
                )
            return SimpleNamespace(
                status_code=202,
                json=lambda: {"status": "queued", "task_id": "kling_task_42"},
            )

    monkeypatch.setattr(httpx, "AsyncClient", _FakeAsyncClient)

    img = client.post(
        "/api/v1/media/image",
        headers=headers,
        json={"prompt": "Minimalist desk workspace", "aspect_ratio": "16:9"},
    )
    assert img.status_code == 200
    assert img.json()["provider"] == "custom-flux"
    assert img.json()["url"] == "https://cdn.example.invalid/out.png"

    vid = client.post(
        "/api/v1/media/video",
        headers=headers,
        json={"provider": "kling", "prompt": "Developer sketching", "duration_seconds": 5},
    )
    assert vid.status_code == 200
    assert vid.json()["provider"] == "kling"
    assert vid.json()["job_id"] == "kling_task_42"
