"""
HOS (Hours of Service) trip planner.

Simulates a property-carrying CMV driver operating under the 70-hour/8-day schedule,
respecting:
  - 11-hour driving limit per duty cycle
  - 14-hour driving window
  - 30-minute break after 8 cumulative driving hours
  - 10 consecutive hours off-duty to reset 11/14 clocks
  - 70-hour/8-day rolling limit (restarted by 34 consecutive hours off)
  - 1 hour pickup + 1 hour dropoff (on-duty, not driving)
  - Fueling stop every ~1,000 miles (on-duty, not driving, 15 min)

Output is a list of duty events with timestamps and a per-day split for daily log sheets.
"""
from __future__ import annotations

from dataclasses import dataclass, field, asdict
from datetime import datetime, timedelta, timezone
from typing import Literal


DutyStatus = Literal["off_duty", "sleeper_berth", "driving", "on_duty"]

# Limits
DRIVE_LIMIT_H = 11.0
WINDOW_LIMIT_H = 14.0
BREAK_AFTER_DRIVING_H = 8.0
BREAK_MIN = 30  # minutes
RESET_OFF_DUTY_H = 10.0
CYCLE_LIMIT_H = 70.0
FUEL_EVERY_MI = 1000.0
FUEL_STOP_MIN = 15
PICKUP_MIN = 60
DROPOFF_MIN = 60
AVG_SPEED_MPH = 55.0  # used as a sanity cap; real numbers come from OSRM


@dataclass
class Event:
    status: DutyStatus
    start: datetime
    end: datetime
    label: str
    location: list[float] | None = None  # [lat, lon]
    location_name: str | None = None
    miles: float = 0.0  # miles covered during this event (driving only)

    @property
    def duration_h(self) -> float:
        return (self.end - self.start).total_seconds() / 3600

    def to_dict(self) -> dict:
        return {
            "status": self.status,
            "start": self.start.isoformat(),
            "end": self.end.isoformat(),
            "label": self.label,
            "location": self.location,
            "location_name": self.location_name,
            "miles": round(self.miles, 1),
            "duration_h": round(self.duration_h, 3),
        }


@dataclass
class Stop:
    kind: Literal["origin", "pickup", "dropoff", "fuel", "rest_30", "sleeper_10", "break"]
    time: datetime
    location: list[float]
    location_name: str
    note: str
    miles_from_start: float = 0.0

    def to_dict(self) -> dict:
        return {
            "kind": self.kind,
            "time": self.time.isoformat(),
            "location": self.location,
            "location_name": self.location_name,
            "note": self.note,
            "miles_from_start": round(self.miles_from_start, 1),
        }


@dataclass
class PlannerState:
    now: datetime
    cycle_used_h: float  # 70-hr rolling total already consumed (from input)
    drive_in_window_h: float = 0.0
    window_start: datetime | None = None
    drive_since_break_h: float = 0.0
    miles_since_fuel: float = 0.0
    miles_total: float = 0.0

    def has_window(self) -> bool:
        return self.window_start is not None

    def start_window_if_needed(self) -> None:
        if self.window_start is None:
            self.window_start = self.now

    def window_elapsed_h(self) -> float:
        if self.window_start is None:
            return 0.0
        return (self.now - self.window_start).total_seconds() / 3600

    def window_remaining_h(self) -> float:
        return max(0.0, WINDOW_LIMIT_H - self.window_elapsed_h())

    def drive_remaining_h(self) -> float:
        return max(0.0, DRIVE_LIMIT_H - self.drive_in_window_h)

    def cycle_remaining_h(self) -> float:
        return max(0.0, CYCLE_LIMIT_H - self.cycle_used_h)

    def drive_until_break_h(self) -> float:
        return max(0.0, BREAK_AFTER_DRIVING_H - self.drive_since_break_h)


class HosPlanner:
    def __init__(
        self,
        start_time: datetime,
        cycle_used_h: float,
        current_coords: list[float],
        current_name: str,
        pickup_coords: list[float],
        pickup_name: str,
        dropoff_coords: list[float],
        dropoff_name: str,
        leg1_distance_mi: float,
        leg1_duration_h: float,
        leg2_distance_mi: float,
        leg2_duration_h: float,
        leg1_geometry: list[list[float]],
        leg2_geometry: list[list[float]],
    ):
        self.state = PlannerState(now=start_time, cycle_used_h=cycle_used_h)
        self.current_coords = current_coords
        self.current_name = current_name
        self.pickup_coords = pickup_coords
        self.pickup_name = pickup_name
        self.dropoff_coords = dropoff_coords
        self.dropoff_name = dropoff_name
        self.leg1 = {
            "distance_mi": leg1_distance_mi,
            "duration_h": leg1_duration_h,
            "geometry": leg1_geometry,
            "origin": current_coords,
            "origin_name": current_name,
            "dest": pickup_coords,
            "dest_name": pickup_name,
        }
        self.leg2 = {
            "distance_mi": leg2_distance_mi,
            "duration_h": leg2_duration_h,
            "geometry": leg2_geometry,
            "origin": pickup_coords,
            "origin_name": pickup_name,
            "dest": dropoff_coords,
            "dest_name": dropoff_name,
        }
        self.events: list[Event] = []
        self.stops: list[Stop] = []
        self.total_miles_driven: float = 0.0

    # --- helpers ---

    def _add_event(self, status: DutyStatus, dur_h: float, label: str,
                   location: list[float] | None = None,
                   location_name: str | None = None,
                   miles: float = 0.0) -> None:
        if dur_h <= 0:
            return
        start = self.state.now
        end = start + timedelta(hours=dur_h)
        self.events.append(Event(status, start, end, label, location, location_name, miles))
        self.state.now = end

        if status == "driving":
            self.state.drive_in_window_h += dur_h
            self.state.drive_since_break_h += dur_h
            self.state.cycle_used_h += dur_h
            self.state.miles_since_fuel += miles
            self.state.miles_total += miles
            self.total_miles_driven += miles
            self.state.start_window_if_needed()
        elif status == "on_duty":
            self.state.cycle_used_h += dur_h
            self.state.start_window_if_needed()
        # off_duty / sleeper_berth count toward window elapsed time only if window open

    def _take_10_off(self, location: list[float], location_name: str) -> None:
        """10 consecutive hours off-duty (sleeper berth) — resets 11/14 clocks."""
        self._add_event(
            "sleeper_berth", RESET_OFF_DUTY_H,
            "10-hour sleeper berth rest",
            location=location, location_name=location_name,
        )
        self.stops.append(Stop(
            kind="sleeper_10",
            time=self.events[-1].start,
            location=location,
            location_name=location_name,
            note="10-hour off-duty rest (resets 11/14-hour clocks)",
            miles_from_start=self.state.miles_total,
        ))
        self.state.drive_in_window_h = 0.0
        self.state.drive_since_break_h = 0.0
        self.state.window_start = None

    def _take_30_break(self, location: list[float], location_name: str) -> None:
        self._add_event(
            "off_duty", BREAK_MIN / 60.0,
            "30-minute rest break",
            location=location, location_name=location_name,
        )
        self.stops.append(Stop(
            kind="rest_30",
            time=self.events[-1].start,
            location=location,
            location_name=location_name,
            note="30-minute break (required after 8 hrs driving)",
            miles_from_start=self.state.miles_total,
        ))
        self.state.drive_since_break_h = 0.0

    def _fuel_stop(self, location: list[float], location_name: str) -> None:
        self._add_event(
            "on_duty", FUEL_STOP_MIN / 60.0,
            "Fueling",
            location=location, location_name=location_name,
        )
        self.stops.append(Stop(
            kind="fuel",
            time=self.events[-1].start,
            location=location,
            location_name=location_name,
            note="Fueling (every ~1,000 mi)",
            miles_from_start=self.state.miles_total,
        ))
        self.state.miles_since_fuel = 0.0

    def _interp(self, leg: dict, covered_mi_in_leg: float) -> list[float]:
        from .routing import interpolate_along_route

        frac = 0.0 if leg["distance_mi"] <= 0 else min(1.0, covered_mi_in_leg / leg["distance_mi"])
        return interpolate_along_route(leg["geometry"], frac)

    def _drive_leg(self, leg: dict, leg_label: str) -> None:
        """Drive a full leg, inserting breaks / fuel / resets as needed."""
        total_mi = leg["distance_mi"]
        total_h = leg["duration_h"]
        if total_mi <= 0 or total_h <= 0:
            return

        mph = total_mi / total_h if total_h > 0 else AVG_SPEED_MPH
        remaining_mi = total_mi
        covered_mi = 0.0

        while remaining_mi > 0.0001:
            # Before driving a chunk, check if we can drive at all
            if self.state.cycle_remaining_h() <= 0.01:
                # Need 34-hour restart — unusual for a single-trip planner.
                # Insert 34h off-duty and reset cycle.
                loc = self._interp(leg, covered_mi)
                self._add_event(
                    "off_duty", 34.0,
                    "34-hour restart (70-hr cycle exhausted)",
                    location=loc, location_name=f"En route ({leg_label})",
                )
                self.state.cycle_used_h = 0.0
                self.state.drive_in_window_h = 0.0
                self.state.drive_since_break_h = 0.0
                self.state.window_start = None
                continue

            if self.state.drive_remaining_h() <= 0.001 or self.state.window_remaining_h() <= 0.001:
                loc = self._interp(leg, covered_mi)
                self._take_10_off(loc, f"En route ({leg_label})")
                continue

            if self.state.drive_until_break_h() <= 0.001:
                loc = self._interp(leg, covered_mi)
                self._take_30_break(loc, f"En route ({leg_label})")
                continue

            # Distance until next fuel stop
            mi_until_fuel = FUEL_EVERY_MI - self.state.miles_since_fuel
            if mi_until_fuel <= 0.01:
                loc = self._interp(leg, covered_mi)
                self._fuel_stop(loc, f"En route ({leg_label})")
                continue

            # How long can we drive now?
            max_drive_h = min(
                self.state.drive_remaining_h(),
                self.state.window_remaining_h(),
                self.state.drive_until_break_h(),
                self.state.cycle_remaining_h(),
            )
            max_mi = min(remaining_mi, mi_until_fuel, max_drive_h * mph)
            if max_mi <= 0.001:
                # Force a reset to make progress
                loc = self._interp(leg, covered_mi)
                self._take_10_off(loc, f"En route ({leg_label})")
                continue

            chunk_h = max_mi / mph
            self._add_event(
                "driving", chunk_h,
                f"Driving — {leg_label}",
                location=None, location_name=None,
                miles=max_mi,
            )
            covered_mi += max_mi
            remaining_mi -= max_mi

    # --- main entry ---

    def plan(self) -> dict:
        # Origin marker
        self.stops.append(Stop(
            kind="origin",
            time=self.state.now,
            location=self.current_coords,
            location_name=self.current_name,
            note="Trip start",
            miles_from_start=0.0,
        ))

        # If current == pickup (same coords within small epsilon), skip leg 1
        same_origin_as_pickup = (
            abs(self.current_coords[0] - self.pickup_coords[0]) < 1e-4
            and abs(self.current_coords[1] - self.pickup_coords[1]) < 1e-4
        )

        if not same_origin_as_pickup and self.leg1["distance_mi"] > 0.1:
            self._drive_leg(self.leg1, "to pickup")

        # Pickup: 1 hour on-duty
        # Before pickup, make sure we have window/cycle time. If window is exhausted, rest.
        if self.state.window_remaining_h() < (PICKUP_MIN / 60.0) and self.state.has_window():
            self._take_10_off(self.pickup_coords, self.pickup_name)
        self._add_event(
            "on_duty", PICKUP_MIN / 60.0,
            "Pickup (loading)",
            location=self.pickup_coords, location_name=self.pickup_name,
        )
        self.stops.append(Stop(
            kind="pickup",
            time=self.events[-1].start,
            location=self.pickup_coords,
            location_name=self.pickup_name,
            note="Pickup — 1 hour loading (on-duty, not driving)",
            miles_from_start=self.state.miles_total,
        ))

        # Drive leg 2
        self._drive_leg(self.leg2, "to dropoff")

        # Dropoff: 1 hour on-duty
        if self.state.window_remaining_h() < (DROPOFF_MIN / 60.0) and self.state.has_window():
            self._take_10_off(self.dropoff_coords, self.dropoff_name)
        self._add_event(
            "on_duty", DROPOFF_MIN / 60.0,
            "Dropoff (unloading)",
            location=self.dropoff_coords, location_name=self.dropoff_name,
        )
        self.stops.append(Stop(
            kind="dropoff",
            time=self.events[-1].start,
            location=self.dropoff_coords,
            location_name=self.dropoff_name,
            note="Dropoff — 1 hour unloading (on-duty, not driving)",
            miles_from_start=self.state.miles_total,
        ))

        return {
            "events": [e.to_dict() for e in self.events],
            "stops": [s.to_dict() for s in self.stops],
            "summary": self._summary(),
            "daily_logs": self._split_daily_logs(),
        }

    def _summary(self) -> dict:
        total_drive_h = sum(e.duration_h for e in self.events if e.status == "driving")
        total_on_duty_h = sum(e.duration_h for e in self.events if e.status == "on_duty")
        total_off_h = sum(e.duration_h for e in self.events if e.status == "off_duty")
        total_sleeper_h = sum(e.duration_h for e in self.events if e.status == "sleeper_berth")
        first = self.events[0].start if self.events else self.state.now
        last = self.events[-1].end if self.events else self.state.now
        total_trip_h = (last - first).total_seconds() / 3600
        return {
            "total_trip_hours": round(total_trip_h, 2),
            "total_drive_hours": round(total_drive_h, 2),
            "total_on_duty_hours": round(total_on_duty_h + total_drive_h, 2),
            "total_off_duty_hours": round(total_off_h, 2),
            "total_sleeper_hours": round(total_sleeper_h, 2),
            "total_miles": round(self.total_miles_driven, 1),
            "start_time": first.isoformat(),
            "end_time": last.isoformat(),
            "cycle_used_before_h": round(self.state.cycle_used_h - (total_drive_h + total_on_duty_h), 2),
            "cycle_used_after_h": round(self.state.cycle_used_h, 2),
        }

    def _split_daily_logs(self) -> list[dict]:
        """
        Split events by calendar day (driver's home terminal = UTC of input start_time's tz).
        For each day produce:
          - date
          - segments: list of {status, start_h, end_h} where *_h are hours from midnight
          - totals: {off_duty, sleeper, driving, on_duty}
          - miles_driving_today
        """
        if not self.events:
            return []

        first_date = self.events[0].start.date()
        last_date = self.events[-1].end.date()

        days = []
        cur = first_date
        one_day = timedelta(days=1)
        while cur <= last_date:
            day_start = datetime.combine(cur, datetime.min.time(), tzinfo=self.events[0].start.tzinfo)
            day_end = day_start + one_day
            segments = []
            totals = {"off_duty": 0.0, "sleeper_berth": 0.0, "driving": 0.0, "on_duty": 0.0}
            miles_today = 0.0
            remarks = []

            for ev in self.events:
                s = max(ev.start, day_start)
                e = min(ev.end, day_end)
                if s >= e:
                    continue
                start_h = (s - day_start).total_seconds() / 3600
                end_h = (e - day_start).total_seconds() / 3600
                dur_h = end_h - start_h
                segments.append({
                    "status": ev.status,
                    "start_h": round(start_h, 4),
                    "end_h": round(end_h, 4),
                    "label": ev.label,
                    "location_name": ev.location_name,
                })
                totals[ev.status] += dur_h
                if ev.status == "driving":
                    # prorate miles
                    frac = dur_h / ev.duration_h if ev.duration_h > 0 else 0
                    miles_today += ev.miles * frac
                # Remark: when a non-driving status event has a location_name and is anchored at its start within this day
                if ev.status != "driving" and ev.location_name and ev.start >= day_start and ev.start < day_end:
                    remarks.append({
                        "time_h": round((ev.start - day_start).total_seconds() / 3600, 4),
                        "text": f"{ev.label} — {ev.location_name}",
                    })

            # Fill gaps with off_duty so the 24-hour grid is continuous
            filled = []
            cursor = 0.0
            for seg in segments:
                if seg["start_h"] > cursor + 1e-6:
                    filled.append({
                        "status": "off_duty",
                        "start_h": cursor,
                        "end_h": seg["start_h"],
                        "label": "Off duty",
                        "location_name": None,
                    })
                    totals["off_duty"] += seg["start_h"] - cursor
                filled.append(seg)
                cursor = seg["end_h"]
            if cursor < 24.0 - 1e-6:
                filled.append({
                    "status": "off_duty",
                    "start_h": cursor,
                    "end_h": 24.0,
                    "label": "Off duty",
                    "location_name": None,
                })
                totals["off_duty"] += 24.0 - cursor

            days.append({
                "date": cur.isoformat(),
                "segments": filled,
                "totals": {k: round(v, 2) for k, v in totals.items()},
                "miles_today": round(miles_today, 1),
                "remarks": remarks,
            })
            cur += one_day

        return days


def plan_trip(
    *,
    current: dict,
    pickup: dict,
    dropoff: dict,
    cycle_used_h: float,
    start_time: datetime | None = None,
    leg1_route: dict,
    leg2_route: dict,
) -> dict:
    """High-level entry. `current`/`pickup`/`dropoff` are geocode dicts."""
    start_time = start_time or datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
    planner = HosPlanner(
        start_time=start_time,
        cycle_used_h=cycle_used_h,
        current_coords=[current["lat"], current["lon"]],
        current_name=current["display_name"],
        pickup_coords=[pickup["lat"], pickup["lon"]],
        pickup_name=pickup["display_name"],
        dropoff_coords=[dropoff["lat"], dropoff["lon"]],
        dropoff_name=dropoff["display_name"],
        leg1_distance_mi=leg1_route["distance_mi"],
        leg1_duration_h=leg1_route["duration_h"],
        leg2_distance_mi=leg2_route["distance_mi"],
        leg2_duration_h=leg2_route["duration_h"],
        leg1_geometry=leg1_route["geometry"],
        leg2_geometry=leg2_route["geometry"],
    )
    return planner.plan()
