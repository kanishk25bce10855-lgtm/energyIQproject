"""
Hardware integration endpoints for ESP32 / PZEM-004T.
Real hardware POSTs to /api/hardware/reading with the same schema.
"""
from fastapi import APIRouter, Depends, HTTPException, Header
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
from datetime import datetime

from app.db.database import get_db
from app.db.models import SensorReading, User
from app.api.routes.auth import get_current_user

router = APIRouter(prefix="/hardware", tags=["hardware"])

# Track last hardware contact
_last_hw_contact: Optional[datetime] = None
_last_hw_reading: Optional[dict] = None


class ESP32Reading(BaseModel):
    """
    Schema the ESP32 firmware must POST.
    Voltage, current, power, apparent_power, power_factor, frequency
    are read directly from the PZEM-004T module.
    """
    device_id: Optional[int] = None
    voltage: float          # V
    current: float          # A
    power: float            # W
    apparent_power: float   # VA
    power_factor: float
    frequency: float = 60.0
    energy_kwh: float = 0.0
    # Auth: simple API key in header (set in ESP32 firmware)


@router.post("/reading")
async def receive_hw_reading(
    data: ESP32Reading,
    x_api_key: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    global _last_hw_contact, _last_hw_reading

    # In production, validate x_api_key against user API keys
    # For now: accept and store with data_source="hardware"
    ts = datetime.utcnow()
    reading = SensorReading(
        user_id=1,   # Default to first user; production would resolve from API key
        device_id=data.device_id,
        timestamp=ts,
        voltage=data.voltage,
        current=data.current,
        power=data.power,
        apparent_power=data.apparent_power,
        power_factor=data.power_factor,
        frequency=data.frequency,
        energy_kwh=data.energy_kwh,
        schedule="Hardware",
        hour=ts.hour,
        day_of_week=ts.weekday(),
        is_weekend=ts.weekday() >= 5,
        data_source="hardware",
    )
    db.add(reading)
    db.commit()

    _last_hw_contact = ts
    _last_hw_reading = {
        "voltage": data.voltage,
        "current": data.current,
        "power": data.power,
        "power_factor": data.power_factor,
        "frequency": data.frequency,
        "timestamp": ts.isoformat(),
    }

    return {"status": "ok", "reading_id": reading.id}


@router.get("/status")
def hardware_status(current_user: User = Depends(get_current_user)):
    online = False
    if _last_hw_contact:
        age = (datetime.utcnow() - _last_hw_contact).total_seconds()
        online = age < 30  # Consider online if heard from within 30s

    return {
        "esp32_connected": online,
        "pzem_connected": online,
        "last_contact": _last_hw_contact.isoformat() if _last_hw_contact else None,
        "last_reading": _last_hw_reading,
        "data_source": "hardware" if online else "simulation",
        "endpoint": "POST /api/hardware/reading",
        "integration_notes": (
            "Prototype only: X-Api-Key is not validated, readings are assigned "
            "to user ID 1, and this endpoint does not run anomaly detection. "
            "Do not expose the backend to a network until these limitations are fixed."
        ),
    }
