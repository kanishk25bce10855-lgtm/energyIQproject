"""
Sensor readings ingestion and retrieval.
Both the simulation engine and real ESP32 hardware POST to /api/readings/ingest.
"""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime, timedelta
import pandas as pd
import numpy as np

from app.db.database import get_db
from app.db.models import SensorReading, Device, Anomaly, User
from app.api.routes.auth import get_current_user
from app.ml.detector import get_detector, engineer_features
from app.core.config import settings

router = APIRouter(prefix="/readings", tags=["readings"])


class ReadingIngest(BaseModel):
    device_id: Optional[int] = None
    timestamp: Optional[datetime] = None
    voltage: float
    current: float
    power: float
    apparent_power: float
    power_factor: float
    frequency: float = 60.0
    energy_kwh: float = 0.0
    schedule: str = "Weekday"
    data_source: str = "hardware"   # hardware | simulation
    session_id: Optional[str] = None
    label: int = 0


class ReadingOut(BaseModel):
    id: int
    device_id: Optional[int]
    timestamp: datetime
    voltage: float
    current: float
    power: float
    power_factor: float
    frequency: float
    energy_kwh: float
    schedule: str
    data_source: str

    class Config:
        from_attributes = True


@router.post("/ingest")
async def ingest_reading(
    data: ReadingIngest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ts = data.timestamp or datetime.utcnow()
    reading = SensorReading(
        user_id=current_user.id,
        device_id=data.device_id,
        timestamp=ts,
        voltage=data.voltage,
        current=data.current,
        power=data.power,
        apparent_power=data.apparent_power,
        power_factor=data.power_factor,
        frequency=data.frequency,
        energy_kwh=data.energy_kwh,
        schedule=data.schedule,
        hour=ts.hour,
        day_of_week=ts.weekday(),
        is_weekend=ts.weekday() >= 5,
        data_source=data.data_source,
        session_id=data.session_id,
        label=data.label,
    )
    db.add(reading)
    db.flush()

    # Run anomaly detection on this reading
    await _detect_and_store(reading, current_user, db)

    db.commit()
    db.refresh(reading)
    return {"reading_id": reading.id, "timestamp": reading.timestamp.isoformat()}


async def _detect_and_store(reading: SensorReading, user: User, db: Session):
    """Run the anomaly detector on a fresh reading and persist any anomaly."""
    detector = get_detector()
    if not detector._is_trained:
        return

    # Build minimal context for the detector
    since = datetime.utcnow() - timedelta(hours=24)
    recent = (
        db.query(SensorReading)
        .filter(
            SensorReading.user_id == user.id,
            SensorReading.device_id == reading.device_id,
            SensorReading.timestamp >= since,
            SensorReading.id != reading.id,
        )
        .order_by(SensorReading.timestamp.desc())
        .limit(11)
        .all()
    )

    powers = [r.power for r in recent] + [reading.power]
    rolling_mean = float(np.mean(powers)) if len(powers) >= 2 else reading.power
    rolling_std = float(np.std(powers)) if len(powers) >= 2 else 0.0

    # Expected power from group mean
    expected = _get_expected_power(
        db, user.id, reading.device_id, reading.schedule, reading.hour,
        exclude_reading_id=reading.id,
    )

    z_score = (
        ((reading.power - expected) / rolling_std) if rolling_std > 0 else 0.0
    )

    device_name = "Unknown"
    if reading.device_id:
        dev = db.query(Device).filter(Device.id == reading.device_id).first()
        if dev:
            device_name = dev.name

    result = detector.detect(
        power=reading.power,
        voltage=reading.voltage,
        current=reading.current,
        power_factor=reading.power_factor,
        hour=reading.hour,
        day_of_week=reading.day_of_week,
        is_weekend=reading.is_weekend,
        expected_power=expected,
        rolling_mean=rolling_mean,
        rolling_std=rolling_std,
        z_score=z_score,
        schedule=reading.schedule,
        device_name=device_name,
    )

    if result.hybrid_anomaly:
        anomaly = Anomaly(
            user_id=user.id,
            device_id=reading.device_id,
            reading_id=reading.id,
            timestamp=reading.timestamp,
            observed_power=reading.power,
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


def _get_expected_power(
    db: Session,
    user_id: int,
    device_id: Optional[int],
    schedule: str,
    hour: int,
    exclude_reading_id: Optional[int] = None,
) -> float:
    since = datetime.utcnow() - timedelta(days=14)
    q = (
        db.query(SensorReading.power)
        .filter(
            SensorReading.user_id == user_id,
            SensorReading.timestamp >= since,
            SensorReading.schedule == schedule,
            SensorReading.hour == hour,
        )
    )
    if exclude_reading_id is not None:
        q = q.filter(SensorReading.id != exclude_reading_id)
    if device_id:
        q = q.filter(SensorReading.device_id == device_id)
    rows = q.all()
    if not rows:
        return 100.0
    return float(np.mean([r.power for r in rows]))


@router.get("", response_model=List[ReadingOut])
def list_readings(
    device_id: Optional[int] = None,
    hours: int = Query(default=1, ge=1, le=24 * 30),
    limit: int = Query(default=200, ge=1, le=1000),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    since = datetime.utcnow() - timedelta(hours=hours)
    q = (
        db.query(SensorReading)
        .filter(SensorReading.user_id == current_user.id, SensorReading.timestamp >= since)
        .order_by(SensorReading.timestamp.desc())
        .limit(limit)
    )
    if device_id:
        q = q.filter(SensorReading.device_id == device_id)
    return q.all()


@router.get("/latest")
def get_latest(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    reading = (
        db.query(SensorReading)
        .filter(SensorReading.user_id == current_user.id)
        .order_by(SensorReading.timestamp.desc())
        .first()
    )
    if not reading:
        return {}
    return {
        "id": reading.id,
        "timestamp": reading.timestamp.isoformat(),
        "voltage": reading.voltage,
        "current": reading.current,
        "power": reading.power,
        "apparent_power": reading.apparent_power,
        "power_factor": reading.power_factor,
        "frequency": reading.frequency,
        "energy_kwh": reading.energy_kwh,
        "schedule": reading.schedule,
        "data_source": reading.data_source,
    }
