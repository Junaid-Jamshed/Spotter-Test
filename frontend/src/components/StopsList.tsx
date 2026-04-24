import type { PlanResponse, PlanStop } from "../types";

const LABELS: Record<PlanStop["kind"], { title: string; color: string; glyph: string }> = {
  origin: { title: "Trip start", color: "bg-sky-500", glyph: "◉" },
  pickup: { title: "Pickup", color: "bg-emerald-600", glyph: "P" },
  dropoff: { title: "Dropoff", color: "bg-rose-600", glyph: "D" },
  fuel: { title: "Fuel stop", color: "bg-amber-500", glyph: "⛽" },
  rest_30: { title: "30-min break", color: "bg-slate-500", glyph: "½" },
  sleeper_10: { title: "10-hr sleeper rest", color: "bg-indigo-500", glyph: "💤" },
  break: { title: "Stop", color: "bg-slate-500", glyph: "•" },
};

export default function StopsList({ plan }: { plan: PlanResponse }) {
  const stops = plan.plan.stops;
  return (
    <div className="relative">
      <ol className="relative border-l-2 border-dashed border-slate-300 ml-4 space-y-4">
        {stops.map((stop, i) => {
          const info = LABELS[stop.kind];
          return (
            <li key={i} className="ml-5 relative">
              <span
                className={
                  "absolute -left-[30px] top-0 w-6 h-6 rounded-full text-white text-[11px] font-bold flex items-center justify-center shadow " +
                  info.color
                }
              >
                {info.glyph}
              </span>
              <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 hover:shadow-sm transition">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-ink-800">
                      {info.title}
                    </div>
                    <div className="text-xs text-ink-500">
                      {formatLocal(stop.time)} · Mile {stop.miles_from_start.toFixed(0)}
                    </div>
                  </div>
                </div>
                <div className="text-xs text-ink-700 mt-1 line-clamp-2">
                  {stop.location_name}
                </div>
                <div className="text-[11px] text-ink-500 mt-0.5">{stop.note}</div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function formatLocal(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
