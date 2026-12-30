"""Phase 9 secure file upload, PDF extraction, and document analysis tests."""

from __future__ import annotations

import tempfile
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.db.init_db import init_database
from app.db.session import get_db
from app.main import app
from app.services.anthropic_service import AnthropicService, get_anthropic_service


def _build_minimal_pdf(text: str) -> bytes:
    """Create a minimal valid single-page PDF containing readable ASCII text."""
    escaped = text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    stream = f"BT /F1 12 Tf 72 720 Td ({escaped}) Tj ET".encode("latin-1")
    objects = [
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        (
            b"3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources "
            b"<< /Font << /F1 4 0 R >> >> /MediaBox [0 0 612 792] /Contents 5 0 R >>\nendobj\n"
        ),
        b"4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
        (
            f"5 0 obj\n<< /Length {len(stream)} >>\nstream\n".encode("latin-1")
            + stream
            + b"\nendstream\nendobj\n"
        ),
    ]
    out = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for obj in objects:
        offsets.append(len(out))
        out.extend(obj)
    xref_start = len(out)
    out.extend(f"xref\n0 {len(offsets)}\n0000000000 65535 f \n".encode("latin-1"))
    for off in offsets[1:]:
        out.extend(f"{off:010d} 00000 n \n".encode("latin-1"))
    out.extend(
        f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref_start}\n%%EOF\n".encode(
            "latin-1"
        )
    )
    return bytes(out)


@pytest.fixture()
def files_env(monkeypatch):
    with tempfile.TemporaryDirectory() as tmpdir:
        upload_dir = Path(tmpdir) / "uploads"
        db_path = Path(tmpdir) / "phase9.db"

        monkeypatch.setenv("APP_ENV", "test")
        monkeypatch.setenv("JWT_SECRET_KEY", "test-phase-9-strong-secret-key-0123456789abcdef")
        monkeypatch.setenv("UPLOAD_DIR", str(upload_dir))
        monkeypatch.setenv("MAX_UPLOAD_SIZE_MB", "1")
        monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-ant-phase9-fake-test-key-0001")
        monkeypatch.setenv("ANTHROPIC_SONNET_MODEL_ID", "env-configured-sonnet")
        get_settings.cache_clear()

        captured_calls: list[dict] = []

        class _FakeClient:
            def __init__(self, **_kw):
                self.messages = SimpleNamespace(create=self._create)

            def _create(self, **kwargs):
                captured_calls.append(kwargs)
                return SimpleNamespace(
                    model=kwargs["model"],
                    stop_reason="end_turn",
                    content=[SimpleNamespace(type="text", text="Analyzed attached document.")],
                    usage=SimpleNamespace(input_tokens=400, output_tokens=100),
                )

        fake_service = AnthropicService(sync_client_factory=_FakeClient)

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
        app.dependency_overrides[get_anthropic_service] = lambda: fake_service

        with TestClient(app) as client:
            reg_a = client.post(
                "/api/v1/auth/register",
                json={"email": "filea@example.com", "full_name": "A", "password": "StrongPassword1"},
            )
            reg_b = client.post(
                "/api/v1/auth/register",
                json={"email": "fileb@example.com", "full_name": "B", "password": "StrongPassword1"},
            )
            yield {
                "client": client,
                "headers_a": {"Authorization": f"Bearer {reg_a.json()['access_token']}"},
                "headers_b": {"Authorization": f"Bearer {reg_b.json()['access_token']}"},
                "upload_dir": upload_dir,
                "calls": captured_calls,
            }

        app.dependency_overrides.clear()
        test_engine.dispose()
        get_settings.cache_clear()


def test_upload_validation_security_and_cleanup(files_env) -> None:
    client = files_env["client"]
    h_a = files_env["headers_a"]
    h_b = files_env["headers_b"]
    upload_dir: Path = files_env["upload_dir"]

    # Disallowed extension
    bad_ext = client.post(
        "/api/v1/files/upload",
        headers=h_a,
        files={"file": ("malware.exe", b"MZ...", "application/octet-stream")},
    )
    assert bad_ext.status_code == 400
    assert bad_ext.json()["error"]["code"] == "unsupported_file_type"

    # Binary null bytes masquerading as .txt
    bad_bin = client.post(
        "/api/v1/files/upload",
        headers=h_a,
        files={"file": ("fake.txt", b"hello\x00world", "text/plain")},
    )
    assert bad_bin.status_code == 400
    assert bad_bin.json()["error"]["code"] == "binary_file_rejected"

    # Oversized file (> 1 MB limit in fixture)
    too_big = client.post(
        "/api/v1/files/upload",
        headers=h_a,
        files={"file": ("big.txt", b"a" * (1024 * 1024 + 5), "text/plain")},
    )
    assert too_big.status_code == 413
    assert too_big.json()["error"]["code"] == "file_too_large"

    # Path traversal sanitized and stored under UUID filename
    ok = client.post(
        "/api/v1/files/upload",
        headers=h_a,
        files={"file": ("../../etc/resume_notes.txt", b"Python FastAPI SQL", "text/plain")},
    )
    assert ok.status_code == 201, ok.text
    meta = ok.json()
    assert meta["original_filename"] == "resume_notes.txt"
    assert "Python FastAPI SQL" in meta["extracted_text_preview"]
    stored_files = list(upload_dir.iterdir())
    assert len(stored_files) == 1
    assert stored_files[0].name != "resume_notes.txt"

    # User B cannot access or delete User A's file
    assert client.get(f"/api/v1/files/{meta['id']}", headers=h_b).status_code == 404
    assert client.delete(f"/api/v1/files/{meta['id']}", headers=h_b).status_code == 404

    # User A delete removes DB row + file on disk
    assert client.delete(f"/api/v1/files/{meta['id']}", headers=h_a).status_code == 204
    assert list(upload_dir.iterdir()) == []
    assert client.get(f"/api/v1/files/{meta['id']}", headers=h_a).status_code == 404


def test_pdf_extraction_and_chat_document_injection(files_env) -> None:
    client = files_env["client"]
    h_a = files_env["headers_a"]
    h_b = files_env["headers_b"]

    pdf_bytes = _build_minimal_pdf("Dinesh Resume Highlights: FastAPI and React")
    up = client.post(
        "/api/v1/files/upload",
        headers=h_a,
        files={"file": ("resume.pdf", pdf_bytes, "application/pdf")},
    )
    assert up.status_code == 201, up.text
    file_id = up.json()["id"]
    assert "FastAPI" in (up.json()["extracted_text_preview"] or "")

    # User B cannot attach User A's file to chat
    cross = client.post(
        "/api/v1/chat",
        headers=h_b,
        json={"message": "Steal doc", "file_ids": [file_id]},
    )
    assert cross.status_code == 404

    # User A attaches PDF to chat -> injected into Claude messages payload
    chat = client.post(
        "/api/v1/chat",
        headers=h_a,
        json={
            "message": "Summarize my resume skills",
            "mode": "job_search",
            "model_tier": "sonnet",
            "file_ids": [file_id],
        },
    )
    assert chat.status_code == 200, chat.text
    sent_payload = files_env["calls"][0]["messages"][-1]["content"]
    assert '<attached_document filename="resume.pdf"' in sent_payload
    assert "Dinesh Resume Highlights: FastAPI and React" in sent_payload
    assert "Summarize my resume skills" in sent_payload

    # File is now linked to the created conversation
    detail = client.get(f"/api/v1/files/{file_id}", headers=h_a).json()
    assert detail["conversation_id"] == chat.json()["conversation"]["id"]
