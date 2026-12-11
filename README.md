# EnergyIQ — Campus Project Demo

EnergyIQ is a student-project prototype for visualizing energy use and
demonstrating anomaly detection. The recommended, low-cost campus presentation
runs on one Windows laptop and uses generated data; it does not require a meter,
cloud account, or internet connection after dependencies are installed.

## Run the demo

Requirements: Windows, Python 3.10+, and Node.js 18+.

### One-time setup

Open Command Prompt and install the dependencies:

```bat
cd /d C:\energyproject\platform\backend
python -m venv .venv
.venv\Scripts\activate.bat
python -m pip install -r requirements.txt

cd /d C:\energyproject\platform\frontend
npm.cmd install
```

### Start EnergyIQ

Run `C:\energyproject\start_app.bat`. It opens separate backend and frontend
windows; keep both open. Visit http://localhost:5173 and sign in with the
demo-only account:

- Username: `demo`
- Password: `demo1234`

On first launch, the backend creates `platform\backend\energyiq.db` and seeds
synthetic readings for the demo. The database is kept between runs. On startup,
the original generated sample is corrected to 15-minute energy totals and
refreshed if it is more than a day old; user-entered and live simulation
readings are left unchanged.

## Deploy on Vercel

The root `vercel.json` configures the `backend` and `frontend` as Vercel
services. Import this repository into Vercel using the repository root as the
project root. Requests to `/api/*` and `/ws` route to the backend; all other
paths route to the frontend. The standalone CSV script in `analysis/` is not a
web service and is not included in the deployment.

For reliable registration, configure `DATABASE_URL` in the Vercel project's
environment variables with a managed PostgreSQL connection string. The backend
accepts `postgres://` and `postgresql://` URLs. SQLite is suitable for local
development only; Vercel's temporary filesystem does not provide durable,
shared account storage.

Also set `SECRET_KEY` to a stable, randomly generated value in the Vercel
project's environment variables so login tokens can be validated consistently
across function instances. Never commit either value to the repository.

## Suggested presentation flow

1. Show the dashboard and explain that its historical readings are generated
   sample data.
2. Open **Simulation Lab**, select **Fault Simulation**, and start it.
3. Show new readings in **Live Monitor** and any detected events in
   **Anomaly Center**. Let it run briefly, then stop the simulation.
4. Finish with **Analytics**, **Forecasting**, and **ML Models**.

The model metrics are evaluated on a chronological hold-out from synthetic
readings. They demonstrate the workflow, not real-world accuracy or campus
equipment performance.

## Project layout

- `platform/backend/` — FastAPI API, SQLite database, simulation, and detection.
- `platform/frontend/` — React dashboard and app pages.
- `platform/frontend/public/hardware-setup-guide.md` — optional hardware
  prototype notes and current limitations.
- `analysis/` — separate CSV-based anomaly-detection exercise.
- `EXPLANATION_GUIDE.md` — app structure, setup, and data-flow explanation.

The backend API reference is available at http://127.0.0.1:8000/docs while the
app is running.

## Run project checks

```bat
cd /d C:\energyproject\platform\backend
.venv\Scripts\python.exe -m unittest discover -s tests -v

cd /d C:\energyproject\platform\frontend
npm.cmd run build
```

## Scope and safety

- This is a local classroom/demo prototype, not a production campus monitoring
  system. The launch scripts bind services to localhost.
- The default account is public demo access; do not put personal or confidential
  data in this installation.
- The Hardware page is a prototype reference, not a ready-to-deploy connection.
  The backend hardware endpoint has known authentication, ownership, and
  anomaly-detection limitations. Do not expose it to campus Wi-Fi or the
  internet, and do not connect mains equipment using this demo alone.
- For a hardware project, confirm the exact meter/controller model and have
  mains installation handled by a qualified electrician. See the hardware
  guide before purchasing components.

## Run the standalone analysis

```bat
cd /d C:\energyproject\analysis
python -m venv .venv
.venv\Scripts\activate.bat
python -m pip install -r requirements.txt
python energy_anomaly_detection.py
```

The script reads `energy_data.csv`, writes
`anomaly_detection_results.csv`, and opens charts. Its metrics are exploratory;
see `EXPLANATION_GUIDE.md` for evaluation caveats.
