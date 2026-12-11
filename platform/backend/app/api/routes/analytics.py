from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from typing import Optional
from datetime import datetime, timedelta
import pandas as pd

from app.db.database import get_db
from app.db.models import User
from app.api.routes.auth import get_current_user
from app.services.analytics import (
    get_dashboard_summary,
    get_power_timeseries,
    get_hourly_distribution,
    get_daily_consumption,
    get_device_consumption,
    generate_recommendations,
)
from app.ml.forecaster import forecast_next_24h, forecast_next_7days

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/dashboard")
def dashboard(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_dashboard_summary(db, current_user.id, current_user.tariff_rate)


@router.get("/timeseries")
def timeseries(
    hours: int = Query(default=24, ge=1, le=24 * 7),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_power_timeseries(db, current_user.id, hours=hours)


@router.get("/hourly")
def hourly(
    days: int = Query(default=7, ge=1, le=30),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_hourly_distribution(db, current_user.id, days=days)


@router.get("/daily")
def daily(
    days: int = Query(default=30, ge=1, le=365),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_daily_consumption(db, current_user.id, days=days)


@router.get("/devices")
def device_breakdown(
    days: int = Query(default=7, ge=1, le=30),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_device_consumption(db, current_user.id, hours=days * 24)


@router.get("/recommendations")
def recommendations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return generate_recommendations(db, current_user.id, current_user.tariff_rate)


@router.get("/forecast/24h")
def forecast_24h(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    from app.db.models import SensorReading
    since = datetime.utcnow() - timedelta(days=14)
    rows = (
        db.query(SensorReading)
        .filter(SensorReading.user_id == current_user.id, SensorReading.timestamp >= since)
        .order_by(SensorReading.timestamp)
        .all()
    )
    if not rows:
        return []
    df = pd.DataFrame([
        {"timestamp": r.timestamp, "power": r.power}
        for r in rows
    ])
    df["timestamp"] = pd.to_datetime(df["timestamp"])
    hourly = df.set_index("timestamp").resample("h")["power"].mean().reset_index()
    return forecast_next_24h(hourly, tariff_rate=current_user.tariff_rate)


@router.get("/forecast/7d")
def forecast_7d(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    from app.db.models import SensorReading
    since = datetime.utcnow() - timedelta(days=60)
    rows = (
        db.query(SensorReading)
        .filter(SensorReading.user_id == current_user.id, SensorReading.timestamp >= since)
        .order_by(SensorReading.timestamp)
        .all()
    )
    if not rows:
        return []
    df = pd.DataFrame([
        {"timestamp": r.timestamp, "energy_kwh": r.energy_kwh}
        for r in rows
    ])
    df["timestamp"] = pd.to_datetime(df["timestamp"])
    df["date"] = df["timestamp"].dt.date
    daily = df.groupby("date")["energy_kwh"].sum().reset_index()
    daily.columns = ["date", "total_kwh"]
    daily["date"] = pd.to_datetime(daily["date"])
    return forecast_next_7days(daily, tariff_rate=current_user.tariff_rate)


@router.get("/schedule-profile")
def schedule_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Expected vs actual per schedule × hour."""
    from app.db.models import SensorReading
    since = datetime.utcnow() - timedelta(days=14)
    rows = (
        db.query(SensorReading)
        .filter(SensorReading.user_id == current_user.id, SensorReading.timestamp >= since)
        .all()
    )
    if not rows:
        return []
    df = pd.DataFrame([
        {"schedule": r.schedule, "hour": r.hour, "power": r.power, "timestamp": r.timestamp}
        for r in rows
    ])
    # Expected = historical mean for schedule×hour (all data except last 24h)
    cutoff = datetime.utcnow() - timedelta(hours=24)
    historical = df[df["timestamp"] < cutoff]
    recent = df[df["timestamp"] >= cutoff]
    if historical.empty or recent.empty:
        return []

    baseline = historical.groupby(["schedule", "hour"])["power"].mean().reset_index()
    baseline.columns = ["schedule", "hour", "expected_power"]

    actual = recent.groupby(["schedule", "hour"])["power"].mean().reset_index()
    actual.columns = ["schedule", "hour", "actual_power"]

    merged = baseline.merge(actual, on=["schedule", "hour"], how="left").fillna(0)
    result = []
    for _, row in merged.iterrows():
        deviation = (
            ((row["actual_power"] - row["expected_power"]) / row["expected_power"]) * 100
            if row["expected_power"] > 0 else 0
        )
        result.append({
            "schedule": row["schedule"],
            "hour": int(row["hour"]),
            "expected_power": round(row["expected_power"], 2),
            "actual_power": round(row["actual_power"], 2),
            "deviation_pct": round(deviation, 2),
        })
    return result
