"""Token usage calculation, daily/monthly/all-time aggregation, and CSV export."""

from __future__ import annotations

import calendar
import csv
import io
from datetime import datetime, timezone

from fastapi import status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError
from app.models.chat import AIModel, UsageLog
from app.models.user import UserSettings
from app.schemas.chat import DailyUsagePoint, ModelUsageBreakdown, UsageSummaryResponse


def calculate_cost_usd_inr(
    input_tokens: int,
    output_tokens: int,
    input_price_per_m_usd: float,
    output_price_per_m_usd: float,
    usd_to_inr_rate: float,
) -> tuple[float, float]:
    """Calculate separate input/output token cost in USD and INR."""
    safe_in = max(0, input_tokens)
    safe_out = max(0, output_tokens)
    cost_usd = (
        (safe_in / 1_000_000.0) * max(0.0, input_price_per_m_usd)
        + (safe_out / 1_000_000.0) * max(0.0, output_price_per_m_usd)
    )
    cost_inr = cost_usd * max(0.0, usd_to_inr_rate)
    return round(cost_usd, 8), round(cost_inr, 6)


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def parse_month_bounds(month: str | None, ref_now: datetime) -> tuple[str, datetime, datetime]:
    """Return (YYYY-MM, month_start_utc, next_month_start_utc)."""
    if not month:
        year, mon = ref_now.year, ref_now.month
    else:
        try:
            parts = month.strip().split("-")
            if len(parts) != 2:
                raise ValueError("Invalid format")
            year, mon = int(parts[0]), int(parts[1])
            if not (2000 <= year <= 2100 and 1 <= mon <= 12):
                raise ValueError("Out of range")
        except ValueError as exc:
            raise AppError(
                "Invalid month format. Expected YYYY-MM.",
                status_code=status.HTTP_400_BAD_REQUEST,
                error_code="invalid_month",
            ) from exc

    start = datetime(year, mon, 1, tzinfo=timezone.utc)
    if mon == 12:
        end = datetime(year + 1, 1, 1, tzinfo=timezone.utc)
    else:
        end = datetime(year, mon + 1, 1, tzinfo=timezone.utc)
    return f"{year:04d}-{mon:02d}", start, end


def get_usage_summary(
    db: Session,
    user_id: str,
    user_settings: UserSettings,
    now: datetime | None = None,
    month: str | None = None,
) -> UsageSummaryResponse:
    """Aggregate real UsageLog rows into daily, monthly, all-time, and model-wise stats."""
    settings = get_settings()
    ref_now = _ensure_utc(now or datetime.now(timezone.utc))
    month_label, month_start, month_end = parse_month_bounds(month, ref_now)
    day_start = ref_now.replace(hour=0, minute=0, second=0, microsecond=0)

    all_logs = db.query(UsageLog).filter(UsageLog.user_id == user_id).all()

    daily_in = 0
    daily_out = 0
    daily_cost_inr = 0.0
    monthly_in = 0
    monthly_out = 0
    monthly_cost_usd = 0.0
    monthly_cost_inr = 0.0
    all_time_requests = 0
    all_time_tokens = 0
    all_time_cost_usd = 0.0
    all_time_cost_inr = 0.0

    models = db.query(AIModel).all()
    breakdown_map: dict[str, ModelUsageBreakdown] = {
        m.tier: ModelUsageBreakdown(
            tier=m.tier,
            model_name=m.model_id,
            requests=0,
            input_tokens=0,
            output_tokens=0,
            cost_usd=0.0,
            cost_inr=0.0,
        )
        for m in models
    }
    for tier in ("haiku", "sonnet", "opus"):
        if tier not in breakdown_map:
            breakdown_map[tier] = ModelUsageBreakdown(
                tier=tier,
                model_name=None,
                requests=0,
                input_tokens=0,
                output_tokens=0,
                cost_usd=0.0,
                cost_inr=0.0,
            )

    for log in all_logs:
        ts = _ensure_utc(log.created_at)
        all_time_requests += 1
        all_time_tokens += log.input_tokens + log.output_tokens
        all_time_cost_usd += log.estimated_cost_usd
        all_time_cost_inr += log.estimated_cost_inr

        if ts >= day_start:
            daily_in += log.input_tokens
            daily_out += log.output_tokens
            daily_cost_inr += log.estimated_cost_inr

        if not (month_start <= ts < month_end):
            continue

        monthly_in += log.input_tokens
        monthly_out += log.output_tokens
        monthly_cost_usd += log.estimated_cost_usd
        monthly_cost_inr += log.estimated_cost_inr

        entry = breakdown_map.get(log.model_tier)
        if entry is None:
            entry = ModelUsageBreakdown(
                tier=log.model_tier,
                model_name=log.model_name,
                requests=0,
                input_tokens=0,
                output_tokens=0,
                cost_usd=0.0,
                cost_inr=0.0,
            )
            breakdown_map[log.model_tier] = entry
        entry.requests += 1
        entry.input_tokens += log.input_tokens
        entry.output_tokens += log.output_tokens
        entry.cost_usd = round(entry.cost_usd + log.estimated_cost_usd, 8)
        entry.cost_inr = round(entry.cost_inr + log.estimated_cost_inr, 6)
        if not entry.model_name and log.model_name:
            entry.model_name = log.model_name

    budget = float(user_settings.monthly_budget_inr)
    ratio = (monthly_cost_inr / budget) if budget > 0 else 0.0
    budget_percent = round(ratio * 100.0, 2) if budget > 0 else 0.0

    if budget > 0 and ratio >= settings.budget_hard_limit_threshold:
        alert_level = "limit_100"
    elif budget > 0 and ratio >= settings.budget_warn_threshold_2:
        alert_level = "warn_90"
    elif budget > 0 and ratio >= settings.budget_warn_threshold_1:
        alert_level = "warn_70"
    else:
        alert_level = "ok"

    calls_blocked = (
        alert_level == "limit_100" and bool(user_settings.block_on_budget_reached)
    )

    ordered_breakdown = [
        breakdown_map[t] for t in ("haiku", "sonnet", "opus") if t in breakdown_map
    ]
    for tier, item in breakdown_map.items():
        if tier not in ("haiku", "sonnet", "opus"):
            ordered_breakdown.append(item)

    return UsageSummaryResponse(
        month_label=month_label,
        daily_input_tokens=daily_in,
        daily_output_tokens=daily_out,
        daily_tokens=daily_in + daily_out,
        daily_cost_inr=round(daily_cost_inr, 6),
        monthly_input_tokens=monthly_in,
        monthly_output_tokens=monthly_out,
        monthly_tokens=monthly_in + monthly_out,
        monthly_cost_usd=round(monthly_cost_usd, 8),
        monthly_cost_inr=round(monthly_cost_inr, 6),
        all_time_requests=all_time_requests,
        all_time_tokens=all_time_tokens,
        all_time_cost_usd=round(all_time_cost_usd, 8),
        all_time_cost_inr=round(all_time_cost_inr, 6),
        monthly_budget_inr=budget,
        usd_to_inr_rate=settings.usd_to_inr_rate,
        budget_percent=budget_percent,
        alert_level=alert_level,  # type: ignore[arg-type]
        calls_blocked=calls_blocked,
        block_on_budget_reached=user_settings.block_on_budget_reached,
        model_breakdown=ordered_breakdown,
    )


def get_daily_usage_series(
    db: Session,
    user_id: str,
    month: str | None = None,
    now: datetime | None = None,
) -> list[DailyUsagePoint]:
    """Return day-by-day token and cost series for the selected calendar month."""
    ref_now = _ensure_utc(now or datetime.now(timezone.utc))
    month_label, month_start, month_end = parse_month_bounds(month, ref_now)
    year, mon = int(month_label[:4]), int(month_label[5:7])
    days_in_month = calendar.monthrange(year, mon)[1]

    buckets: dict[str, DailyUsagePoint] = {
        f"{year:04d}-{mon:02d}-{day:02d}": DailyUsagePoint(
            date=f"{year:04d}-{mon:02d}-{day:02d}",
            requests=0,
            input_tokens=0,
            output_tokens=0,
            cost_usd=0.0,
            cost_inr=0.0,
        )
        for day in range(1, days_in_month + 1)
    }

    logs = (
        db.query(UsageLog)
        .filter(
            UsageLog.user_id == user_id,
            UsageLog.created_at >= month_start,
            UsageLog.created_at < month_end,
        )
        .all()
    )
    for log in logs:
        key = _ensure_utc(log.created_at).strftime("%Y-%m-%d")
        bucket = buckets.get(key)
        if bucket is None:
            continue
        bucket.requests += 1
        bucket.input_tokens += log.input_tokens
        bucket.output_tokens += log.output_tokens
        bucket.cost_usd = round(bucket.cost_usd + log.estimated_cost_usd, 8)
        bucket.cost_inr = round(bucket.cost_inr + log.estimated_cost_inr, 6)

    return [buckets[k] for k in sorted(buckets.keys())]


def _safe_csv_cell(value: object) -> str:
    """Neutralize spreadsheet formula injection in exported CSV strings."""
    text = "" if value is None else str(value)
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{text}"
    return text


def export_usage_logs_csv(
    db: Session,
    user_id: str,
    month: str | None = None,
    now: datetime | None = None,
) -> tuple[str, str]:
    """Build CSV content and filename for the user's usage logs."""
    ref_now = _ensure_utc(now or datetime.now(timezone.utc))
    query = db.query(UsageLog).filter(UsageLog.user_id == user_id)
    if month:
        month_label, month_start, month_end = parse_month_bounds(month, ref_now)
        query = query.filter(UsageLog.created_at >= month_start, UsageLog.created_at < month_end)
        filename = f"dinesh-ai-usage-{month_label}.csv"
    else:
        filename = "dinesh-ai-usage-all.csv"

    rows = query.order_by(UsageLog.created_at.desc()).all()
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "timestamp_utc",
            "model_tier",
            "model_name",
            "input_tokens",
            "output_tokens",
            "input_price_per_m_usd",
            "output_price_per_m_usd",
            "usd_to_inr_rate",
            "estimated_cost_usd",
            "estimated_cost_inr",
            "status",
            "error_code",
        ]
    )
    for row in rows:
        writer.writerow(
            [
                _ensure_utc(row.created_at).isoformat(),
                _safe_csv_cell(row.model_tier),
                _safe_csv_cell(row.model_name),
                row.input_tokens,
                row.output_tokens,
                row.input_price_per_m_usd,
                row.output_price_per_m_usd,
                row.usd_to_inr_rate,
                row.estimated_cost_usd,
                row.estimated_cost_inr,
                _safe_csv_cell(row.status),
                _safe_csv_cell(row.error_code or ""),
            ]
        )
    return filename, output.getvalue()
