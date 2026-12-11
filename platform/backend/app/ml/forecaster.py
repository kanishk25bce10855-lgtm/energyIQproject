"""
Simple consumption forecaster using seasonal decomposition + linear trend.
Uses only numpy/pandas — no extra dependencies.
"""
from __future__ import annotations
import numpy as np
import pandas as pd
from typing import List, Dict


def forecast_next_24h(hourly_df: pd.DataFrame, tariff_rate: float = 11.5) -> List[Dict]:
    """
    Forecast next 24 hourly power readings.

    hourly_df must contain columns: timestamp, power (mean per hour).
    Returns a list of 24 dicts with: hour, forecasted_power, forecasted_kwh,
    forecasted_cost, lower_bound, upper_bound.
    """
    if hourly_df.empty or len(hourly_df) < 24:
        return []

    series = hourly_df.set_index("timestamp")["power"].sort_index()

    # Build a 24-h average profile from last 7 days if available
    last_7 = series.last("7D") if len(series) >= 7 * 24 else series
    hourly_profile = last_7.groupby(last_7.index.hour).mean()

    # Simple linear trend from last 48 h
    recent = series.tail(48).values
    if len(recent) < 2:
        trend = 0.0
    else:
        x = np.arange(len(recent))
        coeffs = np.polyfit(x, recent, 1)
        trend = coeffs[0]  # W per hour

    results = []
    last_ts = series.index[-1]
    for h in range(24):
        future_h = (last_ts + pd.Timedelta(hours=h + 1))
        hour_of_day = future_h.hour
        base = hourly_profile.get(hour_of_day, series.mean())
        forecast_w = max(0.0, base + trend * (h + 1))
        # 90 % prediction interval using rolling std
        std = last_7.groupby(last_7.index.hour).std().get(hour_of_day, series.std())
        std = std if not np.isnan(std) else series.std()

        results.append({
            "timestamp": future_h.isoformat(),
            "hour": hour_of_day,
            "forecasted_power": round(forecast_w, 2),
            "forecasted_kwh": round(forecast_w / 1000, 4),
            "forecasted_cost": round((forecast_w / 1000) * tariff_rate, 4),
            "lower_bound": round(max(0.0, forecast_w - 1.645 * std), 2),
            "upper_bound": round(forecast_w + 1.645 * std, 2),
        })

    return results


def forecast_next_7days(daily_df: pd.DataFrame, tariff_rate: float = 11.5) -> List[Dict]:
    """Forecast daily totals for the next 7 days."""
    if daily_df.empty or len(daily_df) < 7:
        return []

    series = daily_df.set_index("date")["total_kwh"].sort_index()
    values = series.values
    x = np.arange(len(values))
    coeffs = np.polyfit(x, values, 1)
    std = np.std(values)

    results = []
    last_date = series.index[-1]
    for d in range(7):
        future_date = last_date + pd.Timedelta(days=d + 1)
        forecast_kwh = max(0.0, np.polyval(coeffs, len(values) + d))
        results.append({
            "date": future_date.strftime("%Y-%m-%d"),
            "day_name": future_date.strftime("%A"),
            "forecasted_kwh": round(forecast_kwh, 3),
            "forecasted_cost": round(forecast_kwh * tariff_rate, 2),
            "lower_bound": round(max(0.0, forecast_kwh - 1.645 * std), 3),
            "upper_bound": round(forecast_kwh + 1.645 * std, 3),
        })

    return results
