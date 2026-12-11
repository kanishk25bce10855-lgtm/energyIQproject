from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime, timedelta

from app.db.database import get_db
from app.db.models import Device, SensorReading, Anomaly
from app.api.routes.auth import get_current_user
from app.db.models import User

router = APIRouter(prefix="/devices", tags=["devices"])


class DeviceCreate(BaseModel):
    name: str
    category: str
    rated_power: float
    rated_voltage: float = 220.0
    location: str = "General"
    schedule_start: str = "06:00"
    schedule_end: str = "22:00"
    priority: str = "medium"
    is_simulated: bool = True


class DeviceUpdate(BaseModel):
    name: Optional[str] = None
    category: Optional[str] = None
    rated_power: Optional[float] = None
    location: Optional[str] = None
    schedule_start: Optional[str] = None
    schedule_end: Optional[str] = None
    priority: Optional[str] = None
    is_active: Optional[bool] = None


class DeviceOut(BaseModel):
    id: int
    name: str
    category: str
    rated_power: float
    rated_voltage: float
    location: str
    is_active: bool
    is_simulated: bool
    schedule_start: str
    schedule_end: str
    priority: str
    created_at: datetime

    class Config:
        from_attributes = True


@router.get("", response_model=List[DeviceOut])
def list_devices(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return db.query(Device).filter(Device.user_id == current_user.id).all()


@router.post("", response_model=DeviceOut)
def create_device(
    data: DeviceCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    device = Device(user_id=current_user.id, **data.model_dump())
    db.add(device)
    db.commit()
    db.refresh(device)
    return device


@router.patch("/{device_id}", response_model=DeviceOut)
def update_device(
    device_id: int,
    data: DeviceUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    device = db.query(Device).filter(Device.id == device_id, Device.user_id == current_user.id).first()
    if not device:
        raise HTTPException(status_code=404, detail="Device not found")
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(device, field, value)
    db.commit()
    db.refresh(device)
    return device


@router.delete("/{device_id}")
def delete_device(
    device_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    device = db.query(Device).filter(Device.id == device_id, Device.user_id == current_user.id).first()
    if not device:
        raise HTTPException(status_code=404, detail="Device not found")
    db.delete(device)
    db.commit()
    return {"message": "Device deleted"}


@router.get("/{device_id}/stats")
def get_device_stats(
    device_id: int,
    hours: int = 24 * 7,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    device = db.query(Device).filter(Device.id == device_id, Device.user_id == current_user.id).first()
    if not device:
        raise HTTPException(status_code=404, detail="Device not found")

    since = datetime.utcnow() - timedelta(hours=hours)
    readings = (
        db.query(SensorReading)
        .filter(SensorReading.device_id == device_id, SensorReading.timestamp >= since)
        .order_by(SensorReading.timestamp)
        .all()
    )

    anomaly_count = (
        db.query(Anomaly)
        .filter(Anomaly.device_id == device_id, Anomaly.timestamp >= since)
        .count()
    )

    if not readings:
        return {
            "device": DeviceOut.model_validate(device),
            "total_kwh": 0, "avg_power": 0, "peak_power": 0,
            "latest_power": 0, "anomaly_count": anomaly_count, "readings": [],
        }

    powers = [r.power for r in readings]
    kwh_total = sum(r.energy_kwh for r in readings)

    timeseries = [
        {"timestamp": r.timestamp.isoformat(), "power": r.power, "voltage": r.voltage}
        for r in readings[-100:]  # last 100 for chart
    ]

    return {
        "device": DeviceOut.model_validate(device),
        "total_kwh": round(kwh_total, 4),
        "avg_power": round(sum(powers) / len(powers), 2),
        "peak_power": round(max(powers), 2),
        "latest_power": round(powers[-1], 2),
        "anomaly_count": anomaly_count,
        "readings": timeseries,
    }
