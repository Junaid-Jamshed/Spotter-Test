import requests


class RoutingError(Exception):
    pass


OSRM_BASE = "https://router.project-osrm.org"


def route(points: list[tuple[float, float]]) -> dict:
    """
    Get a driving route through a list of (lat, lon) waypoints via OSRM.
    Returns dict with total distance (meters), duration (seconds),
    geometry as list of [lat, lon] pairs, and per-leg info.
    """
    if len(points) < 2:
        raise RoutingError("Need at least two points to route")

    coords = ";".join(f"{lon},{lat}" for lat, lon in points)
    url = f"{OSRM_BASE}/route/v1/driving/{coords}"
    params = {"overview": "full", "geometries": "geojson", "steps": "false"}

    try:
        resp = requests.get(url, params=params, timeout=30)
        resp.raise_for_status()
        data = resp.json()
    except requests.RequestException as exc:
        raise RoutingError(f"OSRM request failed: {exc}") from exc

    if data.get("code") != "Ok" or not data.get("routes"):
        raise RoutingError(f"OSRM returned no route: {data.get('message', data.get('code'))}")

    route = data["routes"][0]
    geometry = [[lat, lon] for lon, lat in route["geometry"]["coordinates"]]

    legs = [
        {"distance_m": leg["distance"], "duration_s": leg["duration"]}
        for leg in route.get("legs", [])
    ]

    return {
        "distance_m": route["distance"],
        "duration_s": route["duration"],
        "distance_mi": route["distance"] / 1609.344,
        "duration_h": route["duration"] / 3600,
        "geometry": geometry,
        "legs": legs,
    }


def interpolate_along_route(geometry: list[list[float]], fraction: float) -> list[float]:
    """Given a polyline and a fraction [0..1] of total distance, return [lat, lon]."""
    if not geometry:
        return [0.0, 0.0]
    if fraction <= 0:
        return geometry[0]
    if fraction >= 1:
        return geometry[-1]

    # Compute cumulative segment distances using haversine on lat/lon
    import math

    def hav(p1, p2):
        lat1, lon1 = map(math.radians, p1)
        lat2, lon2 = map(math.radians, p2)
        dlat = lat2 - lat1
        dlon = lon2 - lon1
        a = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
        return 2 * 6371000 * math.asin(math.sqrt(a))

    seg_dists = [hav(geometry[i], geometry[i + 1]) for i in range(len(geometry) - 1)]
    total = sum(seg_dists)
    target = fraction * total
    acc = 0.0
    for i, d in enumerate(seg_dists):
        if acc + d >= target:
            remaining = target - acc
            ratio = remaining / d if d > 0 else 0
            lat = geometry[i][0] + (geometry[i + 1][0] - geometry[i][0]) * ratio
            lon = geometry[i][1] + (geometry[i + 1][1] - geometry[i][1]) * ratio
            return [lat, lon]
        acc += d
    return geometry[-1]
