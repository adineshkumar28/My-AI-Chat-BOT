"""Token usage summary, daily series, per-request ledger, and CSV export routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_or_create_user_settings
from app.db.session import get_db
from app.models.chat import UsageLog
from app.models.user import User
from app.schemas.chat import DailyUsagePoint, UsageLogResponse, UsageSummaryResponse
from app.services.usage_service import (
    export_usage_logs_csv,
    get_daily_usage_series,
    get_usage_summary,
)

router = APIRouter(prefix="/usage", tags=["usage"])


@router.get("/summary", response_model=UsageSummaryResponse)
def read_usage_summary(
    month: str | None = Query(default=None, description="Optional month filter (YYYY-MM)"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UsageSummaryResponse:
    user_settings = get_or_create_user_settings(db, current_user)
    return get_usage_summary(db, current_user.id, user_settings, month=month)


@router.get("/daily", response_model=list[DailyUsagePoint])
def read_daily_usage(
    month: str | None = Query(default=None, description="Optional month filter (YYYY-MM)"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[DailyUsagePoint]:
    return get_daily_usage_series(db, current_user.id, month=month)


@router.get("/logs", response_model=list[UsageLogResponse])
def read_usage_logs(
    model_tier: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[UsageLogResponse]:
    query = db.query(UsageLog).filter(UsageLog.user_id == current_user.id)
    if model_tier:
        query = query.filter(UsageLog.model_tier == model_tier)
    rows = query.order_by(UsageLog.created_at.desc()).offset(offset).limit(limit).all()
    return [UsageLogResponse.model_validate(row) for row in rows]


@router.get("/export")
def export_usage_csv(
    month: str | None = Query(default=None, description="Optional month filter (YYYY-MM)"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    filename, csv_content = export_usage_logs_csv(db, current_user.id, month=month)
    return Response(
        content=csv_content,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
