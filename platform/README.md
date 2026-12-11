# EnergyIQ web application

This folder contains the EnergyIQ web app:

- `backend/` - FastAPI API, SQLite persistence, simulation, and analytics.
- `frontend/` - React and TypeScript browser application.
- `start_backend.bat` and `start_frontend.bat` - Windows launch helpers.

For installation, startup, and a walkthrough of the code, see the root
[README](../README.md) and [explanation guide](../EXPLANATION_GUIDE.md).

Start the backend from `platform\backend` with
`python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload`.
Start the frontend from `platform\frontend` with `npm.cmd run dev`.

The app is available at http://localhost:5173. The API docs are at
http://127.0.0.1:8000/docs.
