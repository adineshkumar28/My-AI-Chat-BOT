"""Configurable web search provider interface for live Job Search listings.

Honesty rule: Never fabricate vacancies when no provider/API key is configured.
Phase 10 expands external provider integrations with live HTTP adapters.
"""

from __future__ import annotations

from dataclasses import dataclass

from app.core.config import get_settings
from app.core.errors import ProviderNotConfiguredError


@dataclass(frozen=True)
class JobListingResult:
    title: str
    company: str
    location: str
    url: str
    snippet: str
    source: str


def is_web_search_configured() -> bool:
    settings = get_settings()
    return (
        settings.web_search_provider.strip().lower() != "none"
        and bool(settings.web_search_provider.strip())
        and bool(settings.web_search_api_key.strip())
    )


def search_job_listings(query: str, location: str | None = None) -> list[JobListingResult]:
    """Query configured external web search provider for real job listings."""
    _ = (query, location)
    if not is_web_search_configured():
        raise ProviderNotConfiguredError(
            "Live job web search is not configured. Set WEB_SEARCH_PROVIDER and "
            "WEB_SEARCH_API_KEY in backend/.env to fetch real job listings. "
            "Dinesh AI never fabricates vacancies."
        )
    # Provider-specific HTTP adapter connects in Phase 10
    settings = get_settings()
    raise ProviderNotConfiguredError(
        f"Web search adapter for provider '{settings.web_search_provider}' "
        "will be activated in Phase 10."
    )
