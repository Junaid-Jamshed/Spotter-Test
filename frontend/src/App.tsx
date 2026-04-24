import { useState } from "react";
import TripForm from "./components/TripForm";
import MapView from "./components/MapView";
import LogSheet from "./components/LogSheet";
import TripSummary from "./components/TripSummary";
import StopsList from "./components/StopsList";
import { planTrip } from "./api";
import type { PlanResponse, TripFormValues } from "./types";

export default function App() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [tab, setTab] = useState<"map" | "logs" | "timeline">("map");

  async function onSubmit(values: TripFormValues) {
    setLoading(true);
    setError(null);
    try {
      const resp = await planTrip(values);
      setPlan(resp);
      setTab("map");
    } catch (e: any) {
      setError(e?.message ?? "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-full flex flex-col">
      <header className="no-print sticky top-0 z-20 backdrop-blur bg-white/85 border-b border-slate-200">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center text-white shadow">
              <TruckIcon />
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-widest text-ink-500 leading-none">
                FMCSA Part 395 · 70-hr / 8-day
              </div>
              <div className="text-base font-semibold text-ink-900">
                ELD Trip Planner
              </div>
            </div>
          </div>
          <div className="text-xs text-ink-500 hidden sm:block">
            Routes via OSRM · Maps © OpenStreetMap
          </div>
        </div>
      </header>

      <main className="flex-1">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6">
          {/* Left: form + summary */}
          <section className="space-y-5">
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 no-print">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-ink-900">
                  Trip details
                </h2>
                <span className="text-[10px] uppercase tracking-wider text-ink-500">
                  Property-carrying driver
                </span>
              </div>
              <TripForm loading={loading} onSubmit={onSubmit} />
            </div>

            {error && (
              <div className="bg-rose-50 border border-rose-200 text-rose-800 text-sm rounded-xl p-3 no-print">
                <div className="font-medium mb-0.5">Couldn&rsquo;t plan the trip</div>
                <div className="text-rose-700">{error}</div>
              </div>
            )}

            {plan && (
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 no-print">
                <h3 className="text-sm font-semibold text-ink-900 mb-3">
                  Stops & rests
                </h3>
                <div className="max-h-[540px] overflow-auto nice-scroll pr-1">
                  <StopsList plan={plan} />
                </div>
              </div>
            )}

            <div className="text-[11px] text-ink-500 leading-relaxed no-print">
              <strong>Assumptions</strong>: property-carrying CMV on the 70-hour /
              8-day schedule, no adverse driving conditions, fueling every ~1,000
              miles, 1 hour each for pickup and dropoff, 55 mph average speed for
              HOS pacing. Hours of Service rules follow FMCSA §395.
            </div>
          </section>

          {/* Right: results */}
          <section className="space-y-4 min-h-[600px]">
            {!plan && !loading && <EmptyState />}
            {loading && <LoadingSkeleton />}

            {plan && (
              <>
                <TripSummary plan={plan} />

                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                  <div className="border-b border-slate-200 flex items-center justify-between px-4">
                    <div className="flex">
                      <TabBtn
                        active={tab === "map"}
                        onClick={() => setTab("map")}
                      >
                        Map & route
                      </TabBtn>
                      <TabBtn
                        active={tab === "logs"}
                        onClick={() => setTab("logs")}
                      >
                        Daily logs ({plan.plan.daily_logs.length})
                      </TabBtn>
                      <TabBtn
                        active={tab === "timeline"}
                        onClick={() => setTab("timeline")}
                      >
                        Timeline
                      </TabBtn>
                    </div>
                    <div className="text-xs text-ink-500 pr-2 hidden sm:block no-print">
                      {plan.plan.summary.total_miles.toFixed(0)} mi ·{" "}
                      {plan.plan.summary.total_drive_hours.toFixed(1)} h driving
                    </div>
                  </div>

                  {tab === "map" && (
                    <div className="h-[620px]">
                      <MapView plan={plan} />
                    </div>
                  )}

                  {tab === "timeline" && (
                    <div className="p-4 sm:p-6">
                      <Timeline plan={plan} />
                    </div>
                  )}

                  {tab === "logs" && (
                    <div className="p-4 sm:p-6 bg-slate-50 space-y-6">
                      {plan.plan.daily_logs.map((log, i) => (
                        <LogSheet
                          key={log.date}
                          plan={plan}
                          log={log}
                          dayIndex={i}
                          totalDays={plan.plan.daily_logs.length}
                        />
                      ))}
                      <div className="flex justify-end no-print">
                        <button
                          onClick={() => window.print()}
                          className="px-4 py-2 rounded-lg bg-ink-900 text-white text-sm hover:bg-ink-700 transition"
                        >
                          Print all log sheets
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      </main>

      <footer className="no-print border-t border-slate-200 bg-white/60">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-3 text-xs text-ink-500 flex flex-wrap items-center justify-between gap-2">
          <div>
            Built with Django + React. Routes from{" "}
            <a
              className="underline"
              href="https://project-osrm.org/"
              target="_blank"
              rel="noreferrer"
            >
              OSRM
            </a>
            . Geocoding via{" "}
            <a
              className="underline"
              href="https://nominatim.org/"
              target="_blank"
              rel="noreferrer"
            >
              Nominatim
            </a>
            .
          </div>
          <div>For planning purposes only. Drivers are responsible for HOS compliance.</div>
        </div>
      </footer>
    </div>
  );
}

function TabBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={
        "px-4 py-3 text-sm font-medium border-b-2 transition " +
        (active
          ? "border-brand-600 text-brand-700"
          : "border-transparent text-ink-500 hover:text-ink-800")
      }
    >
      {children}
    </button>
  );
}

function EmptyState() {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-10 text-center">
      <div className="mx-auto w-14 h-14 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center">
        <TruckIcon />
      </div>
      <h2 className="mt-4 text-lg font-semibold text-ink-900">
        Plan an HOS-compliant trip
      </h2>
      <p className="mt-1 text-sm text-ink-500 max-w-md mx-auto">
        Enter your current location, pickup and dropoff, and the hours you&rsquo;ve
        already used this cycle. We&rsquo;ll compute the route, required rest
        stops, fuel stops, and fill out your daily log sheets.
      </p>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="bg-white rounded-xl border border-slate-200 h-24" />
        ))}
      </div>
      <div className="bg-white rounded-2xl border border-slate-200 h-[560px]" />
    </div>
  );
}

function Timeline({ plan }: { plan: PlanResponse }) {
  return (
    <div className="overflow-x-auto nice-scroll">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wider text-ink-500">
            <th className="py-2 pr-4">Start</th>
            <th className="py-2 pr-4">End</th>
            <th className="py-2 pr-4">Status</th>
            <th className="py-2 pr-4">Duration</th>
            <th className="py-2 pr-4">Miles</th>
            <th className="py-2 pr-4">Activity</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {plan.plan.events.map((ev, i) => (
            <tr key={i}>
              <td className="py-2 pr-4 font-mono text-xs">{fmt(ev.start)}</td>
              <td className="py-2 pr-4 font-mono text-xs">{fmt(ev.end)}</td>
              <td className="py-2 pr-4">
                <StatusPill status={ev.status} />
              </td>
              <td className="py-2 pr-4 font-mono tabular-nums text-xs">
                {ev.duration_h.toFixed(2)} h
              </td>
              <td className="py-2 pr-4 font-mono tabular-nums text-xs">
                {ev.miles.toFixed(1)}
              </td>
              <td className="py-2 pr-4 text-ink-800">
                {ev.label}
                {ev.location_name && (
                  <span className="text-ink-500"> · {ev.location_name}</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    off_duty: "bg-slate-100 text-slate-700",
    sleeper_berth: "bg-indigo-100 text-indigo-700",
    driving: "bg-emerald-100 text-emerald-700",
    on_duty: "bg-amber-100 text-amber-700",
  };
  const pretty: Record<string, string> = {
    off_duty: "Off duty",
    sleeper_berth: "Sleeper",
    driving: "Driving",
    on_duty: "On duty",
  };
  return (
    <span
      className={
        "inline-block px-2 py-0.5 rounded text-[11px] font-medium " +
        (map[status] || "bg-slate-100 text-slate-700")
      }
    >
      {pretty[status] || status}
    </span>
  );
}

function fmt(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function TruckIcon() {
  return (
    <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M3 17h13V6H3zM16 10h3l3 4v3h-6" />
      <circle cx="7" cy="17.5" r="1.8" fill="currentColor" />
      <circle cx="18" cy="17.5" r="1.8" fill="currentColor" />
    </svg>
  );
}
