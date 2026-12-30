"""Phase 6 AI modes, specialized prompts, trackers, and web search boundary tests."""

from __future__ import annotations

import tempfile
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.db.init_db import init_database
from app.db.session import get_db
from app.main import app
from app.prompts.modes import AI_MODES, MODE_CAPABILITIES, get_system_prompt


def test_all_9_modes_have_specialized_prompts_and_guardrails() -> None:
    assert len(AI_MODES) == 9
    for mode in AI_MODES:
        prompt = get_system_prompt(mode)
        assert len(prompt) > 120, f"Prompt too short for mode: {mode}"
        assert len(MODE_CAPABILITIES.get(mode, [])) >= 3

    # Honesty & coverage checks
    coding = get_system_prompt("coding")
    for tech in ("PHP", "Laravel", "Python", "FastAPI", "React", "Flutter", "MySQL", "REST APIs"):
        assert tech in coding

    job = get_system_prompt("job_search")
    assert "NEVER fabricate current job vacancies" in job

    video_gen = get_system_prompt("video_generation")
    assert "Runway" in video_gen and "Kling" in video_gen
    assert "NEVER pretend" in video_gen

    animation = get_system_prompt("animation")
    assert "Blender" in animation


def test_modes_metadata_and_job_search_boundary(monkeypatch) -> None:
    monkeypatch.setenv("WEB_SEARCH_PROVIDER", "none")
    monkeypatch.setenv("WEB_SEARCH_API_KEY", "")
    monkeypatch.setenv("IMAGE_GEN_PROVIDER", "none")
    monkeypatch.setenv("IMAGE_GEN_API_KEY", "")
    monkeypatch.setenv("RUNWAY_API_KEY", "")
    monkeypatch.setenv("KLING_API_KEY", "")
    get_settings.cache_clear()

    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = Path(tmpdir) / "phase6.db"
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
            modes_resp = client.get("/api/v1/modes")
            assert modes_resp.status_code == 200
            modes = {m["key"]: m for m in modes_resp.json()}
            assert len(modes) == 9
            assert modes["job_search"]["web_search_configured"] is False
            assert modes["image_generation"]["image_provider_configured"] is False
            assert modes["video_generation"]["video_providers"] == {
                "runway_configured": False,
                "kling_configured": False,
            }
            assert "api_key" not in modes_resp.text.lower()

            # Register user and verify live job search returns honest 503
            reg = client.post(
                "/api/v1/auth/register",
                json={
                    "email": "jobs@example.com",
                    "full_name": "Dinesh",
                    "password": "StrongPassword!1",
                },
            )
            headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}
            search_resp = client.get(
                "/api/v1/jobs/search?query=python+developer", headers=headers
            )
            assert search_resp.status_code == 503
            assert search_resp.json()["error"]["code"] == "provider_not_configured"
            assert "never fabricates" in search_resp.json()["error"]["message"].lower()

            # Verify user isolation on JobApplication and LearningProgress
            job = client.post(
                "/api/v1/jobs",
                headers=headers,
                json={"company": "Acme", "role": "Engineer"},
            ).json()
            item = client.post(
                "/api/v1/learning",
                headers=headers,
                json={"topic": "FastAPI", "category": "Python"},
            ).json()

            reg2 = client.post(
                "/api/v1/auth/register",
                json={
                    "email": "other@example.com",
                    "full_name": "Other",
                    "password": "StrongPassword!1",
                },
            )
            headers2 = {"Authorization": f"Bearer {reg2.json()['access_token']}"}
            assert client.get("/api/v1/jobs", headers=headers2).json() == []
            assert client.delete(f"/api/v1/jobs/{job['id']}", headers=headers2).status_code == 404
            assert client.get("/api/v1/learning", headers=headers2).json() == []
            assert (
                client.delete(f"/api/v1/learning/{item['id']}", headers=headers2).status_code
                == 404
            )

        app.dependency_overrides.clear()
        test_engine.dispose()
        get_settings.cache_clear()
