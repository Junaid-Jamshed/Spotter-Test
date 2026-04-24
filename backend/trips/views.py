from datetime import datetime, timezone

from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from .services.geocoding import geocode, GeocodingError
from .services.routing import route, RoutingError
from .services.hos_planner import plan_trip


class GeocodeView(APIView):
    def post(self, request):
        query = (request.data.get("query") or "").strip()
        if not query:
            return Response({"error": "query is required"}, status=status.HTTP_400_BAD_REQUEST)
        try:
            return Response(geocode(query))
        except GeocodingError as exc:
            return Response({"error": str(exc)}, status=status.HTTP_404_NOT_FOUND)


class PlanTripView(APIView):
    def post(self, request):
        data = request.data or {}
        try:
            current_q = str(data["current_location"]).strip()
            pickup_q = str(data["pickup_location"]).strip()
            dropoff_q = str(data["dropoff_location"]).strip()
            cycle_used_h = float(data.get("current_cycle_used_h", 0) or 0)
        except (KeyError, TypeError, ValueError) as exc:
            return Response(
                {"error": f"Invalid input: {exc}"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not (0 <= cycle_used_h <= 70):
            return Response(
                {"error": "current_cycle_used_h must be between 0 and 70"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        start_time_raw = data.get("start_time")
        if start_time_raw:
            try:
                start_time = datetime.fromisoformat(start_time_raw.replace("Z", "+00:00"))
                if start_time.tzinfo is None:
                    start_time = start_time.replace(tzinfo=timezone.utc)
            except ValueError:
                return Response(
                    {"error": "start_time must be ISO 8601"},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        else:
            start_time = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)

        try:
            current = geocode(current_q)
            pickup = geocode(pickup_q)
            dropoff = geocode(dropoff_q)
        except GeocodingError as exc:
            return Response({"error": f"Geocoding failed: {exc}"}, status=status.HTTP_400_BAD_REQUEST)

        try:
            leg1 = route([(current["lat"], current["lon"]), (pickup["lat"], pickup["lon"])])
            leg2 = route([(pickup["lat"], pickup["lon"]), (dropoff["lat"], dropoff["lon"])])
        except RoutingError as exc:
            return Response({"error": f"Routing failed: {exc}"}, status=status.HTTP_502_BAD_GATEWAY)

        plan = plan_trip(
            current=current,
            pickup=pickup,
            dropoff=dropoff,
            cycle_used_h=cycle_used_h,
            start_time=start_time,
            leg1_route=leg1,
            leg2_route=leg2,
        )

        return Response({
            "inputs": {
                "current_location": current,
                "pickup_location": pickup,
                "dropoff_location": dropoff,
                "current_cycle_used_h": cycle_used_h,
                "start_time": start_time.isoformat(),
            },
            "route": {
                "leg_to_pickup": {
                    "distance_mi": round(leg1["distance_mi"], 1),
                    "duration_h": round(leg1["duration_h"], 2),
                    "geometry": leg1["geometry"],
                },
                "leg_to_dropoff": {
                    "distance_mi": round(leg2["distance_mi"], 1),
                    "duration_h": round(leg2["duration_h"], 2),
                    "geometry": leg2["geometry"],
                },
                "total_distance_mi": round(leg1["distance_mi"] + leg2["distance_mi"], 1),
                "total_duration_h": round(leg1["duration_h"] + leg2["duration_h"], 2),
            },
            "plan": plan,
        })
