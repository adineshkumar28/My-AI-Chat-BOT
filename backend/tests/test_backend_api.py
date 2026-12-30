"""Phase 3 FastAPI backend, SQLAlchemy schema, and CRUD API tests."""

from __future__ import annotations

import os
import tempfile
from pathlib import Path
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, inspect
from sqlalchemy.orm import Session, sessionmaker

# Configure clean test env BEFORE importing app modules
os.environ["APP_ENV"] = "test"
os.environ["JWT_SECRET_KEY"] = "test-only-super-secret-key-for-unit-tests-123456"
os.environ["ANTHROPIC_API_KEY"] = ""
os.environ["ANTHROPIC_HAIKU_MODEL_ID"] = ""
os.environ["ANTHROPIC_SONNET_MODEL_ID"] = ""
os.environ["ANTHROPIC_OPUS_MODEL_ID"] = ""

from app.core.config import get_settings  # noqa: E402
from app.db.init_db import init_database  # noqa: E402
from app.db.session import get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models.chat import UsageLog  # noqa: E402
from app.services.usage_service import calculate_cost_usd_inr  # noqa: E402


@pytest.fixture()
def test_env() -> Generator[tuple[TestClient, sessionmaker[Session], object], None, None]:
    get_settings.cache_clear()
    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = Path(tmpdir) / "test_dinesh_ai.db"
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

        TestingSessionLocal = sessionmaker(
            autocommit=False, autoflush=False, bind=test_engine, future=True
        )

        with TestingSessionLocal() as db:
            init_database(test_engine, db)

        def override_get_db() -> Generator[Session, None, None]:
            db = TestingSessionLocal()
            try:
                yield db
            finally:
                db.close()

        app.dependency_overrides[get_db] = override_get_db
        with TestClient(app) as client:
            yield client, TestingSessionLocal, test_engine

        app.dependency_overrides.clear()
        test_engine.dispose()


def _register_and_auth(
    client: TestClient, email: str, name: str = "Dinesh Tester", password: str = "StrongPass!123"
) -> tuple[dict[str, str], dict]:
    resp = client.post(
        "/api/v1/auth/register",
        json={"email": email, "full_name": name, "password": password},
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    headers = {"Authorization": f"Bearer {data['access_token']}"}
    return headers, data["user"]


def test_all_9_database_tables_created(test_env) -> None:
    _client, _session_maker, test_engine = test_env
    tables = set(inspect(test_engine).get_table_names())
    expected = {
        "users",
        "user_settings",
        "ai_models",
        "conversations",
        "messages",
        "usage_logs",
        "uploaded_files",
        "job_applications",
        "learning_progress",
    }
    assert expected.issubset(tables)


def test_health_endpoints_public(test_env) -> None:
    client, _sm, _eng = test_env
    for path in ("/health", "/api/v1/health"):
        resp = client.get(path)
        assert resp.status_code == 200
        body = resp.json()
        assert body["status"] == "ok"
        assert body["database"] == "connected"
        assert body["anthropic_api_configured"] is False
        assert "anthropic_api_key" not in body


def test_private_routes_require_jwt(test_env) -> None:
    client, _sm, _eng = test_env
    for path in (
        "/api/v1/auth/me",
        "/api/v1/models",
        "/api/v1/settings",
        "/api/v1/conversations",
        "/api/v1/usage/summary",
        "/api/v1/jobs",
        "/api/v1/learning",
        "/api/v1/files",
    ):
        resp = client.get(path)
        assert resp.status_code == 401, f"{path} returned {resp.status_code}"


def test_register_login_duplicate_and_me(test_env) -> None:
    client, _sm, _eng = test_env
    headers, user = _register_and_auth(client, "dinesh@example.com")
    assert user["email"] == "dinesh@example.com"
    assert "hashed_password" not in user

    # Duplicate rejected
    dup = client.post(
        "/api/v1/auth/register",
        json={"email": "DINESH@example.com", "full_name": "Dup", "password": "StrongPass!123"},
    )
    assert dup.status_code == 409

    # Bad password rejected
    bad_login = client.post(
        "/api/v1/auth/login",
        json={"email": "dinesh@example.com", "password": "WrongPassword"},
    )
    assert bad_login.status_code == 401

    # Valid login works
    ok_login = client.post(
        "/api/v1/auth/login",
        json={"email": "dinesh@example.com", "password": "StrongPass!123"},
    )
    assert ok_login.status_code == 200
    assert ok_login.json()["token_type"] == "bearer"

    me = client.get("/api/v1/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["id"] == user["id"]


def test_models_seeded_without_invented_ids(test_env) -> None:
    client, _sm, _eng = test_env
    headers, _user = _register_and_auth(client, "models@example.com")

    resp = client.get("/api/v1/models", headers=headers)
    assert resp.status_code == 200
    models = resp.json()
    assert [m["tier"] for m in models] == ["haiku", "sonnet", "opus"]
    for m in models:
        assert m["model_id"] is None
        assert m["is_enabled"] is False
        assert m["configured"] is False

    modes_resp = client.get("/api/v1/modes")
    assert modes_resp.status_code == 200
    assert len(modes_resp.json()) == 9


def test_settings_get_and_patch_never_exposes_secrets(test_env) -> None:
    client, _sm, _eng = test_env
    headers, _user = _register_and_auth(client, "settings@example.com")

    get_resp = client.get("/api/v1/settings", headers=headers)
    assert get_resp.status_code == 200
    body = get_resp.json()
    assert body["default_model_tier"] == "sonnet"
    assert "api_key" not in str(body).lower().replace("anthropic_api_configured", "")

    patch_resp = client.patch(
        "/api/v1/settings",
        headers=headers,
        json={
            "default_model_tier": "haiku",
            "monthly_budget_inr": 2500,
            "theme": "dark",
            "max_output_tokens": 1024,
            "temperature": 0.3,
        },
    )
    assert patch_resp.status_code == 200
    updated = patch_resp.json()
    assert updated["default_model_tier"] == "haiku"
    assert updated["monthly_budget_inr"] == 2500
    assert updated["theme"] == "dark"
    assert updated["max_output_tokens"] == 1024
    assert updated["temperature"] == 0.3


def test_conversation_crud_and_user_isolation(test_env) -> None:
    client, _sm, _eng = test_env
    headers_a, _ = _register_and_auth(client, "alice@example.com", "Alice")
    headers_b, _ = _register_and_auth(client, "bob@example.com", "Bob")

    create_resp = client.post(
        "/api/v1/conversations",
        headers=headers_a,
        json={"title": "FastAPI Architecture Help", "mode": "coding", "model_tier": "sonnet"},
    )
    assert create_resp.status_code == 201
    conv_id = create_resp.json()["id"]

    # Bob cannot read, update, or delete Alice's conversation
    assert client.get(f"/api/v1/conversations/{conv_id}", headers=headers_b).status_code == 404
    assert (
        client.patch(
            f"/api/v1/conversations/{conv_id}",
            headers=headers_b,
            json={"title": "Hacked"},
        ).status_code
        == 404
    )
    assert client.delete(f"/api/v1/conversations/{conv_id}", headers=headers_b).status_code == 404

    # Alice can search, update, and delete
    listed = client.get("/api/v1/conversations?search=FastAPI&mode=coding", headers=headers_a)
    assert listed.status_code == 200
    assert len(listed.json()) == 1

    patched = client.patch(
        f"/api/v1/conversations/{conv_id}",
        headers=headers_a,
        json={"title": "Updated Title", "model_tier": "opus"},
    )
    assert patched.status_code == 200
    assert patched.json()["title"] == "Updated Title"
    assert patched.json()["model_tier"] == "opus"

    deleted = client.delete(f"/api/v1/conversations/{conv_id}", headers=headers_a)
    assert deleted.status_code == 204
    assert client.get(f"/api/v1/conversations/{conv_id}", headers=headers_a).status_code == 404


def test_conversation_search_matches_message_content(test_env) -> None:
    from app.models.chat import Message

    client, session_maker, _eng = test_env
    headers, _ = _register_and_auth(client, "search@example.com", "Searcher")
    conv = client.post(
        "/api/v1/conversations",
        headers=headers,
        json={"title": "Generic Title", "mode": "coding"},
    ).json()

    with session_maker() as db:
        db.add(
            Message(
                conversation_id=conv["id"],
                role="user",
                content="Debugging a unique Laravel queue worker deadlock",
            )
        )
        db.commit()

    hits = client.get("/api/v1/conversations?search=deadlock", headers=headers).json()
    assert len(hits) == 1
    assert hits[0]["id"] == conv["id"]


def test_usage_cost_calculation_and_budget_thresholds(test_env) -> None:
    client, session_maker, _eng = test_env
    headers, user = _register_and_auth(client, "usage@example.com")

    # Verify separate input/output pricing math
    usd, inr = calculate_cost_usd_inr(
        input_tokens=1_000_000,
        output_tokens=500_000,
        input_price_per_m_usd=3.0,
        output_price_per_m_usd=15.0,
        usd_to_inr_rate=85.0,
    )
    assert usd == 10.5
    assert inr == 892.5

    # Set budget to 100 INR with blocking enabled
    client.patch(
        "/api/v1/settings",
        headers=headers,
        json={"monthly_budget_inr": 100.0, "block_on_budget_reached": True},
    )

    # Zero state
    empty = client.get("/api/v1/usage/summary", headers=headers).json()
    assert empty["monthly_tokens"] == 0
    assert empty["alert_level"] == "ok"
    assert empty["calls_blocked"] is False

    # Add log reaching 75%
    with session_maker() as db:
        db.add(
            UsageLog(
                user_id=user["id"],
                model_tier="sonnet",
                model_name="configured-sonnet",
                input_tokens=1000,
                output_tokens=500,
                input_price_per_m_usd=3.0,
                output_price_per_m_usd=15.0,
                usd_to_inr_rate=85.0,
                estimated_cost_usd=0.882353,
                estimated_cost_inr=75.0,
                status="success",
            )
        )
        db.commit()

    warn70 = client.get("/api/v1/usage/summary", headers=headers).json()
    assert warn70["alert_level"] == "warn_70"
    assert warn70["calls_blocked"] is False

    # Add log pushing past 100%
    with session_maker() as db:
        db.add(
            UsageLog(
                user_id=user["id"],
                model_tier="opus",
                model_name="configured-opus",
                input_tokens=2000,
                output_tokens=1000,
                input_price_per_m_usd=15.0,
                output_price_per_m_usd=75.0,
                usd_to_inr_rate=85.0,
                estimated_cost_usd=0.352941,
                estimated_cost_inr=30.0,
                status="success",
            )
        )
        db.commit()

    limit100 = client.get("/api/v1/usage/summary", headers=headers).json()
    assert limit100["alert_level"] == "limit_100"
    assert limit100["calls_blocked"] is True
    assert limit100["monthly_cost_inr"] == 105.0

    logs = client.get("/api/v1/usage/logs", headers=headers).json()
    assert len(logs) == 2


def test_jobs_and_learning_crud_and_validation(test_env) -> None:
    client, _sm, _eng = test_env
    headers, _user = _register_and_auth(client, "tracker@example.com")

    # Job Application CRUD
    bad_job = client.post(
        "/api/v1/jobs",
        headers=headers,
        json={"company": "Acme", "role": "Dev", "match_score": 150},
    )
    assert bad_job.status_code == 422

    job = client.post(
        "/api/v1/jobs",
        headers=headers,
        json={
            "company": "Acme Corp",
            "role": "Full Stack Developer",
            "status": "applied",
            "match_score": 82.5,
        },
    )
    assert job.status_code == 201
    job_id = job.json()["id"]
    assert client.get("/api/v1/jobs?status=applied", headers=headers).json()[0]["id"] == job_id
    assert (
        client.patch(
            f"/api/v1/jobs/{job_id}", headers=headers, json={"status": "interview"}
        ).json()["status"]
        == "interview"
    )
    assert client.delete(f"/api/v1/jobs/{job_id}", headers=headers).status_code == 204

    # Learning Progress CRUD
    item = client.post(
        "/api/v1/learning",
        headers=headers,
        json={
            "topic": "SQLAlchemy 2.0 ORM",
            "category": "Python",
            "difficulty": "intermediate",
            "status": "in_progress",
            "progress_percent": 40,
        },
    )
    assert item.status_code == 201
    item_id = item.json()["id"]
    assert (
        client.patch(
            f"/api/v1/learning/{item_id}",
            headers=headers,
            json={"status": "completed", "progress_percent": 100, "quiz_score": 90.0},
        ).json()["status"]
        == "completed"
    )
    assert client.delete(f"/api/v1/learning/{item_id}", headers=headers).status_code == 204
