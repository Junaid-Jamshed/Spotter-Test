import requests
from django.conf import settings


class GeocodingError(Exception):
    pass


def geocode(query: str) -> dict:
    """Geocode an address via Nominatim (OpenStreetMap). Free, no API key."""
    if not query or not query.strip():
        raise GeocodingError("Empty query")

    url = "https://nominatim.openstreetmap.org/search"
    params = {
        "q": query,
        "format": "json",
        "limit": 1,
        "addressdetails": 1,
        "countrycodes": "us,ca,mx",
    }
    headers = {"User-Agent": settings.NOMINATIM_USER_AGENT}

    try:
        resp = requests.get(url, params=params, headers=headers, timeout=15)
        resp.raise_for_status()
        results = resp.json()
    except requests.RequestException as exc:
        raise GeocodingError(f"Geocoding request failed: {exc}") from exc

    if not results:
        raise GeocodingError(f"No results for '{query}'")

    first = results[0]
    return {
        "query": query,
        "display_name": first["display_name"],
        "lat": float(first["lat"]),
        "lon": float(first["lon"]),
    }
