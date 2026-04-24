"""Quick offline test of the HOS planner without hitting network services."""
import os
import sys
from datetime import datetime, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
import django
django.setup()

from trips.services.hos_planner import plan_trip


def main():
    current = {"lat": 40.7128, "lon": -74.0060, "display_name": "New York, NY"}
    pickup = {"lat": 39.9526, "lon": -75.1652, "display_name": "Philadelphia, PA"}
    dropoff = {"lat": 41.8781, "lon": -87.6298, "display_name": "Chicago, IL"}

    # Fake routing data: NY -> Philly ~95mi, Philly -> Chicago ~760mi
    leg1 = {
        "distance_mi": 95.0,
        "duration_h": 95.0 / 55,
        "geometry": [[40.7128, -74.0060], [39.9526, -75.1652]],
    }
    leg2 = {
        "distance_mi": 760.0,
        "duration_h": 760.0 / 55,
        "geometry": [[39.9526, -75.1652], [41.8781, -87.6298]],
    }

    result = plan_trip(
        current=current,
        pickup=pickup,
        dropoff=dropoff,
        cycle_used_h=10.0,
        start_time=datetime(2026, 4, 24, 6, 0, tzinfo=timezone.utc),
        leg1_route=leg1,
        leg2_route=leg2,
    )

    print(f"Events: {len(result['events'])}")
    print(f"Stops: {len(result['stops'])}")
    print(f"Daily logs: {len(result['daily_logs'])}")
    print(f"Summary: {result['summary']}")
    print()
    print("=== Events ===")
    for ev in result["events"]:
        print(f"  {ev['start'][:16]} -> {ev['end'][:16]} | {ev['status']:14s} | {ev['duration_h']:5.2f}h | {ev['label']}")
    print()
    print("=== Daily logs ===")
    for day in result["daily_logs"]:
        print(f"  {day['date']}: drive={day['totals']['driving']:.2f}, onduty={day['totals']['on_duty']:.2f}, off={day['totals']['off_duty']:.2f}, sleeper={day['totals']['sleeper_berth']:.2f}, miles={day['miles_today']:.1f}")


if __name__ == "__main__":
    main()
