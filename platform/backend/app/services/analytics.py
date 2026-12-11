"""
Analytics service: aggregates sensor readings into dashboard metrics,
charts, reports, and recommendation data.
"""
from __future__ import annotations

from datetime import datetime, timedelta
from typing import Dict, List, Optional

import numpy as np
import pandas as pd
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.db.models import SensorReading, Device, Anomaly, Recommendation
from app.core.config import settings


# ─────────────────────────────────────────────────────────────────
# Helpers
# ─────────────────────────────────────────────────────────────────

def _readings_df(db: Session, user_id: int, hours: int = 24) -> pd.DataFrame:
    since = datetime.utcnow() - timedelta(hours=hours)
    rows = (
        db.query(SensorReading)
        .filter(SensorReading.user_id == user_id, SensorReading.timestamp >= since)
        .order_by(SensorReading.timestamp)
        .all()
    )
    if not rows:
        return pd.DataFrame()
    data = [
        {
            "id": r.id,
            "device_id": r.device_id,
            "timestamp": r.timestamp,
            "voltage": r.voltage,
            "current": r.current,
            "power": r.power,
            "apparent_power": r.apparent_power,
            "power_factor": r.power_factor,
            "frequency": r.frequency,
            "energy_kwh": r.energy_kwh,
            "schedule": r.schedule,
            "hour": r.hour,
            "day_of_week": r.day_of_week,
            "is_weekend": r.is_weekend,
            "data_source": r.data_source,
            "label": r.label,
        }
        for r in rows
    ]
    return pd.DataFrame(data)


# ─────────────────────────────────────────────────────────────────
# Dashboard summary
# ─────────────────────────────────────────────────────────────────

def get_dashboard_summary(db: Session, user_id: int, tariff_rate: float) -> Dict:
    df_24h = _readings_df(db, user_id, hours=24)
    df_today = _readings_df(db, user_id, hours=24)

    # Fallback empty
    if df_24h.empty:
        return _empty_summary()

    latest = df_24h.iloc[-1]
    total_power_latest = df_24h.groupby("timestamp")["power"].sum().iloc[-1] if not df_24h.empty else 0

    # Aggregate across all devices per timestamp
    ts_group = df_24h.groupby("timestamp")["power"].sum().reset_index()
    ts_group.columns = ["timestamp", "total_power"]

    energy_today_kwh = float(df_24h["energy_kwh"].sum())
    cost_today = energy_today_kwh * tariff_rate

    peak_power = float(ts_group["total_power"].max()) if not ts_group.empty else 0
    avg_power = float(ts_group["total_power"].mean()) if not ts_group.empty else 0

    # Anomaly count last 24h
    since_24h = datetime.utcnow() - timedelta(hours=24)
    anomaly_count = (
        db.query(Anomaly)
        .filter(Anomaly.user_id == user_id, Anomaly.timestamp >= since_24h)
        .count()
    )

    # Efficiency score (0–100)
    efficiency_score = _compute_efficiency_score(df_24h, anomaly_count, peak_power, avg_power)

    # 7-day trend
    df_7d = _readings_df(db, user_id, hours=24 * 7)
    weekly_kwh = float(df_7d["energy_kwh"].sum()) if not df_7d.empty else 0

    return {
        "current_power_w": round(total_power_latest, 2),
        "voltage_v": round(float(latest["voltage"]), 2),
        "current_a": round(float(latest["current"]), 4),
        "power_factor": round(float(latest["power_factor"]), 4),
        "frequency_hz": round(float(latest["frequency"]), 2),
        "energy_today_kwh": round(energy_today_kwh, 4),
        "cost_today": round(cost_today, 2),
        "peak_power_w": round(peak_power, 2),
        "avg_power_w": round(avg_power, 2),
        "anomaly_count_24h": anomaly_count,
        "efficiency_score": round(efficiency_score, 1),
        "weekly_kwh": round(weekly_kwh, 4),
        "weekly_cost": round(weekly_kwh * tariff_rate, 2),
        "data_source": str(latest.get("data_source", "simulation")),
    }


def _empty_summary() -> Dict:
    return {
        "current_power_w": 0,
        "voltage_v": 0,
        "current_a": 0,
        "power_factor": 0,
        "frequency_hz": 0,
        "energy_today_kwh": 0,
        "cost_today": 0,
        "peak_power_w": 0,
        "avg_power_w": 0,
        "anomaly_count_24h": 0,
        "efficiency_score": 0,
        "weekly_kwh": 0,
        "weekly_cost": 0,
        "data_source": "none",
    }


def _compute_efficiency_score(
    df: pd.DataFrame, anomaly_count: int, peak: float, avg: float
) -> float:
    score = 100.0
    # Penalise for anomalies
    score -= min(30, anomaly_count * 3)
    # Penalise for high peak-to-average ratio
    if avg > 0:
        par = peak / avg
        if par > 3:
            score -= 15
        elif par > 2:
            score -= 7
    # Penalise for low power factor
    pf_mean = df["power_factor"].mean() if not df.empty else 1.0
    if pf_mean < 0.8:
        score -= 20
    elif pf_mean < 0.9:
        score -= 10
    return max(0.0, min(100.0, score))


# ─────────────────────────────────────────────────────────────────
# Chart data
# ─────────────────────────────────────────────────────────────────

def get_power_timeseries(db: Session, user_id: int, hours: int = 24) -> List[Dict]:
    df = _readings_df(db, user_id, hours=hours)
    if df.empty:
        return []
    grouped = df.groupby("timestamp")["power"].sum().reset_index()
    grouped.columns = ["timestamp", "power"]
    grouped = grouped.sort_values("timestamp").tail(200)
    return [
        {"timestamp": row["timestamp"].isoformat(), "power": round(row["power"], 2)}
        for _, row in grouped.iterrows()
    ]


def get_hourly_distribution(db: Session, user_id: int, days: int = 7) -> List[Dict]:
    df = _readings_df(db, user_id, hours=days * 24)
    if df.empty:
        return []
    grouped = df.groupby("hour")["power"].mean().reset_index()
    return [
        {"hour": int(row["hour"]), "avg_power": round(row["power"], 2)}
        for _, row in grouped.iterrows()
    ]


def get_daily_consumption(db: Session, user_id: int, days: int = 30) -> List[Dict]:
    df = _readings_df(db, user_id, hours=days * 24)
    if df.empty:
        return []
    df["date"] = pd.to_datetime(df["timestamp"]).dt.date
    daily = df.groupby("date").agg(
        total_kwh=("energy_kwh", "sum"),
        avg_power=("power", "mean"),
        peak_power=("power", "max"),
    ).reset_index()
    return [
        {
            "date": str(row["date"]),
            "total_kwh": round(row["total_kwh"], 4),
            "avg_power": round(row["avg_power"], 2),
            "peak_power": round(row["peak_power"], 2),
        }
        for _, row in daily.iterrows()
    ]


def get_device_consumption(db: Session, user_id: int, hours: int = 24 * 7) -> List[Dict]:
    df = _readings_df(db, user_id, hours=hours)
    if df.empty:
        return []
    devices = {d.id: d for d in db.query(Device).filter(Device.user_id == user_id).all()}
    grouped = df.groupby("device_id").agg(
        total_kwh=("energy_kwh", "sum"),
        avg_power=("power", "mean"),
        latest_power=("power", "last"),
    ).reset_index()
    result = []
    for _, row in grouped.iterrows():
        dev = devices.get(int(row["device_id"]))
        if dev:
            result.append({
                "device_id": dev.id,
                "device_name": dev.name,
                "category": dev.category,
                "total_kwh": round(row["total_kwh"], 4),
                "avg_power": round(row["avg_power"], 2),
                "latest_power": round(row["latest_power"], 2),
            })
    return sorted(result, key=lambda x: x["total_kwh"], reverse=True)


# ─────────────────────────────────────────────────────────────────
# Recommendations engine
# ─────────────────────────────────────────────────────────────────

def generate_recommendations(
    db: Session, user_id: int, tariff_rate: float
) -> List[Dict]:
    df = _readings_df(db, user_id, hours=24 * 7)
    if df.empty:
        return []

    devices = {d.id: d for d in db.query(Device).filter(Device.user_id == user_id).all()}
    recs = []

    dev_stats = df.groupby("device_id").agg(
        total_kwh=("energy_kwh", "sum"),
        avg_power=("power", "mean"),
        night_kwh=("energy_kwh", lambda x: x[df.loc[x.index, "hour"].between(0, 5)].sum()),
    ).reset_index()

    for _, row in dev_stats.iterrows():
        dev = devices.get(int(row["device_id"]))
        if not dev:
            continue

        # High consumer relative to rated power
        if row["avg_power"] > dev.rated_power * 1.3:
            savings_kwh = (row["avg_power"] - dev.rated_power) / 1000 * 7 * 24
            recs.append({
                "device_id": dev.id,
                "device_name": dev.name,
                "title": f"{dev.name} consuming above rated power",
                "description": (
                    f"{dev.name} averaged {row['avg_power']:.1f} W over the past week, "
                    f"{((row['avg_power']/dev.rated_power)-1)*100:.1f}% above its rated "
                    f"{dev.rated_power:.0f} W. Inspect for faults or aging components."
                ),
                "category": "fault",
                "priority": "high",
                "estimated_savings_kwh": round(savings_kwh, 3),
                "estimated_savings_cost": round(savings_kwh * tariff_rate, 2),
            })

        # Unexpected night-time load
        if row["night_kwh"] > 0.05:
            recs.append({
                "device_id": dev.id,
                "device_name": dev.name,
                "title": f"{dev.name} drawing power at night",
                "description": (
                    f"{dev.name} consumed {row['night_kwh']:.3f} kWh between midnight and 6 AM "
                    f"over the past week. If unintentional, use a timer or smart plug to cut standby draw."
                ),
                "category": "schedule",
                "priority": "medium",
                "estimated_savings_kwh": round(row["night_kwh"], 3),
                "estimated_savings_cost": round(row["night_kwh"] * tariff_rate, 2),
            })

    return recs[:10]  # Top 10
