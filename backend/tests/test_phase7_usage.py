"""Phase 7 token usage reporting, daily series, month filtering, and CSV export tests."""

from __future__ import annotations

import csv
import io
import tempfile
from datetime import datetime, timezone
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.db.init_db import init_database
from app.db.session import get_db
from app.main import app
from app.models.chat import UsageLog


def test_usage_month_filter_daily_series_thresholds_and_csv_export(monkeypatch) -> None:
    monkeypatch.setenv("USD_TO_INR_RATE", "85.0")
    get_settings.cache_clear()

    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = Path(tmpdir) / "phase7.db"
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
            r_a = client.post(
                "/api/v1/auth/register",
                json={"email": "costa@example.com", "full_name": "A", "password": "StrongPassword!1"},
            )
            r_b = client.post(
                "/api/v1/auth/register",
                json={"email": "costb@example.com", "full_name": "B", "password": "StrongPassword!1"},
            )
            h_a = {"Authorization": f"Bearer {r_a.json()['access_token']}"}
            h_b = {"Authorization": f"Bearer {r_b.json()['access_token']}"}
            user_a_id = r_a.json()["user"]["id"]
            user_b_id = r_b.json()["user"]["id"]

            client.patch("/api/v1/settings", headers=h_a, json={"monthly_budget_inr": 100.0})

            with TestingSessionLocal() as db:
                # Nov 2026 entry
                db.add(
                    UsageLog(
                        user_id=user_a_id,
                        model_tier="haiku",
                        model_name="env-haiku",
                        input_tokens=500,
                        output_tokens=200,
                        input_price_per_m_usd=1.0,
                        output_price_per_m_usd=5.0,
                        usd_to_inr_rate=85.0,
                        estimated_cost_usd=0.0015,
                        estimated_cost_inr=20.0,
                        status="success",
                        created_at=datetime(2026, 11, 15, 10, 0, tzinfo=timezone.utc),
                    )
                )
                # Two Dec 2026 entries on same day reaching 92%
                db.add(
                    UsageLog(
                        user_id=user_a_id,
                        model_tier="sonnet",
                        model_name="=CMD('evil')",  # Formula injection test
                        input_tokens=1000,
                        output_tokens=500,
                        input_price_per_m_usd=3.0,
                        output_price_per_m_usd=15.0,
                        usd_to_inr_rate=85.0,
                        estimated_cost_usd=0.5,
                        estimated_cost_inr=42.0,
                        status="success",
                        created_at=datetime(2026, 12, 10, 9, 0, tzinfo=timezone.utc),
                    )
                )
                db.add(
                    UsageLog(
                        user_id=user_a_id,
                        model_tier="opus",
                        model_name="env-opus",
                        input_tokens=2000,
                        output_tokens=1000,
                        input_price_per_m_usd=15.0,
                        output_price_per_m_usd=75.0,
                        usd_to_inr_rate=85.0,
                        estimated_cost_usd=0.6,
                        estimated_cost_inr=50.0,
                        status="success",
                        created_at=datetime(2026, 12, 10, 14, 0, tzinfo=timezone.utc),
                    )
                )
                # Another user's log (must NOT appear in A's summary or CSV)
                db.add(
                    UsageLog(
                        user_id=user_b_id,
                        model_tier="sonnet",
                        model_name="secret-b-model",
                        input_tokens=9999,
                        output_tokens=9999,
                        input_price_per_m_usd=3.0,
                        output_price_per_m_usd=15.0,
                        usd_to_inr_rate=85.0,
                        estimated_cost_usd=5.0,
                        estimated_cost_inr=500.0,
                        status="success",
                        created_at=datetime(2026, 12, 10, 12, 0, tzinfo=timezone.utc),
                    )
                )
                db.commit()

            # Check Dec 2026 summary: 92% warn_90, all_time includes Nov + Dec
            dec = client.get("/api/v1/usage/summary?month=2026-12", headers=h_a).json()
            assert dec["monthly_cost_inr"] == 92.0
            assert dec["alert_level"] == "warn_90"
            assert dec["calls_blocked"] is False
            assert dec["all_time_requests"] == 3
            assert dec["all_time_cost_inr"] == 112.0

            # Invalid month returns 400
            assert client.get("/api/v1/usage/summary?month=2026-99", headers=h_a).status_code == 400

            # Daily series aggregates Dec 10 into 2 requests, 3000 in, 1500 out
            daily = client.get("/api/v1/usage/daily?month=2026-12", headers=h_a).json()
            assert len(daily) == 31
            day10 = next(d for d in daily if d["date"] == "2026-12-10")
            assert day10["requests"] == 2
            assert day10["input_tokens"] == 3000
            assert day10["output_tokens"] == 1500
            assert day10["cost_inr"] == 92.0

            # CSV export: contains only user A rows and neutralizes formula injection
            csv_resp = client.get("/api/v1/usage/export?month=2026-12", headers=h_a)
            assert csv_resp.status_code == 200
            assert csv_resp.headers["content-type"].startswith("text/csv")
            assert "secret-b-model" not in csv_resp.text
            rows = list(csv.reader(io.StringIO(csv_resp.text)))
            assert len(rows) == 3  # header + 2 Dec rows
            model_names = [r[2] for r in rows[1:]]
            assert "'=CMD('evil')" in model_names

            # User B sees only their own CSV row
            csv_b = client.get("/api/v1/usage/export?month=2026-12", headers=h_b)
            assert "secret-b-model" in csv_b.text
            assert "env-opus" not in csv_b.text

        app.dependency_overrides.clear()
        test_engine.dispose()
        get_settings.cache_clear()
