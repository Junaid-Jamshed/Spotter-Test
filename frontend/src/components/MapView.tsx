import { useMemo } from "react";
import { MapContainer, TileLayer, Polyline, Marker, Popup, Tooltip, useMap } from "react-leaflet";
import L from "leaflet";
import type { PlanResponse, PlanStop } from "../types";

// Build a nice-looking SVG divIcon for stop markers
function makeIcon(color: string, glyph: string, size = 30): L.DivIcon {
  return L.divIcon({
    className: "custom-stop-icon",
    html: `
      <div style="
        width:${size}px;height:${size}px;border-radius:9999px;
        background:${color};color:white;
        display:flex;align-items:center;justify-content:center;
        font-weight:700;font-size:14px;
        box-shadow:0 2px 6px rgba(0,0,0,0.3),0 0 0 3px white;
        border:2px solid ${color};
      ">${glyph}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

const ICONS: Record<PlanStop["kind"], L.DivIcon> = {
  origin: makeIcon("#0ea5e9", "◉"),
  pickup: makeIcon("#16a34a", "P"),
  dropoff: makeIcon("#dc2626", "D"),
  fuel: makeIcon("#f59e0b", "⛽"),
  rest_30: makeIcon("#64748b", "½"),
  sleeper_10: makeIcon("#6366f1", "💤"),
  break: makeIcon("#64748b", "•"),
};

function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap();
  useMemo(() => {
    if (!points.length) return;
    const bounds = L.latLngBounds(points.map((p) => L.latLng(p[0], p[1])));
    map.fitBounds(bounds, { padding: [40, 40] });
  }, [map, points]);
  return null;
}

interface Props {
  plan: PlanResponse | null;
}

export default function MapView({ plan }: Props) {
  const defaultCenter: [number, number] = [39.5, -98.35];
  const defaultZoom = 4;

  const pts = useMemo<[number, number][]>(() => {
    if (!plan) return [];
    return [
      ...plan.route.leg_to_pickup.geometry,
      ...plan.route.leg_to_dropoff.geometry,
    ];
  }, [plan]);

  return (
    <div className="h-full w-full relative">
      <MapContainer
        center={defaultCenter}
        zoom={defaultZoom}
        className="h-full w-full"
        scrollWheelZoom
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {plan && (
          <>
            <Polyline
              positions={plan.route.leg_to_pickup.geometry}
              pathOptions={{
                color: "#0ea5e9",
                weight: 5,
                opacity: 0.85,
                dashArray: "6 8",
              }}
            />
            <Polyline
              positions={plan.route.leg_to_dropoff.geometry}
              pathOptions={{ color: "#1d4ed8", weight: 5, opacity: 0.95 }}
            />
            {plan.plan.stops.map((stop, i) => (
              <Marker
                key={i}
                position={stop.location}
                icon={ICONS[stop.kind] || ICONS.break}
              >
                <Tooltip direction="top" offset={[0, -14]} opacity={0.95}>
                  <strong>{labelFor(stop.kind)}</strong>
                  <br />
                  {stop.location_name}
                </Tooltip>
                <Popup>
                  <div className="text-sm">
                    <div className="font-semibold">{labelFor(stop.kind)}</div>
                    <div className="text-slate-600 mb-1">
                      {new Date(stop.time).toLocaleString()}
                    </div>
                    <div className="text-slate-700">{stop.location_name}</div>
                    <div className="text-slate-500 text-xs mt-1">{stop.note}</div>
                    <div className="text-slate-500 text-xs mt-1">
                      Mile {stop.miles_from_start.toFixed(0)}
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}
            <FitBounds points={pts} />
          </>
        )}
      </MapContainer>

      <div className="absolute bottom-3 left-3 bg-white/90 backdrop-blur rounded-lg shadow-md px-3 py-2 text-xs space-y-1 no-print">
        <LegendRow color="#0ea5e9" label="Current → Pickup" dashed />
        <LegendRow color="#1d4ed8" label="Pickup → Dropoff" />
        <div className="border-t border-slate-200 pt-1 mt-1 space-y-0.5">
          <LegendIcon color="#16a34a" glyph="P" label="Pickup" />
          <LegendIcon color="#dc2626" glyph="D" label="Dropoff" />
          <LegendIcon color="#f59e0b" glyph="⛽" label="Fuel stop" />
          <LegendIcon color="#64748b" glyph="½" label="30-min break" />
          <LegendIcon color="#6366f1" glyph="💤" label="10-hr rest" />
        </div>
      </div>
    </div>
  );
}

function LegendRow({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <div
        className="w-5 h-0.5"
        style={{
          backgroundColor: color,
          borderTop: dashed ? `2px dashed ${color}` : "",
        }}
      />
      <span className="text-ink-700">{label}</span>
    </div>
  );
}

function LegendIcon({ color, glyph, label }: { color: string; glyph: string; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <div
        className="w-4 h-4 rounded-full text-white text-[9px] flex items-center justify-center font-bold"
        style={{ backgroundColor: color }}
      >
        {glyph}
      </div>
      <span className="text-ink-700">{label}</span>
    </div>
  );
}

function labelFor(kind: PlanStop["kind"]): string {
  switch (kind) {
    case "origin":
      return "Trip start";
    case "pickup":
      return "Pickup (1 hr loading)";
    case "dropoff":
      return "Dropoff (1 hr unloading)";
    case "fuel":
      return "Fuel stop (~15 min)";
    case "rest_30":
      return "30-minute break";
    case "sleeper_10":
      return "10-hour sleeper rest";
    default:
      return "Stop";
  }
}
