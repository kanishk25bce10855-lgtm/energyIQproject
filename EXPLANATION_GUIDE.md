# EnergyIQ explanation guide

## What this project does

EnergyIQ has two related but independent parts:

1. The **web application** monitors energy readings, manages devices, shows
   analytics, and detects unusual readings.
2. The **standalone analysis** runs anomaly detection on a CSV file and saves
   the enriched readings to another CSV file.

## Folder guide

```text
energyproject/
|-- analysis/
|   |-- energy_anomaly_detection.py
|   |-- energy_data.csv
|   |-- anomaly_detection_results.csv
|   `-- requirements.txt
|-- platform/
|   |-- backend/
|   |   `-- app/
|   `-- frontend/
|       |-- public/
|       |   `-- hardware-setup-guide.md
|       `-- src/
|-- EXPLANATION_GUIDE.md
`-- README.md
```

### Web application

- `platform/backend/app/main.py` creates the FastAPI application, registers API
  routes, prepares the database, and starts the live-update service.
- `platform/backend/app/api/routes/` contains the HTTP endpoints grouped by
  feature, such as devices, readings, analytics, and anomalies.
- `platform/backend/app/db/` defines database tables, connections, and the
  initial demo data.
- `platform/backend/app/ml/` contains the app's anomaly detector and forecast
  logic.
- `platform/backend/app/simulation/` generates demo sensor readings.
- `platform/frontend/src/App.tsx` sets up the page routes.
- `platform/frontend/src/pages/` contains the screens shown in the browser.
- `platform/frontend/src/api/client.ts` connects the frontend to the backend.
- `platform/frontend/public/hardware-setup-guide.md` describes the sample
  ESP32/PZEM prototype and its current limitations.

Typical data flow for the classroom demo:

```text
Simulator -> simulation callback -> database and anomaly detector
                                         |
Browser pages <- REST API and WebSocket <-+
```

The included hardware endpoint is a separate prototype path and is not ready
for campus-network or real-meter use. Its current limitations are listed in the
[hardware setup guide](./platform/frontend/public/hardware-setup-guide.md).

The Sun/Moon button in the top bar switches between light and dark themes. The
login page has the same control, and the selected theme is saved in browser
storage.

### Standalone analysis

`analysis/energy_anomaly_detection.py` reads `energy_data.csv`. The input needs
`timestamp`, `schedule`, and `power` columns; a `label` column is optional and
is used to calculate evaluation metrics when present.

The script adds time-based features and runs three detectors:

- **Rule-based:** flags power greater than 1.5 times the schedule-and-hour
  average.
- **Z-score:** flags readings more than three standard deviations from their
  schedule-and-hour group average.
- **Isolation Forest:** identifies outliers using power and time features.

The hybrid result is positive when at least two detectors vote for an anomaly.
The output CSV includes the original readings, intermediate calculations,
individual detector results, and the final hybrid result. The script also
displays actual-versus-expected power and normal-versus-anomalous readings.

This is an instructional analysis, not a production evaluation pipeline. Its
schedule/hour averages are calculated from the complete input file, including
the readings being scored. Metrics from this script should therefore not be
treated as proof of performance on unseen data.

## Setup and run

### Start the web application

Use Python 3.10+ and Node.js 18+. Open two terminals from the project folder.
Use Command Prompt (cmd) for the backend commands so virtual-environment
activation is available to the following commands.

Install the dependencies once:

```bat
cd platform\backend
python -m venv .venv
.venv\Scripts\activate.bat
python -m pip install -r requirements.txt

cd platform\frontend
npm.cmd install
```

From the project folder, run `start_app.bat`. It launches the backend and
frontend in separate windows; keep both open. To start them manually, run
`platform\start_backend.bat` and `platform\start_frontend.bat` in separate
terminals.

Open http://localhost:5173 and log in using `demo` / `demo1234`.
The backend's interactive API reference is at http://127.0.0.1:8000/docs.

On its first run, the backend creates `platform/backend/energyiq.db` and seeds
demo readings if the database has no users. Keep this database if you want to
preserve local app data.

### Run the standalone analysis

```bat
cd analysis
python -m venv .venv
.venv\Scripts\activate.bat
python -m pip install -r requirements.txt
python energy_anomaly_detection.py
```

The generated CSV is saved beside the script and input data. Close each chart
window to continue to the next chart.

## Common changes

- Change the sample readings in `analysis/energy_data.csv` to experiment with
  the standalone script.
- Change detector thresholds for the web app in
  `platform/backend/app/core/config.py`.
- Change frontend pages in `platform/frontend/src/pages/`.
- Add or update backend endpoints in `platform/backend/app/api/routes/`.

## Notes

- The web application and standalone script have separate dependency files.
- The database and frontend `node_modules` are local/generated files; the
  `.gitignore` excludes them from version control without deleting them.
- The recommended campus presentation uses seeded and simulated data on one
  laptop; it does not represent actual campus energy consumption.
- Hardware integration is optional and not production-ready. Do not expose the
  hardware endpoint to a network until its authentication, user assignment,
  anomaly processing, and LAN setup are completed.
- The app corrects energy totals and refreshes timestamps only for the original
  generated seed session at startup. Other saved readings are left unchanged.
