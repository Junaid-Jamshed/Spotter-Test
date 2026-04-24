export type DutyStatus = "off_duty" | "sleeper_berth" | "driving" | "on_duty";

export interface GeocodeResult {
  query: string;
  display_name: string;
  lat: number;
  lon: number;
}

export interface RouteLeg {
  distance_mi: number;
  duration_h: number;
  geometry: [number, number][];
}

export interface RouteResult {
  leg_to_pickup: RouteLeg;
  leg_to_dropoff: RouteLeg;
  total_distance_mi: number;
  total_duration_h: number;
}

export interface PlanEvent {
  status: DutyStatus;
  start: string;
  end: string;
  label: string;
  location: [number, number] | null;
  location_name: string | null;
  miles: number;
  duration_h: number;
}

export interface PlanStop {
  kind:
    | "origin"
    | "pickup"
    | "dropoff"
    | "fuel"
    | "rest_30"
    | "sleeper_10"
    | "break";
  time: string;
  location: [number, number];
  location_name: string;
  note: string;
  miles_from_start: number;
}

export interface PlanSummary {
  total_trip_hours: number;
  total_drive_hours: number;
  total_on_duty_hours: number;
  total_off_duty_hours: number;
  total_sleeper_hours: number;
  total_miles: number;
  start_time: string;
  end_time: string;
  cycle_used_before_h: number;
  cycle_used_after_h: number;
}

export interface DailyLogSegment {
  status: DutyStatus;
  start_h: number;
  end_h: number;
  label: string;
  location_name: string | null;
}

export interface DailyLog {
  date: string;
  segments: DailyLogSegment[];
  totals: Record<DutyStatus, number>;
  miles_today: number;
  remarks: { time_h: number; text: string }[];
}

export interface PlanResponse {
  inputs: {
    current_location: GeocodeResult;
    pickup_location: GeocodeResult;
    dropoff_location: GeocodeResult;
    current_cycle_used_h: number;
    start_time: string;
  };
  route: RouteResult;
  plan: {
    events: PlanEvent[];
    stops: PlanStop[];
    summary: PlanSummary;
    daily_logs: DailyLog[];
  };
}

export interface TripFormValues {
  current_location: string;
  pickup_location: string;
  dropoff_location: string;
  current_cycle_used_h: number;
  start_time?: string;
}
