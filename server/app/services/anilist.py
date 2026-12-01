from __future__ import annotations

import html
import re
from typing import Any

import httpx

from app.config import settings
from app.models import PublicationStatus

TAG_RE = re.compile(r"<[^>]+>")
SPACE_RE = re.compile(r"[ \t]+")
NEWLINE_RE = re.compile(r"\n{3,}")

SEARCH_QUERY = """
query Search($search: String, $page: Int) {
  Page(page: $page, perPage: 15) {
    pageInfo { currentPage hasNextPage }
    media(search: $search, type: MANGA, countryOfOrigin: "KR", isAdult: false, sort: POPULARITY_DESC) {
      ...MediaFields
    }
  }
}
"""

BY_ID_QUERY = """
query ById($id: Int) {
  Media(id: $id, type: MANGA) { ...MediaFields }
}
"""

FIELDS = """
fragment MediaFields on Media {
  id
  title { romaji english native }
  coverImage { extraLarge large }
  bannerImage
  description
  genres
  status
  chapters
  averageScore
  siteUrl
  countryOfOrigin
  format
  startDate { year }
}
"""

STATUS_MAP: dict[str, PublicationStatus] = {
    "FINISHED": PublicationStatus.completed,
    "RELEASING": PublicationStatus.ongoing,
    "NOT_YET_RELEASED": PublicationStatus.not_yet_published,
    "CANCELLED": PublicationStatus.cancelled,
    "HIATUS": PublicationStatus.hiatus,
}


class AniListError(RuntimeError):
    """The provider could not answer; the API turns this into a readable message."""


def clean_description(text: str | None) -> str | None:
    if not text:
        return None
    text = re.sub(r"(?i)<br\s*/?>|</p>", "\n", text)
    text = TAG_RE.sub("", text)
    text = html.unescape(text)
    text = SPACE_RE.sub(" ", text)
    return NEWLINE_RE.sub("\n\n", text).strip() or None


async def _post(query: str, variables: dict[str, Any]) -> dict[str, Any]:
    payload = {"query": FIELDS + query, "variables": variables}
    async with httpx.AsyncClient(timeout=12) as client:
        response = await client.post(
            settings.anilist_url,
            json=payload,
            headers={"User-Agent": "ManhwaShelf/0.1 (personal reading tracker)"},
        )
    if response.status_code == 429:
        raise AniListError("AniList is rate limiting us right now. Try again in a minute.")
    if response.status_code >= 400:
        raise AniListError(f"AniList returned HTTP {response.status_code}.")
    body = response.json()
    if body.get("errors"):
        raise AniListError(body["errors"][0].get("message", "AniList rejected the request."))
    return body["data"]


def normalize(media: dict[str, Any]) -> dict[str, Any]:
    titles = media.get("title") or {}
    title = titles.get("english") or titles.get("romaji") or titles.get("native") or "Untitled"
    cover = media.get("coverImage") or {}
    return {
        "provider": "anilist",
        "external_id": str(media["id"]),
        "title": title,
        "title_romaji": titles.get("romaji"),
        "title_native": titles.get("native"),
        "cover_url": cover.get("extraLarge") or cover.get("large"),
        "description": clean_description(media.get("description")),
        "genres": media.get("genres") or [],
        "publication_status": STATUS_MAP.get(media.get("status") or "", PublicationStatus.unknown),
        "total_chapters": media.get("chapters") or None,
        "average_score": media.get("averageScore") or None,
        "country_of_origin": media.get("countryOfOrigin"),
    }


async def search_manhwa(query: str, page: int = 1) -> dict[str, Any]:
    data = await _post(SEARCH_QUERY, {"search": query, "page": max(1, page)})
    page_data = data["Page"]
    return {
        "items": [normalize(m) for m in page_data["media"]],
        "has_next": bool(page_data["pageInfo"].get("hasNextPage")),
        "page": page_data["pageInfo"].get("currentPage", page),
    }


async def get_by_id(external_id: str) -> dict[str, Any]:
    try:
        media_id = int(external_id)
    except ValueError as exc:
        raise AniListError("AniList ids are numbers.") from exc
    data = await _post(BY_ID_QUERY, {"id": media_id})
    media = data.get("Media")
    if not media:
        raise AniListError("AniList has no title with that id.")
    normalized = normalize(media)
    if normalized["country_of_origin"] != "KR":
        raise AniListError("That title is not a Korean manhwa, so it is outside this tracker's scope.")
    return normalized
