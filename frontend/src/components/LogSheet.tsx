import { useMemo } from "react";
import type { DailyLog, DutyStatus, PlanResponse } from "../types";

const STATUSES: { key: DutyStatus; label: string; number: number }[] = [
  { key: "off_duty", label: "Off Duty", number: 1 },
  { key: "sleeper_berth", label: "Sleeper Berth", number: 2 },
  { key: "driving", label: "Driving", number: 3 },
  { key: "on_duty", label: "On Duty (not driving)", number: 4 },
];

const STATUS_ROW_INDEX: Record<DutyStatus, number> = {
  off_duty: 0,
  sleeper_berth: 1,
  driving: 2,
  on_duty: 3,
};

const STATUS_COLOR: Record<DutyStatus, string> = {
  off_duty: "#475569",
  sleeper_berth: "#6366f1",
  driving: "#16a34a",
  on_duty: "#f59e0b",
};

interface Props {
  plan: PlanResponse;
  log: DailyLog;
  dayIndex: number;
  totalDays: number;
}

export default function LogSheet({ plan, log, dayIndex, totalDays }: Props) {
  const carrier = "ELD Trip Planner";
  const driver = "Driver";

  // Totals for the 4 duty rows — pulled straight from log.totals
  const totals = log.totals;

  // Build a path of points: for each 15-minute tick, which status row index is active.
  // Used to draw the classic continuous log line with vertical transitions.
  const pathSegments = useMemo(() => {
    const segs = [...log.segments].sort((a, b) => a.start_h - b.start_h);
    return segs;
  }, [log.segments]);

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden print-page">
      {/* Header bar */}
      <div className="px-6 py-4 bg-gradient-to-r from-slate-900 to-slate-700 text-white flex items-center justify-between">
        <div>
          <div className="text-xs uppercase tracking-widest text-slate-300">
            Driver&rsquo;s Daily Log — 24 hours
          </div>
          <div className="text-lg font-semibold">
            {formatDateLong(log.date)}
          </div>
        </div>
        <div className="text-right text-xs text-slate-300">
          <div>
            Day {dayIndex + 1} of {totalDays}
          </div>
          <div>Original — File at home terminal</div>
        </div>
      </div>

      {/* Top metadata grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-slate-200 text-[11px]">
        <Meta label="From" value={shortPlace(plan.inputs.current_location.display_name)} />
        <Meta label="To" value={shortPlace(plan.inputs.dropoff_location.display_name)} />
        <Meta
          label="Total miles driving today"
          value={log.miles_today.toFixed(1)}
        />
        <Meta label="Carrier" value={carrier} />
        <Meta label="Driver" value={driver} />
        <Meta
          label="Home terminal"
          value={shortPlace(plan.inputs.current_location.display_name)}
        />
        <Meta
          label="Truck / trailer #"
          value="—"
        />
        <Meta
          label="Shipping docs / commodity"
          value="General freight"
        />
      </div>

      {/* The 24-hour grid */}
      <div className="p-4 md:p-6">
        <Grid pathSegments={pathSegments} totals={totals} />

        {/* Remarks line */}
        <div className="mt-5">
          <div className="text-[11px] uppercase tracking-wider text-ink-500 font-semibold mb-1.5">
            Remarks
          </div>
          <div className="rounded-md border border-slate-200 bg-slate-50/60 p-3 min-h-[56px] text-xs text-ink-700">
            {log.remarks.length === 0 ? (
              <span className="text-ink-500 italic">No annotated events.</span>
            ) : (
              <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1">
                {log.remarks.map((r, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="font-mono text-ink-500 w-12 shrink-0">
                      {formatHour(r.time_h)}
                    </span>
                    <span>{r.text}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Recap */}
        <div className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-3">
          <Recap
            title="On-duty today"
            value={(totals.driving + totals.on_duty).toFixed(2) + " h"}
            sub={`Drive ${totals.driving.toFixed(2)} + On-duty ${totals.on_duty.toFixed(2)}`}
          />
          <Recap
            title="Off-duty today"
            value={(totals.off_duty + totals.sleeper_berth).toFixed(2) + " h"}
            sub={`Off ${totals.off_duty.toFixed(2)} + Sleeper ${totals.sleeper_berth.toFixed(2)}`}
          />
          <Recap
            title="Miles today"
            value={log.miles_today.toFixed(1)}
            sub="Distance driven"
          />
          <Recap
            title="70-hr / 8-day"
            value={`${Math.min(70, cycleAfterDay(plan, dayIndex)).toFixed(1)} h used`}
            sub={`${Math.max(0, 70 - cycleAfterDay(plan, dayIndex)).toFixed(1)} h available`}
            warning={cycleAfterDay(plan, dayIndex) >= 60}
          />
        </div>
      </div>
    </div>
  );
}

/* ----------------- pieces ----------------- */

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white px-3 py-2">
      <div className="text-[10px] uppercase tracking-wider text-ink-500">
        {label}
      </div>
      <div className="text-sm text-ink-800 font-medium truncate" title={value}>
        {value}
      </div>
    </div>
  );
}

function Recap({
  title,
  value,
  sub,
  warning,
}: {
  title: string;
  value: string;
  sub?: string;
  warning?: boolean;
}) {
  return (
    <div
      className={
        "rounded-lg border p-3 " +
        (warning ? "border-amber-300 bg-amber-50" : "border-slate-200 bg-white")
      }
    >
      <div className="text-[10px] uppercase tracking-wider text-ink-500">
        {title}
      </div>
      <div className="text-lg font-semibold text-ink-900">{value}</div>
      {sub && <div className="text-[11px] text-ink-500 mt-0.5">{sub}</div>}
    </div>
  );
}

function Grid({
  pathSegments,
  totals,
}: {
  pathSegments: DailyLog["segments"];
  totals: Record<DutyStatus, number>;
}) {
  const ROW_H = 36;
  const HEADER_H = 28;

  // Viewbox: 24 hours wide, 4 rows tall + header
  const WIDTH = 960;
  const HEIGHT = HEADER_H + ROW_H * 4;

  const xOfHour = (h: number) => (h / 24) * WIDTH;
  const yOfRow = (row: number) => HEADER_H + row * ROW_H + ROW_H / 2;

  // Build points for the status line
  const points: [number, number][] = [];
  pathSegments.forEach((seg, i) => {
    const row = STATUS_ROW_INDEX[seg.status];
    const y = yOfRow(row);
    points.push([xOfHour(seg.start_h), y]);
    points.push([xOfHour(seg.end_h), y]);
  });

  return (
    <div className="border border-slate-300 rounded-lg overflow-hidden bg-white">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="w-full h-auto block"
        preserveAspectRatio="none"
      >
        {/* Header row with hour labels */}
        <rect x={0} y={0} width={WIDTH} height={HEADER_H} fill="#0f172a" />
        {Array.from({ length: 25 }).map((_, h) => {
          const x = xOfHour(h);
          const label =
            h === 0 ? "M" : h === 12 ? "N" : h === 24 ? "M" : `${h % 12 || 12}`;
          return (
            <g key={h}>
              {h < 24 && (
                <text
                  x={x + (WIDTH / 24) / 2}
                  y={HEADER_H / 2 + 4}
                  textAnchor="middle"
                  fontSize={10}
                  fill="#f8fafc"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {label}
                </text>
              )}
            </g>
          );
        })}

        {/* Row backgrounds + labels + totals */}
        {STATUSES.map((s, i) => (
          <g key={s.key}>
            <rect
              x={0}
              y={HEADER_H + i * ROW_H}
              width={WIDTH}
              height={ROW_H}
              fill={i % 2 === 0 ? "#f8fafc" : "#ffffff"}
            />
            <line
              x1={0}
              x2={WIDTH}
              y1={HEADER_H + (i + 1) * ROW_H}
              y2={HEADER_H + (i + 1) * ROW_H}
              stroke="#e2e8f0"
              strokeWidth={1}
            />
          </g>
        ))}

        {/* Vertical hour gridlines */}
        {Array.from({ length: 25 }).map((_, h) => (
          <line
            key={h}
            x1={xOfHour(h)}
            x2={xOfHour(h)}
            y1={HEADER_H}
            y2={HEIGHT}
            stroke={h % 6 === 0 ? "#94a3b8" : "#e2e8f0"}
            strokeWidth={h % 6 === 0 ? 1.2 : 0.6}
          />
        ))}

        {/* Quarter-hour tick marks */}
        {Array.from({ length: 24 * 4 }).map((_, i) => {
          const h = i / 4;
          if (h % 1 === 0) return null;
          const isHalf = h % 1 === 0.5;
          return (
            <line
              key={i}
              x1={xOfHour(h)}
              x2={xOfHour(h)}
              y1={HEADER_H + 4}
              y2={HEADER_H + (isHalf ? 12 : 8)}
              stroke="#cbd5e1"
              strokeWidth={0.6}
            />
          );
        })}

        {/* The status line — horizontal segments + vertical transitions */}
        <polyline
          points={points.map((p) => p.join(",")).join(" ")}
          fill="none"
          stroke="#0f172a"
          strokeWidth={2.2}
          strokeLinecap="square"
          strokeLinejoin="miter"
        />

        {/* Colored accent bars underneath */}
        {pathSegments.map((seg, i) => {
          const row = STATUS_ROW_INDEX[seg.status];
          const y = yOfRow(row) + 6;
          const x1 = xOfHour(seg.start_h);
          const x2 = xOfHour(seg.end_h);
          return (
            <rect
              key={i}
              x={x1}
              y={y}
              width={Math.max(0.5, x2 - x1)}
              height={3}
              fill={STATUS_COLOR[seg.status]}
              opacity={0.75}
              rx={1}
            />
          );
        })}
      </svg>

      {/* Row labels + totals legend beneath the SVG */}
      <div className="grid grid-cols-[220px_1fr_80px] border-t border-slate-200 text-xs">
        <div />
        <div />
        <div className="text-center py-1 bg-slate-100 font-semibold text-ink-700 border-l border-slate-200">
          Total
        </div>
        {STATUSES.map((s) => (
          <RowLabel
            key={s.key}
            color={STATUS_COLOR[s.key]}
            num={s.number}
            label={s.label}
            total={totals[s.key]}
          />
        ))}
      </div>
    </div>
  );
}

function RowLabel({
  color,
  num,
  label,
  total,
}: {
  color: string;
  num: number;
  label: string;
  total: number;
}) {
  return (
    <>
      <div className="px-3 py-2 bg-white border-t border-slate-200 flex items-center gap-2">
        <span
          className="inline-flex items-center justify-center w-5 h-5 rounded text-[10px] font-bold text-white"
          style={{ backgroundColor: color }}
        >
          {num}
        </span>
        <span className="text-ink-800">{label}</span>
      </div>
      <div className="bg-white border-t border-slate-200" />
      <div className="px-3 py-2 bg-slate-50 border-t border-l border-slate-200 text-center font-mono tabular-nums">
        {total.toFixed(2)}
      </div>
    </>
  );
}

/* helpers */

function formatHour(hours: number): string {
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function formatDateLong(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString(undefined, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

function shortPlace(s: string): string {
  const parts = s.split(",").map((x) => x.trim());
  return parts.slice(0, 3).join(", ");
}

function cycleAfterDay(plan: PlanResponse, dayIndex: number): number {
  const before = plan.inputs.current_cycle_used_h;
  let used = before;
  for (let i = 0; i <= dayIndex; i++) {
    const log = plan.plan.daily_logs[i];
    if (!log) break;
    used += log.totals.driving + log.totals.on_duty;
  }
  return used;
}
