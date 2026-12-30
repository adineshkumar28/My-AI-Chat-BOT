"""Phase 4 Anthropic Claude API integration tests (mocked SDK, real DB & HTTP)."""

from __future__ import annotations

import json
import tempfile
from pathlib import Path
from types import SimpleNamespace
from typing import Generator

import anthropic
import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings
from app.db.init_db import init_database
from app.db.session import get_db
from app.main import app
from app.models.chat import Message, UsageLog
from app.services.anthropic_service import (
    AnthropicService,
    build_anthropic_messages,
    get_anthropic_service,
)


def _parse_sse(raw: str) -> list[tuple[str, dict]]:
    events: list[tuple[str, dict]] = []
    current_event = "message"
    data_lines: list[str] = []
    for line in raw.splitlines():
        if line.startswith("event:"):
            current_event = line.split(":", 1)[1].strip()
        elif line.startswith("data:"):
            data_lines.append(line.split(":", 1)[1].strip())
        elif line == "" and data_lines:
            events.append((current_event, json.loads("\n".join(data_lines))))
            current_event = "message"
            data_lines = []
    return events


class _FakeSyncClient:
    def __init__(self, handler):
        self._handler = handler
        self.messages = SimpleNamespace(create=self._create)

    def _create(self, **kwargs):
        return self._handler(**kwargs)


class _FakeAsyncStream:
    def __init__(self, chunks: list[str], final_msg):
        self._chunks = chunks
        self._final_msg = final_msg

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_args):
        return False

    @property
    def text_stream(self):
        async def _gen():
            for chunk in self._chunks:
                yield chunk

        return _gen()

    async def get_final_message(self):
        return self._final_msg


class _FakeAsyncClient:
    def __init__(self, stream_handler):
        self._stream_handler = stream_handler
        self.messages = SimpleNamespace(stream=self._stream)

    def _stream(self, **kwargs):
        return self._stream_handler(**kwargs)


@pytest.fixture()
def configured_claude_env(monkeypatch) -> Generator[dict, None, None]:
    fake_secret = "sk-ant-test-redacted-value-987654"
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv("JWT_SECRET_KEY", "test-jwt-secret-key-phase-4-abcdef123456")
    monkeypatch.setenv("ANTHROPIC_API_KEY", fake_secret)
    monkeypatch.setenv("ANTHROPIC_HAIKU_MODEL_ID", "env-configured-haiku-model")
    monkeypatch.setenv("ANTHROPIC_SONNET_MODEL_ID", "env-configured-sonnet-model")
    monkeypatch.setenv("ANTHROPIC_OPUS_MODEL_ID", "")  # Intentionally blank
    monkeypatch.setenv("USD_TO_INR_RATE", "85.0")
    monkeypatch.setenv("HAIKU_INPUT_PRICE_PER_M_USD", "1.0")
    monkeypatch.setenv("HAIKU_OUTPUT_PRICE_PER_M_USD", "5.0")
    monkeypatch.setenv("SONNET_INPUT_PRICE_PER_M_USD", "3.0")
    monkeypatch.setenv("SONNET_OUTPUT_PRICE_PER_M_USD", "15.0")
    get_settings.cache_clear()

    recorded_calls: list[dict] = []
    state = {"secret": fake_secret, "calls": recorded_calls, "raise_exc": None}

    def sync_handler(**kwargs):
        recorded_calls.append(kwargs)
        if state["raise_exc"] is not None:
            raise state["raise_exc"]
        return SimpleNamespace(
            model=kwargs["model"],
            stop_reason="end_turn",
            content=[SimpleNamespace(type="text", text=f"Reply from {kwargs['model']}")],
            usage=SimpleNamespace(input_tokens=1000, output_tokens=500),
        )

    def async_stream_handler(**kwargs):
        recorded_calls.append(kwargs)
        if state["raise_exc"] is not None:
            raise state["raise_exc"]
        final = SimpleNamespace(
            model=kwargs["model"],
            stop_reason="end_turn",
            content=[SimpleNamespace(type="text", text="Hello streaming world")],
            usage=SimpleNamespace(input_tokens=2000, output_tokens=1000),
        )
        return _FakeAsyncStream(["Hello ", "streaming ", "world"], final)

    fake_service = AnthropicService(
        sync_client_factory=lambda **_kw: _FakeSyncClient(sync_handler),
        async_client_factory=lambda **_kw: _FakeAsyncClient(async_stream_handler),
    )

    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = Path(tmpdir) / "phase4.db"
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

        def override_get_db():
            db = TestingSessionLocal()
            try:
                yield db
            finally:
                db.close()

        app.dependency_overrides[get_db] = override_get_db
        app.dependency_overrides[get_anthropic_service] = lambda: fake_service

        with TestClient(app) as client:
            reg = client.post(
                "/api/v1/auth/register",
                json={
                    "email": "claude@example.com",
                    "full_name": "Dinesh",
                    "password": "StrongPassword!1",
                },
            )
            assert reg.status_code == 201
            headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}
            state["client"] = client
            state["headers"] = headers
            state["session_maker"] = TestingSessionLocal
            state["user_id"] = reg.json()["user"]["id"]
            yield state

        app.dependency_overrides.clear()
        test_engine.dispose()
        get_settings.cache_clear()


def test_build_anthropic_messages_coalesces_roles() -> None:
    msgs = [
        Message(conversation_id="c", role="assistant", content="stray lead"),
        Message(conversation_id="c", role="user", content="First"),
        Message(conversation_id="c", role="user", content="Second"),
        Message(conversation_id="c", role="assistant", content="Answer 1"),
        Message(conversation_id="c", role="assistant", content="Answer 2"),
        Message(conversation_id="c", role="user", content="Follow-up"),
    ]
    result = build_anthropic_messages(msgs)
    assert result == [
        {"role": "user", "content": "First\n\nSecond"},
        {"role": "assistant", "content": "Answer 1\n\nAnswer 2"},
        {"role": "user", "content": "Follow-up"},
    ]


def test_unconfigured_api_key_returns_503(monkeypatch) -> None:
    monkeypatch.setenv("ANTHROPIC_API_KEY", "")
    monkeypatch.setenv("ANTHROPIC_SONNET_MODEL_ID", "env-sonnet")
    get_settings.cache_clear()

    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = Path(tmpdir) / "nokey.db"
        test_engine = create_engine(
            f"sqlite:///{db_path.as_posix()}",
            connect_args={"check_same_thread": False},
            future=True,
        )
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
                json={
                    "email": "nokey@example.com",
                    "full_name": "No Key",
                    "password": "StrongPassword!1",
                },
            )
            headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}
            resp = client.post(
                "/api/v1/chat",
                headers=headers,
                json={"message": "Hello"},
            )
            assert resp.status_code == 503
            assert resp.json()["error"]["code"] == "provider_not_configured"
        app.dependency_overrides.clear()
        test_engine.dispose()
        get_settings.cache_clear()


def test_unconfigured_model_tier_returns_503(configured_claude_env) -> None:
    client = configured_claude_env["client"]
    headers = configured_claude_env["headers"]
    resp = client.post(
        "/api/v1/chat",
        headers=headers,
        json={"message": "Need deep reasoning", "model_tier": "opus"},
    )
    assert resp.status_code == 503
    assert "ANTHROPIC_OPUS_MODEL_ID" in resp.json()["error"]["message"]
    assert configured_claude_env["calls"] == []


def test_chat_context_model_switching_usage_and_regenerate(configured_claude_env) -> None:
    client = configured_claude_env["client"]
    headers = configured_claude_env["headers"]
    sm = configured_claude_env["session_maker"]

    # Turn 1: Sonnet (3/15 USD per 1M, FX 85) -> 1000 in + 500 out
    # USD = 0.003 + 0.0075 = 0.0105, INR = 0.8925
    r1 = client.post(
        "/api/v1/chat",
        headers=headers,
        json={"message": "Explain FastAPI dependencies", "mode": "coding", "model_tier": "sonnet"},
    )
    assert r1.status_code == 200, r1.text
    b1 = r1.json()
    conv_id = b1["conversation"]["id"]
    assert b1["assistant_message"]["model_id"] == "env-configured-sonnet-model"
    assert b1["assistant_message"]["input_tokens"] == 1000
    assert b1["assistant_message"]["output_tokens"] == 500
    assert b1["assistant_message"]["estimated_cost_usd"] == pytest.approx(0.0105)
    assert b1["assistant_message"]["estimated_cost_inr"] == pytest.approx(0.8925)
    assert "Mode: Software Development & Coding" in configured_claude_env["calls"][0]["system"]

    # Turn 2: Switch to Haiku (1/5 USD per 1M, FX 85) -> 1000 in + 500 out
    # USD = 0.001 + 0.0025 = 0.0035, INR = 0.2975
    r2 = client.post(
        "/api/v1/chat",
        headers=headers,
        json={"conversation_id": conv_id, "message": "Summarize briefly", "model_tier": "haiku"},
    )
    assert r2.status_code == 200, r2.text
    b2 = r2.json()
    assert b2["assistant_message"]["model_id"] == "env-configured-haiku-model"
    assert b2["assistant_message"]["estimated_cost_inr"] == pytest.approx(0.2975)
    # Context passed to SDK includes prior turn
    assert len(configured_claude_env["calls"][1]["messages"]) == 3

    # Regenerate last assistant response without duplicating user prompt
    r3 = client.post(
        "/api/v1/chat",
        headers=headers,
        json={"conversation_id": conv_id, "regenerate": True, "model_tier": "haiku"},
    )
    assert r3.status_code == 200, r3.text
    assert r3.json()["conversation"]["message_count"] == 4
    assert len(configured_claude_env["calls"][2]["messages"]) == 3

    # UsageLog rows match 3 real calls
    with sm() as db:
        logs = db.query(UsageLog).all()
        assert len(logs) == 3
        assert all(l.status == "success" for l in logs)


def test_streaming_chat_sse_and_token_logging(configured_claude_env) -> None:
    client = configured_claude_env["client"]
    headers = configured_claude_env["headers"]
    sm = configured_claude_env["session_maker"]

    resp = client.post(
        "/api/v1/chat/stream",
        headers=headers,
        json={"message": "Stream a greeting", "mode": "general", "model_tier": "sonnet"},
    )
    assert resp.status_code == 200
    assert resp.headers["content-type"].startswith("text/event-stream")

    events = _parse_sse(resp.text)
    event_names = [name for name, _ in events]
    assert event_names[0] == "meta"
    assert event_names.count("delta") == 3
    assert event_names[-1] == "done"

    deltas = "".join(data["text"] for name, data in events if name == "delta")
    assert deltas == "Hello streaming world"

    done_payload = events[-1][1]
    assert done_payload["assistant_message"]["content"] == "Hello streaming world"
    assert done_payload["assistant_message"]["input_tokens"] == 2000
    assert done_payload["assistant_message"]["output_tokens"] == 1000
    assert done_payload["usage_summary"]["monthly_tokens"] == 3000

    with sm() as db:
        logs = db.query(UsageLog).all()
        assert len(logs) == 1
        assert logs[0].input_tokens == 2000
        assert logs[0].output_tokens == 1000


def test_budget_guard_blocks_before_calling_claude(configured_claude_env) -> None:
    client = configured_claude_env["client"]
    headers = configured_claude_env["headers"]
    sm = configured_claude_env["session_maker"]
    user_id = configured_claude_env["user_id"]

    client.patch(
        "/api/v1/settings",
        headers=headers,
        json={"monthly_budget_inr": 50.0, "block_on_budget_reached": True},
    )
    with sm() as db:
        db.add(
            UsageLog(
                user_id=user_id,
                model_tier="sonnet",
                model_name="env-configured-sonnet-model",
                input_tokens=100,
                output_tokens=100,
                input_price_per_m_usd=3.0,
                output_price_per_m_usd=15.0,
                usd_to_inr_rate=85.0,
                estimated_cost_usd=0.6,
                estimated_cost_inr=51.0,
                status="success",
            )
        )
        db.commit()

    # Non-streaming blocked
    r1 = client.post("/api/v1/chat", headers=headers, json={"message": "Should block"})
    assert r1.status_code == 402
    assert r1.json()["error"]["code"] == "budget_exceeded"
    # Streaming blocked pre-flight
    r2 = client.post("/api/v1/chat/stream", headers=headers, json={"message": "Should block"})
    assert r2.status_code == 402
    assert configured_claude_env["calls"] == []

    # Disabling hard block allows the call
    client.patch(
        "/api/v1/settings",
        headers=headers,
        json={"block_on_budget_reached": False},
    )
    r3 = client.post("/api/v1/chat", headers=headers, json={"message": "Allowed now"})
    assert r3.status_code == 200
    assert r3.json()["usage_summary"]["alert_level"] == "limit_100"


def test_anthropic_errors_translated_and_secret_scrubbed(configured_claude_env) -> None:
    client = configured_claude_env["client"]
    headers = configured_claude_env["headers"]
    secret = configured_claude_env["secret"]
    sm = configured_claude_env["session_maker"]

    req = httpx.Request("POST", "https://api.anthropic.com/v1/messages")
    resp_401 = httpx.Response(401, request=req)
    resp_429 = httpx.Response(429, request=req)

    cases = [
        (anthropic.APITimeoutError(request=req), 504, "anthropic_timeout"),
        (anthropic.RateLimitError(f"rate limited {secret}", response=resp_429, body=None), 429, "anthropic_rate_limit"),
        (anthropic.AuthenticationError(f"bad key {secret}", response=resp_401, body=None), 502, "anthropic_auth_error"),
    ]
    for exc, expected_status, expected_code in cases:
        configured_claude_env["raise_exc"] = exc
        r = client.post("/api/v1/chat", headers=headers, json={"message": "Trigger error"})
        assert r.status_code == expected_status
        assert r.json()["error"]["code"] == expected_code
        assert secret not in r.text

    with sm() as db:
        error_logs = db.query(UsageLog).filter(UsageLog.status == "error").all()
        assert len(error_logs) == 3
