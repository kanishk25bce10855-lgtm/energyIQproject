"""
Seed the database with a demo user, default devices, and 30 days of
historical sensor readings (with labelled anomalies injected at a
~5 % rate). This runs once at startup if the users table is empty.
"""
from datetime import datetime, timedelta
import random
import uuid
import math

from sqlalchemy import func
from sqlalchemy.orm import Session
from app.db.models import User, Device, SensorReading, SimulationSession
from app.core.security import get_password_hash


# ------------------------------------------------------------------
# Realistic per-device power profiles  (Watts)
# ------------------------------------------------------------------
DEVICE_PROFILES = [
    {
        "name": "Air Conditioner",
        "category": "HVAC",
        "rated_power": 1500.0,
        "rated_voltage": 220.0,
        "location": "Living Room",
        "schedule_start": "08:00",
        "schedule_end": "22:00",
        "priority": "high",
    },
    {
        "name": "Refrigerator",
        "category": "Appliance",
        "rated_power": 150.0,
        "rated_voltage": 220.0,
        "location": "Kitchen",
        "schedule_start": "00:00",
        "schedule_end": "23:59",
        "priority": "high",
    },
    {
        "name": "Ceiling Fan",
        "category": "HVAC",
        "rated_power": 75.0,
        "rated_voltage": 220.0,
        "location": "Bedroom",
        "schedule_start": "06:00",
        "schedule_end": "23:00",
        "priority": "low",
    },
    {
        "name": "Lighting System",
        "category": "Lighting",
        "rated_power": 120.0,
        "rated_voltage": 220.0,
        "location": "Whole House",
        "schedule_start": "17:00",
        "schedule_end": "23:00",
        "priority": "medium",
    },
    {
        "name": "Computer / Workstation",
        "category": "Electronics",
        "rated_power": 300.0,
        "rated_voltage": 220.0,
        "location": "Study Room",
        "schedule_start": "08:00",
        "schedule_end": "22:00",
        "priority": "medium",
    },
    {
        "name": "Television",
        "category": "Electronics",
        "rated_power": 120.0,
        "rated_voltage": 220.0,
        "location": "Living Room",
        "schedule_start": "17:00",
        "schedule_end": "23:00",
        "priority": "low",
    },
    {
        "name": "Water Heater",
        "category": "Appliance",
        "rated_power": 2000.0,
        "rated_voltage": 220.0,
        "location": "Bathroom",
        "schedule_start": "05:30",
        "schedule_end": "08:00",
        "priority": "medium",
    },
]


def _schedule_label(dt: datetime) -> str:
    if dt.weekday() >= 5:
        return "Weekend"
    if 6 <= dt.hour < 12:
        return "Morning"
    if 12 <= dt.hour < 17:
        return "Afternoon"
    if 17 <= dt.hour < 21:
        return "Evening"
    return "Night"


def _device_active(device: Device, dt: datetime) -> bool:
    """Return True if the device is expected to be running at dt."""
    start_h, start_m = map(int, device.schedule_start.split(":"))
    end_h, end_m = map(int, device.schedule_end.split(":"))
    start_min = start_h * 60 + start_m
    end_min = end_h * 60 + end_m
    cur_min = dt.hour * 60 + dt.minute
    if start_min <= end_min:
        return start_min <= cur_min <= end_min
    # Overnight schedule
    return cur_min >= start_min or cur_min <= end_min


def _generate_reading(device: Device, dt: datetime, inject_anomaly: bool = False):
    """Generate a realistic sensor reading for a single device at dt."""
    base_power = device.rated_power
    active = _device_active(device, dt)

    if not active:
        # Standby / idle — tiny residual draw
        power = random.uniform(0.5, 5.0)
    else:
        # Normal operating noise ± 10 %
        noise = random.gauss(0, base_power * 0.05)
        # Slight diurnal variation
        hour_factor = 1.0 + 0.08 * math.sin((dt.hour - 14) * math.pi / 12)
        power = max(0.0, (base_power * hour_factor) + noise)

    label = 0
    if inject_anomaly:
        atype = random.choice(["spike", "low", "night_load"])
        if atype == "spike":
            power = base_power * random.uniform(1.6, 2.5)
        elif atype == "low":
            power = base_power * random.uniform(0.05, 0.3)
        elif atype == "night_load" and not active:
            power = base_power * random.uniform(0.8, 1.2)
        label = 1

    voltage = random.gauss(220.0, 2.5)
    voltage = max(210.0, min(230.0, voltage))
    current = power / voltage if voltage > 0 else 0.0
    power_factor = random.uniform(0.85, 0.99) if power > 10 else random.uniform(0.5, 0.75)
    apparent_power = power / power_factor if power_factor > 0 else power
    frequency = random.gauss(60.0, 0.1)

    return {
        "voltage": round(voltage, 2),
        "current": round(current, 4),
        "power": round(power, 2),
        "apparent_power": round(apparent_power, 2),
        "power_factor": round(power_factor, 4),
        "frequency": round(frequency, 2),
        "energy_kwh": round(round(power, 2) / 1000 * 0.25, 6),  # 15-minute interval equivalent
        "schedule": _schedule_label(dt),
        "hour": dt.hour,
        "day_of_week": dt.weekday(),
        "is_weekend": dt.weekday() >= 5,
        "data_source": "simulation",
        "label": label,
    }


def _migrate_seeded_demo_data(db: Session):
    seed_sessions = (
        db.query(SimulationSession)
        .filter(
            SimulationSession.scenario.in_(
                ["historical_seed", "historical_seed_15min_v2"]
            )
        )
        .all()
    )
    target_end = datetime.utcnow().replace(minute=0, second=0, microsecond=0)
    for session in seed_sessions:
        seed_readings = db.query(SensorReading).filter(
            SensorReading.session_id == session.session_id
        )
        if session.scenario == "historical_seed":
            seed_readings.update(
                {
                    SensorReading.energy_kwh: func.round(
                        SensorReading.power / 1000.0 * 0.25, 6
                    )
                },
                synchronize_session=False,
            )

        latest_reading = seed_readings.order_by(
            SensorReading.timestamp.desc()
        ).first()
        if latest_reading and latest_reading.timestamp < target_end - timedelta(hours=24):
            shift = target_end - latest_reading.timestamp
            for reading in seed_readings.all():
                reading.timestamp += shift
            session.started_at += shift

        session.scenario = "historical_seed_current_v3"
    if seed_sessions:
        db.commit()


def seed(db: Session):
    if db.query(User).count() > 0:
        _migrate_seeded_demo_data(db)
        return  # Already seeded

    print("Seeding database with demo data …")

    # ── Demo user ──────────────────────────────────────────────────
    user = User(
        email="demo@energyiq.io",
        username="demo",
        hashed_password=get_password_hash("demo1234"),
        full_name="Demo Engineer",
        role="admin",
        tariff_rate=11.5,
        tariff_currency="PHP",
    )
    db.add(user)
    db.flush()

    # ── Devices ───────────────────────────────────────────────────
    devices = []
    for profile in DEVICE_PROFILES:
        d = Device(user_id=user.id, is_simulated=True, is_active=True, **profile)
        db.add(d)
        devices.append(d)
    db.flush()

    # ── Simulation session marker ─────────────────────────────────
    session_id = str(uuid.uuid4())
    sim = SimulationSession(
        user_id=user.id,
        session_id=session_id,
        scenario="historical_seed_current_v3",
        is_active=False,
        inject_anomalies=True,
    )
    db.add(sim)
    db.flush()

    # ── Historical readings — 30 days, 15-min intervals ──────────
    # 30 days × 24 h × 4 intervals × 7 devices ≈ 20 160 rows
    end_dt = datetime.utcnow().replace(minute=0, second=0, microsecond=0)
    start_dt = end_dt - timedelta(days=30)
    current_dt = start_dt

    anomaly_rate = 0.05  # 5 % of readings are anomalous
    batch = []

    while current_dt <= end_dt:
        for device in devices:
            inject = random.random() < anomaly_rate
            r = _generate_reading(device, current_dt, inject_anomaly=inject)
            batch.append(
                SensorReading(
                    user_id=user.id,
                    device_id=device.id,
                    timestamp=current_dt,
                    session_id=session_id,
                    **r,
                )
            )
        current_dt += timedelta(minutes=15)

        # Flush in batches of 2000 to avoid huge memory spikes
        if len(batch) >= 2000:
            db.bulk_save_objects(batch)
            batch = []

    if batch:
        db.bulk_save_objects(batch)

    db.commit()
    print(f"Seed complete. {db.query(SensorReading).count()} readings inserted.")
