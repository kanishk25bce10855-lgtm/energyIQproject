"""
EnergyIQ Platform — FastAPI application entry point.
"""
import asyncio
import json
import logging
from contextlib import asynccontextmanager
from datetime import datetime, timedelta
from typing import List

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.database import init_db, get_db, SessionLocal
from app.db.seed import seed
from app.ml.detector import get_detector
from app.api.routes import auth, devices, readings, anomalies, analytics, simulation, ml, hardware

logger = logging.getLogger(__name__)

# ─────────────────────────────────────────────────────────────────
# WebSocket connection manager
# ─────────────────────────────────────────────────────────────────

class ConnectionManager:
    def __init__(self):
        self.active: List[WebSocket] = []

    async def connect(self, ws: WebSocket):
        await ws.accept()
        self.active.append(ws)

    def disconnect(self, ws: WebSocket):
        if ws in self.active:
            self.active.remove(ws)

    async def broadcast(self, data: dict):
        dead = []
        for ws in self.active:
            try:
                await ws.send_json(data)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)


manager = ConnectionManager()


# ─────────────────────────────────────────────────────────────────
# Startup / shutdown
# ─────────────────────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Init DB
    init_db()

    # Seed demo data
    db = SessionLocal()
    try:
        seed(db)
    finally:
        db.close()

    # Auto-train model on startup if data exists
    _auto_train()

    # Start polling task (broadcasts latest reading to WebSocket clients)
    task = asyncio.create_task(_ws_broadcast_loop())

    yield

    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass


def _auto_train():
    """Train the ML model on startup using seeded historical data."""
    import pandas as pd
    db = SessionLocal()
    try:
        from app.db.models import SensorReading
        since = datetime.utcnow() - timedelta(days=30)
        rows = (
            db.query(SensorReading)
            .filter(SensorReading.timestamp >= since)
            .order_by(SensorReading.timestamp)
            .limit(10000)
            .all()
        )
        if len(rows) < 100:
            return

        df = pd.DataFrame([
            {
                "timestamp": r.timestamp,
                "device_id": r.device_id or 0,
                "power": r.power,
                "voltage": r.voltage,
                "current": r.current,
                "power_factor": r.power_factor,
                "hour": r.hour,
                "day_of_week": r.day_of_week,
                "is_weekend": int(r.is_weekend),
                "schedule": r.schedule,
                "label": r.label,
            }
            for r in rows
        ])

        detector = get_detector()
        evaluation = detector.train(df)

        # Persist metrics
        from app.db.models import ModelMetric, User
        user = db.query(User).first()
        if user:
            db.query(ModelMetric).filter(
                ModelMetric.user_id == user.id,
                ModelMetric.model_type == "hybrid_isolation_forest",
            ).update({"is_active": False})

            metric = ModelMetric(
                user_id=user.id,
                model_type="hybrid_isolation_forest",
                accuracy=evaluation.accuracy,
                precision=evaluation.precision,
                recall=evaluation.recall,
                f1_score=evaluation.f1,
                false_positive_rate=evaluation.false_positive_rate,
                confusion_matrix=evaluation.confusion_matrix,
                training_samples=evaluation.training_samples,
                test_samples=evaluation.test_samples,
                is_active=True,
            )
            db.add(metric)
            db.commit()
            print(f"Model trained. F1={evaluation.f1:.3f} Precision={evaluation.precision:.3f} Recall={evaluation.recall:.3f}")
    except Exception as e:
        print(f"Auto-train failed: {e}")
    finally:
        db.close()


async def _ws_broadcast_loop():
    """Broadcast latest aggregated reading to all WebSocket clients every 2s."""
    while True:
        try:
            await asyncio.sleep(2)
            if not manager.active:
                continue
            db = SessionLocal()
            try:
                from app.db.models import SensorReading
                latest = (
                    db.query(SensorReading)
                    .order_by(SensorReading.timestamp.desc())
                    .first()
                )
                if latest:
                    # Sum power across all devices at this timestamp
                    ts_power = (
                        db.query(SensorReading)
                        .filter(SensorReading.timestamp == latest.timestamp)
                        .all()
                    )
                    total_power = sum(r.power for r in ts_power)
                    await manager.broadcast({
                        "type": "reading",
                        "timestamp": latest.timestamp.isoformat(),
                        "voltage": latest.voltage,
                        "current": latest.current,
                        "total_power": round(total_power, 2),
                        "power_factor": latest.power_factor,
                        "frequency": latest.frequency,
                        "data_source": latest.data_source,
                    })
            finally:
                db.close()
        except asyncio.CancelledError:
            break
        except Exception:
            logger.exception("WebSocket broadcast loop failed")


# ─────────────────────────────────────────────────────────────────
# App
# ─────────────────────────────────────────────────────────────────

app = FastAPI(
    title="EnergyIQ Platform API",
    version=settings.APP_VERSION,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routers
app.include_router(auth.router, prefix="/api")
app.include_router(devices.router, prefix="/api")
app.include_router(readings.router, prefix="/api")
app.include_router(anomalies.router, prefix="/api")
app.include_router(analytics.router, prefix="/api")
app.include_router(simulation.router, prefix="/api")
app.include_router(ml.router, prefix="/api")
app.include_router(hardware.router, prefix="/api")


@app.get("/api/health")
def health():
    return {"status": "ok", "version": settings.APP_VERSION, "time": datetime.utcnow().isoformat()}


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()  # Keep alive
    except WebSocketDisconnect:
        manager.disconnect(websocket)
