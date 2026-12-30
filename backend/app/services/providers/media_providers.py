"""Configurable external image and video generation provider adapters.

Claude itself never generates images or video files; this module delegates
to explicitly configured external providers (Image API, Runway, Kling).
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Literal

import httpx
from fastapi import status

from app.core.config import get_settings
from app.core.errors import AppError, ProviderNotConfiguredError
from app.core.security import scrub_secrets

VideoProviderName = Literal["runway", "kling"]


@dataclass(frozen=True)
class MediaGenerationResult:
    provider: str
    kind: Literal["image", "video"]
    status: str
    url: str | None = None
    job_id: str | None = None
    message: str | None = None


def get_media_provider_status() -> dict[str, object]:
    settings = get_settings()
    image_configured = (
        settings.image_gen_provider.strip().lower() != "none"
        and bool(settings.image_gen_provider.strip())
        and bool(settings.image_gen_api_key.strip())
        and bool(settings.image_gen_base_url.strip())
    )
    return {
        "image": {
            "provider": settings.image_gen_provider,
            "configured": image_configured,
        },
        "video": {
            "runway_configured": bool(settings.runway_api_key.strip() and settings.runway_base_url.strip()),
            "kling_configured": bool(settings.kling_api_key.strip() and settings.kling_base_url.strip()),
        },
    }


async def generate_external_image(
    *,
    prompt: str,
    negative_prompt: str | None = None,
    aspect_ratio: str = "16:9",
) -> MediaGenerationResult:
    settings = get_settings()
    provider = settings.image_gen_provider.strip()
    if (
        not provider
        or provider.lower() == "none"
        or not settings.image_gen_api_key.strip()
        or not settings.image_gen_base_url.strip()
    ):
        raise ProviderNotConfiguredError(
            "External image generation is not configured. Set IMAGE_GEN_PROVIDER, "
            "IMAGE_GEN_API_KEY, and IMAGE_GEN_BASE_URL in backend/.env."
        )

    payload: dict[str, Any] = {
        "prompt": prompt,
        "aspect_ratio": aspect_ratio,
    }
    if negative_prompt:
        payload["negative_prompt"] = negative_prompt

    headers = {
        "Authorization": f"Bearer {settings.image_gen_api_key.strip()}",
        "Content-Type": "application/json",
    }

    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(settings.image_gen_base_url.strip(), json=payload, headers=headers)
    except httpx.TimeoutException as exc:
        raise AppError(
            "Image generation provider timed out.",
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            error_code="image_provider_timeout",
        ) from exc
    except httpx.HTTPError as exc:
        raise AppError(
            scrub_secrets(f"Image generation provider connection failed: {exc}"),
            status_code=status.HTTP_502_BAD_GATEWAY,
            error_code="image_provider_error",
        ) from exc

    if resp.status_code >= 400:
        raise AppError(
            scrub_secrets(f"Image provider returned HTTP {resp.status_code}."),
            status_code=status.HTTP_502_BAD_GATEWAY,
            error_code="image_provider_rejected",
        )

    data = resp.json()
    url = data.get("url") or (data.get("data", [{}])[0].get("url") if isinstance(data.get("data"), list) else None)
    return MediaGenerationResult(
        provider=provider,
        kind="image",
        status=str(data.get("status", "completed")),
        url=url,
        job_id=data.get("id") or data.get("job_id"),
        message="Image generation request processed by external provider.",
    )


async def generate_external_video(
    *,
    provider: VideoProviderName,
    prompt: str,
    duration_seconds: int = 5,
) -> MediaGenerationResult:
    settings = get_settings()
    if provider == "runway":
        api_key = settings.runway_api_key.strip()
        base_url = settings.runway_base_url.strip()
    else:
        api_key = settings.kling_api_key.strip()
        base_url = settings.kling_base_url.strip()

    if not api_key or not base_url:
        raise ProviderNotConfiguredError(
            f"{provider.capitalize()} video generation is not configured. "
            f"Set {provider.upper()}_API_KEY and {provider.upper()}_BASE_URL in backend/.env."
        )

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    payload = {
        "prompt": prompt,
        "duration": duration_seconds,
    }

    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(base_url, json=payload, headers=headers)
    except httpx.TimeoutException as exc:
        raise AppError(
            f"{provider.capitalize()} video provider timed out.",
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            error_code="video_provider_timeout",
        ) from exc
    except httpx.HTTPError as exc:
        raise AppError(
            scrub_secrets(f"{provider.capitalize()} video provider connection failed: {exc}"),
            status_code=status.HTTP_502_BAD_GATEWAY,
            error_code="video_provider_error",
        ) from exc

    if resp.status_code >= 400:
        raise AppError(
            scrub_secrets(f"{provider.capitalize()} provider returned HTTP {resp.status_code}."),
            status_code=status.HTTP_502_BAD_GATEWAY,
            error_code="video_provider_rejected",
        )

    data = resp.json()
    return MediaGenerationResult(
        provider=provider,
        kind="video",
        status=str(data.get("status", "queued")),
        url=data.get("url"),
        job_id=data.get("id") or data.get("task_id") or data.get("job_id"),
        message=f"Video generation task submitted to {provider.capitalize()}.",
    )
