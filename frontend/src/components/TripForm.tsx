import { useState } from "react";
import type { TripFormValues } from "../types";

interface Props {
  loading: boolean;
  onSubmit: (values: TripFormValues) => void;
}

const DEFAULTS: TripFormValues = {
  current_location: "New York, NY",
  pickup_location: "Philadelphia, PA",
  dropoff_location: "Chicago, IL",
  current_cycle_used_h: 10,
};

const SAMPLES: TripFormValues[] = [
  {
    current_location: "New York, NY",
    pickup_location: "Philadelphia, PA",
    dropoff_location: "Chicago, IL",
    current_cycle_used_h: 10,
  },
  {
    current_location: "Los Angeles, CA",
    pickup_location: "Phoenix, AZ",
    dropoff_location: "Denver, CO",
    current_cycle_used_h: 20,
  },
  {
    current_location: "Atlanta, GA",
    pickup_location: "Nashville, TN",
    dropoff_location: "Dallas, TX",
    current_cycle_used_h: 5,
  },
];

export default function TripForm({ loading, onSubmit }: Props) {
  const [values, setValues] = useState<TripFormValues>(DEFAULTS);

  const update = <K extends keyof TripFormValues>(k: K, v: TripFormValues[K]) =>
    setValues((p) => ({ ...p, [k]: v }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(values);
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-1 gap-4">
        <Field
          label="Current location"
          hint="Where the driver starts the trip"
          required
        >
          <input
            required
            className={inputCls}
            placeholder="e.g. New York, NY"
            value={values.current_location}
            onChange={(e) => update("current_location", e.target.value)}
            disabled={loading}
          />
        </Field>
        <Field label="Pickup location" required>
          <input
            required
            className={inputCls}
            placeholder="e.g. Philadelphia, PA"
            value={values.pickup_location}
            onChange={(e) => update("pickup_location", e.target.value)}
            disabled={loading}
          />
        </Field>
        <Field label="Dropoff location" required>
          <input
            required
            className={inputCls}
            placeholder="e.g. Chicago, IL"
            value={values.dropoff_location}
            onChange={(e) => update("dropoff_location", e.target.value)}
            disabled={loading}
          />
        </Field>
        <Field
          label="Current cycle used (hours)"
          hint="Hours on-duty already used in the 70-hour / 8-day cycle (0–70)"
          required
        >
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={70}
              step={0.5}
              value={values.current_cycle_used_h}
              onChange={(e) =>
                update("current_cycle_used_h", Number(e.target.value))
              }
              disabled={loading}
              className="flex-1 accent-brand-600"
            />
            <div className="w-20">
              <input
                type="number"
                min={0}
                max={70}
                step={0.5}
                value={values.current_cycle_used_h}
                onChange={(e) =>
                  update("current_cycle_used_h", Number(e.target.value))
                }
                disabled={loading}
                className={inputCls + " text-center"}
              />
            </div>
          </div>
          <div className="mt-2 h-2 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 transition-all"
              style={{
                width: `${(values.current_cycle_used_h / 70) * 100}%`,
              }}
            />
          </div>
          <div className="mt-1 text-xs text-ink-500">
            {(70 - values.current_cycle_used_h).toFixed(1)} hrs remaining in
            cycle before 34-hr restart is required.
          </div>
        </Field>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-xl bg-brand-600 hover:bg-brand-700 active:bg-brand-700 disabled:bg-ink-300 text-white font-semibold py-3 transition-colors shadow-sm"
      >
        {loading ? "Planning trip…" : "Plan trip & generate logs"}
      </button>

      <div className="pt-2">
        <div className="text-xs uppercase tracking-wider text-ink-500 mb-2">
          Sample trips
        </div>
        <div className="flex flex-wrap gap-2">
          {SAMPLES.map((s) => (
            <button
              type="button"
              key={`${s.current_location}-${s.dropoff_location}`}
              disabled={loading}
              onClick={() => setValues(s)}
              className="px-3 py-1.5 text-xs rounded-full bg-slate-100 hover:bg-slate-200 text-ink-700 border border-slate-200 transition"
            >
              {shortCity(s.current_location)} → {shortCity(s.dropoff_location)}
            </button>
          ))}
        </div>
      </div>
    </form>
  );
}

const inputCls =
  "block w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm shadow-sm placeholder:text-ink-300 focus:border-brand-500 focus:ring-2 focus:ring-brand-100 outline-none transition disabled:bg-slate-50 disabled:text-ink-500";

function Field({
  label,
  hint,
  required,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <div className="flex items-baseline justify-between mb-1.5">
        <span className="text-sm font-medium text-ink-800">
          {label}
          {required && <span className="text-rose-500 ml-0.5">*</span>}
        </span>
      </div>
      {children}
      {hint && <div className="mt-1 text-xs text-ink-500">{hint}</div>}
    </label>
  );
}

function shortCity(s: string): string {
  return s.split(",")[0];
}
