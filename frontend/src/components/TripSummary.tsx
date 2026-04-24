import type { PlanResponse } from "../types";

export default function TripSummary({ plan }: { plan: PlanResponse }) {
  const s = plan.plan.summary;
  const r = plan.route;
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      <Card label="Total distance" value={`${r.total_distance_mi.toFixed(0)} mi`} />
      <Card
        label="Total trip time"
        value={formatDuration(s.total_trip_hours)}
        sub={`${s.total_drive_hours.toFixed(1)} h driving`}
      />
      <Card
        label="Required stops"
        value={`${plan.plan.stops.filter((x) => x.kind !== "origin").length}`}
        sub="Breaks, fuel & rest"
      />
      <Card
        label="Cycle used after trip"
        value={`${s.cycle_used_after_h.toFixed(1)} / 70 h`}
        sub={`${(70 - s.cycle_used_after_h).toFixed(1)} h remaining`}
        warning={s.cycle_used_after_h >= 60}
      />
    </div>
  );
}

function Card({
  label,
  value,
  sub,
  warning,
}: {
  label: string;
  value: string;
  sub?: string;
  warning?: boolean;
}) {
  return (
    <div
      className={
        "rounded-xl border p-4 shadow-sm transition " +
        (warning
          ? "border-amber-300 bg-amber-50"
          : "border-slate-200 bg-white hover:shadow-md")
      }
    >
      <div className="text-[11px] uppercase tracking-wider text-ink-500">
        {label}
      </div>
      <div className="text-2xl font-semibold text-ink-900 mt-1">{value}</div>
      {sub && <div className="text-xs text-ink-500 mt-1">{sub}</div>}
    </div>
  );
}

function formatDuration(h: number): string {
  const hrs = Math.floor(h);
  const mins = Math.round((h - hrs) * 60);
  if (hrs === 0) return `${mins} min`;
  return `${hrs}h ${mins}m`;
}
