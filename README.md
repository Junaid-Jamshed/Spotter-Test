# ELD Trip Planner

A full-stack app that plans an interstate trucking trip with HOS-compliant rest stops and auto-generates the driver's daily log sheets.

- **Backend**: Django 5 + Django REST Framework
- **Frontend**: React 18 + Vite + TypeScript + TailwindCSS + Leaflet
- **Routing**: [OSRM public API](https://project-osrm.org) (free)
- **Geocoding**: [Nominatim / OpenStreetMap](https://nominatim.org) (free)

## What it does

Given:
- current location, pickup location, dropoff location
- hours already used in the current 70-hr / 8-day cycle

It returns:
1. A **route** rendered on an interactive map, with markers for pickup, dropoff, fuel stops, 30-min breaks, and 10-hr sleeper rests
2. An **HOS-compliant schedule** respecting:
   - 11-hour driving limit per duty cycle
   - 14-hour driving window
   - 30-minute break after 8 cumulative driving hours
   - 10 consecutive hours off-duty to reset the 11/14 clocks
   - 70-hour / 8-day rolling limit (with 34-hr restart if exhausted)
   - 1 hour each for pickup and dropoff (on-duty, not driving)
   - Fueling stop every ~1,000 miles
3. **Daily log sheets** drawn on the classic 24-hour FMCSA grid with remarks, totals, and a 70-hr cycle recap

---

## Project structure

```
.
├── backend/               Django project
│   ├── config/            settings, urls, wsgi
│   ├── trips/             API app (views, services)
│   │   └── services/
│   │       ├── geocoding.py     Nominatim client
│   │       ├── routing.py       OSRM client + polyline helper
│   │       └── hos_planner.py   HOS simulation engine
│   └── requirements.txt
├── frontend/              React + Vite SPA
│   └── src/
│       ├── components/    TripForm, MapView, LogSheet, TripSummary, StopsList
│       ├── App.tsx
│       └── api.ts
├── api/                   Vercel serverless entrypoint (mounts Django WSGI)
└── vercel.json            Vercel config (SPA + /api/* → Django)
```

## API

### `POST /api/plan-trip/`

Request:
```json
{
  "current_location": "New York, NY",
  "pickup_location":  "Philadelphia, PA",
  "dropoff_location": "Chicago, IL",
  "current_cycle_used_h": 10,
  "start_time": "2026-04-24T06:00:00Z"
}
```

Response (abbreviated):
```json
{
  "inputs":   { "current_location": {...}, "pickup_location": {...}, "dropoff_location": {...}, ... },
  "route":    {
    "leg_to_pickup":  { "distance_mi": 95,  "duration_h": 1.7, "geometry": [[lat,lon], ...] },
    "leg_to_dropoff": { "distance_mi": 760, "duration_h": 12.5, "geometry": [...] },
    "total_distance_mi": 855, "total_duration_h": 14.2
  },
  "plan": {
    "summary":     { "total_trip_hours": 28.1, "total_drive_hours": 15.6, ... },
    "events":      [ { "status":"driving", "start":"...", "end":"...", "duration_h":1.73, "miles":95, ... }, ... ],
    "stops":       [ { "kind":"pickup", "time":"...", "location":[lat,lon], "location_name":"...", ... }, ... ],
    "daily_logs":  [ { "date":"2026-04-24", "segments":[...], "totals":{...}, "miles_today":605, "remarks":[...] }, ... ]
  }
}
```

### `POST /api/geocode/`
```json
{ "query": "Chicago, IL" }
```
Returns `{ query, display_name, lat, lon }`.

---

## Local development

### 1. Backend (Django)

```bash
cd backend
python3.12 -m venv venv        # 3.11 or 3.12 recommended
source venv/bin/activate
pip install -r requirements.txt
python manage.py runserver 8000
```

Backend runs at `http://127.0.0.1:8000` and exposes `/api/health/`, `/api/plan-trip/`, `/api/geocode/`.

### 2. Frontend (React)

```bash
cd frontend
npm install
npm run dev
```

Frontend runs at `http://localhost:5173` with a Vite proxy that forwards `/api/*` to the Django server on port 8000, so no CORS setup is needed in dev.

---

## Deployment to Vercel

The root `vercel.json` and `api/index.py` are set up so a single Vercel deploy serves:
- the built Vite SPA from `frontend/dist`
- the Django API as a Python serverless function at `/api/*`

### Option A — one-command deploy (recommended)

```bash
npm i -g vercel
vercel login
vercel --prod
```

Vercel will:
1. Install frontend dependencies and build the SPA (`frontend/dist`)
2. Bundle `api/index.py` + `backend/` + `api/requirements.txt` as a Python serverless function
3. Route `/api/*` → the Python function, everything else → the SPA

### Option B — separate deployments

If you'd rather decouple them (lowest cold-start latency):

1. **Backend** on Render / Railway / Fly:
   ```bash
   cd backend
   pip install -r requirements.txt
   gunicorn config.wsgi:application --bind 0.0.0.0:$PORT
   ```
2. **Frontend** on Vercel. Set an env var in the Vercel project:
   ```
   VITE_API_BASE=https://your-backend-host.example.com
   ```
   The frontend `api.ts` reads this at build time.

### Environment variables

- `DJANGO_SECRET_KEY` — random string for production
- `DJANGO_DEBUG` — `False` in production
- `NOMINATIM_USER_AGENT` — a UA string identifying your app (Nominatim policy requires this)
- `VITE_API_BASE` (frontend only) — set when backend is on a different origin from the SPA

---

## HOS model — notes & assumptions

- **Schedule**: 70-hour / 8-day (property carrying).
- **Average pace**: 55 mph for HOS pacing, but actual distances and durations come from OSRM.
- **Pickup / dropoff**: 1 hour each, logged as on-duty not driving.
- **Fueling**: 15-minute on-duty stop every 1,000 miles.
- **30-min break**: taken after 8 cumulative driving hours, logged as off-duty.
- **Reset**: 10 consecutive hours in the sleeper berth when either the 11-hour driving limit or the 14-hour window is reached.
- **70-hour exhaustion**: a 34-hour off-duty restart is inserted if the cycle is fully consumed mid-trip (rare for single-trip plans).
- **Not modelled**: the split sleeper-berth provision (7+3 / 8+2 pairings), adverse driving conditions, and short-haul exceptions. These are explicitly excluded per the assessment's assumptions.

---

## Scripts

```bash
# offline HOS planner sanity check (no network calls)
cd backend && ./venv/bin/python test_planner.py

# build frontend for production
cd frontend && npm run build

# run backend for testing
cd backend && ./venv/bin/python manage.py runserver
```
