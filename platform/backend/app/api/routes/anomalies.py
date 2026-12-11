from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime, timedelta

from app.db.database import get_db
from app.db.models import Anomaly, SensorReading, Device, User
from app.api.routes.auth import get_current_user

router = APIRouter(prefix="/anomalies", tags=["anomalies"])


class AnomalyOut(BaseModel):
    id: int
    device_id: Optional[int]
    reading_id: Optional[int]
    timestamp: datetime
    observed_power: float
    expected_power: float
    deviation_pct: float
    z_score: float
    anomaly_score: float
    severity: str
    detection_method: str
    rule_triggered: Optional[str]
    votes: int
    explanation: Optional[str]
    suggested_action: Optional[str]
    is_acknowledged: bool
    device_name: Optional[str] = None

    class Config:
        from_attributes = True


@router.get("", response_model=List[AnomalyOut])
def list_anomalies(
    hours: int = Query(default=24, ge=1, le=24 * 90),
    severity: Optional[str] = None,
    device_id: Optional[int] = None,
    unacknowledged_only: bool = False,
    limit: int = Query(default=100, ge=1, le=500),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    since = datetime.utcnow() - timedelta(hours=hours)
    q = (
        db.query(Anomaly)
        .filter(Anomaly.user_id == current_user.id, Anomaly.timestamp >= since)
        .order_by(Anomaly.timestamp.desc())
    )
    if severity:
        q = q.filter(Anomaly.severity == severity)
    if device_id:
        q = q.filter(Anomaly.device_id == device_id)
    if unacknowledged_only:
        q = q.filter(Anomaly.is_acknowledged == False)

    rows = q.limit(limit).all()

    devices = {d.id: d.name for d in db.query(Device).filter(Device.user_id == current_user.id).all()}

    result = []
    for a in rows:
        out = AnomalyOut.model_validate(a)
        out.device_name = devices.get(a.device_id, "Unknown") if a.device_id else "All Devices"
        result.append(out)
    return result


@router.get("/{anomaly_id}")
def get_anomaly(
    anomaly_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    anomaly = db.query(Anomaly).filter(
        Anomaly.id == anomaly_id, Anomaly.user_id == current_user.id
    ).first()
    if not anomaly:
        raise HTTPException(status_code=404, detail="Anomaly not found")

    # Fetch historical context for investigation view
    if anomaly.device_id:
        since = anomaly.timestamp - timedelta(hours=6)
        until = anomaly.timestamp + timedelta(hours=1)
        context_readings = (
            db.query(SensorReading)
            .filter(
                SensorReading.device_id == anomaly.device_id,
                SensorReading.timestamp.between(since, until),
            )
            .order_by(SensorReading.timestamp)
            .all()
        )
        history = [
            {
                "timestamp": r.timestamp.isoformat(),
                "power": r.power,
                "is_anomaly": r.timestamp == anomaly.timestamp,
            }
            for r in context_readings
        ]
    else:
        history = []

    dev = db.query(Device).filter(Device.id == anomaly.device_id).first() if anomaly.device_id else None

    return {
        "id": anomaly.id,
        "timestamp": anomaly.timestamp.isoformat(),
        "device_name": dev.name if dev else "Unknown",
        "device_category": dev.category if dev else "Unknown",
        "observed_power": anomaly.observed_power,
        "expected_power": anomaly.expected_power,
        "deviation_pct": anomaly.deviation_pct,
        "z_score": anomaly.z_score,
        "anomaly_score": anomaly.anomaly_score,
        "severity": anomaly.severity,
        "detection_method": anomaly.detection_method,
        "rule_triggered": anomaly.rule_triggered,
        "votes": anomaly.votes,
        "explanation": anomaly.explanation,
        "suggested_action": anomaly.suggested_action,
        "is_acknowledged": anomaly.is_acknowledged,
        "context_history": history,
    }


@router.patch("/{anomaly_id}/acknowledge")
def acknowledge_anomaly(
    anomaly_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    anomaly = db.query(Anomaly).filter(
        Anomaly.id == anomaly_id, Anomaly.user_id == current_user.id
    ).first()
    if not anomaly:
        raise HTTPException(status_code=404, detail="Anomaly not found")
    anomaly.is_acknowledged = True
    anomaly.acknowledged_at = datetime.utcnow()
    db.commit()
    return {"message": "Acknowledged"}


@router.get("/stats/summary")
def anomaly_stats(
    days: int = Query(default=7, ge=1, le=90),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    since = datetime.utcnow() - timedelta(days=days)
    rows = db.query(Anomaly).filter(
        Anomaly.user_id == current_user.id, Anomaly.timestamp >= since
    ).all()

    by_severity = {"critical": 0, "high": 0, "medium": 0, "low": 0}
    by_method = {}
    for a in rows:
        by_severity[a.severity] = by_severity.get(a.severity, 0) + 1
        by_method[a.detection_method] = by_method.get(a.detection_method, 0) + 1

    return {
        "total": len(rows),
        "unacknowledged": sum(1 for a in rows if not a.is_acknowledged),
        "by_severity": by_severity,
        "by_method": by_method,
    }
