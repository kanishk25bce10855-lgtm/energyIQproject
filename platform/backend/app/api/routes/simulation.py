"""
Simulation control endpoints.
Start/stop the simulation engine and configure scenarios.
"""
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
from datetime import datetime

from app.db.database import get_db, SessionLocal
from app.db.models import User, Device, SensorReading, SimulationSession, Anomaly
from app.api.routes.auth import get_current_user
from app.simulation.engine import get_engine, SCENARIOS
from app.ml.detector import get_detector

router = APIRouter(prefix="/simulation", tags=["simulation"])


class SimStart(BaseModel):
    scenario: str = "normal"
    speed: float = 1.0
    inject_anomalies: bool = False


class SimStatus(BaseModel):
    is_running: bool
    session_id: Optional[str]
    scenario: str
    speed: float
    readings_count: int
    scenarios_available: dict


async def _reading_callback(reading: dict):
    """Persist each simulated reading to the DB and run anomaly detection."""
    db = SessionLocal()
    try:
        # Find the user that owns this device
        device = db.query(Device).filter(Device.id == reading["device_id"]).first()
        if not device:
            return

        ts_str = reading.get("timestamp")
        ts = datetime.fromisoformat(ts_str) if ts_str else datetime.utcnow()

        r = SensorReading(
            user_id=device.user_id,
            device_id=device.id,
            timestamp=ts,
            voltage=reading["voltage"],
            current=reading["current"],
            power=reading["power"],
            apparent_power=reading["apparent_power"],
            power_factor=reading["power_factor"],
            frequency=reading["frequency"],
            energy_kwh=reading["energy_kwh"],
            schedule=reading["schedule"],
            hour=reading["hour"],
            day_of_week=reading["day_of_week"],
            is_weekend=reading["is_weekend"],
            data_source="simulation",
            session_id=reading.get("session_id"),
            label=reading.get("label", 0),
        )
        db.add(r)
        db.flush()

        # Anomaly detection
        detector = get_detector()
        if detector._is_trained:
            import numpy as np
            from app.db.models import SensorReading as SR

            recent = (
                db.query(SR.power)
                .filter(
                    SR.device_id == device.id,
                    SR.user_id == device.user_id,
                    SR.id != r.id,
                )
                .order_by(SR.timestamp.desc())
                .limit(11)
                .all()
            )
            powers = [row.power for row in recent] + [reading["power"]]
            rolling_mean = float(np.mean(powers))
            rolling_std = float(np.std(powers)) if len(powers) > 1 else 0.0

            # Simple expected power from last 14 days
            from datetime import timedelta
            since14 = datetime.utcnow() - timedelta(days=14)
            hist = (
                db.query(SR.power)
                .filter(
                    SR.device_id == device.id,
                    SR.id != r.id,
                    SR.schedule == reading["schedule"],
                    SR.hour == reading["hour"],
                    SR.timestamp >= since14,
                )
                .all()
            )
            expected = float(np.mean([h.power for h in hist])) if hist else reading["power"]
            z_score = ((reading["power"] - expected) / rolling_std) if rolling_std > 0 else 0.0

            result = detector.detect(
                power=reading["power"],
                voltage=reading["voltage"],
                current=reading["current"],
                power_factor=reading["power_factor"],
                hour=reading["hour"],
                day_of_week=reading["day_of_week"],
                is_weekend=reading["is_weekend"],
                expected_power=expected,
                rolling_mean=rolling_mean,
                rolling_std=rolling_std,
                z_score=z_score,
                schedule=reading["schedule"],
                device_name=reading.get("device_name", device.name),
            )

            if result.hybrid_anomaly:
                anomaly = Anomaly(
                    user_id=device.user_id,
                    device_id=device.id,
                    reading_id=r.id,
                    timestamp=ts,
                    observed_power=reading["power"],
                    expected_power=result.expected_power,
                    deviation_pct=result.deviation_pct,
                    z_score=result.z_score,
                    anomaly_score=result.isolation_score,
                    severity=result.severity,
                    detection_method=result.detection_method,
                    rule_triggered=result.rule_triggered,
                    votes=result.votes,
                    explanation=result.explanation,
                    suggested_action=result.suggested_action,
                )
                db.add(anomaly)

        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


@router.post("/start")
async def start_simulation(
    data: SimStart,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    engine = get_engine()
    if engine.is_running:
        raise HTTPException(status_code=400, detail="Simulation already running")

    # Load user's devices into the engine
    devices = db.query(Device).filter(Device.user_id == current_user.id, Device.is_active == True).all()
    if not devices:
        raise HTTPException(status_code=400, detail="No active devices found")

    device_dicts = [
        {
            "id": d.id,
            "name": d.name,
            "rated_power": d.rated_power,
            "schedule_start": d.schedule_start,
            "schedule_end": d.schedule_end,
        }
        for d in devices
    ]
    engine.set_devices(device_dicts)
    engine.add_callback(_reading_callback)

    session_id = await engine.start(scenario=data.scenario, speed=data.speed)

    # Record the session
    sim = SimulationSession(
        user_id=current_user.id,
        session_id=session_id,
        scenario=data.scenario,
        is_active=True,
        speed_multiplier=data.speed,
        inject_anomalies=data.inject_anomalies,
    )
    db.add(sim)
    db.commit()

    return {"session_id": session_id, "scenario": data.scenario, "speed": data.speed}


@router.post("/stop")
async def stop_simulation(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    engine = get_engine()
    session_id = engine.session_id
    await engine.stop()

    if session_id:
        sim = db.query(SimulationSession).filter(
            SimulationSession.session_id == session_id,
            SimulationSession.user_id == current_user.id,
        ).first()
        if sim:
            sim.is_active = False
            sim.ended_at = datetime.utcnow()
            sim.readings_generated = engine.readings_count
            db.commit()

    return {"message": "Simulation stopped", "readings_generated": engine.readings_count}


@router.get("/status")
def simulation_status(current_user: User = Depends(get_current_user)):
    engine = get_engine()
    return {
        "is_running": engine.is_running,
        "session_id": engine.session_id,
        "scenario": engine._scenario,
        "speed": engine._speed,
        "readings_count": engine.readings_count,
        "scenarios_available": {k: v["description"] for k, v in SCENARIOS.items()},
    }


@router.get("/scenarios")
def list_scenarios():
    return SCENARIOS
