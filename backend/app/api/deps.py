"""Shared FastAPI dependencies for authentication and user settings."""

from __future__ import annotations

import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import UnauthorizedError
from app.core.security import decode_access_token
from app.db.session import get_db
from app.models.user import User, UserSettings

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise UnauthorizedError("Missing Bearer authentication token.")
    try:
        payload = decode_access_token(credentials.credentials)
    except jwt.PyJWTError as exc:
        raise UnauthorizedError("Invalid or expired authentication token.") from exc

    user_id = payload.get("sub")
    if not isinstance(user_id, str) or not user_id:
        raise UnauthorizedError("Invalid token subject.")

    user = db.query(User).filter(User.id == user_id, User.is_active.is_(True)).first()
    if user is None:
        raise UnauthorizedError("User account not found or inactive.")
    return user


def get_or_create_user_settings(db: Session, user: User) -> UserSettings:
    existing = db.query(UserSettings).filter(UserSettings.user_id == user.id).first()
    if existing is not None:
        return existing
    app_settings = get_settings()
    created = UserSettings(
        user_id=user.id,
        default_model_tier=app_settings.default_model_tier,
        theme="system",
        monthly_budget_inr=app_settings.default_monthly_budget_inr,
        block_on_budget_reached=app_settings.block_calls_on_budget_reached,
        max_output_tokens=app_settings.default_max_output_tokens,
        temperature=0.7,
        stream_responses=True,
    )
    db.add(created)
    db.commit()
    db.refresh(created)
    return created
