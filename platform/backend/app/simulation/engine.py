"""
Real-time simulation engine.
Generates realistic sensor readings for the app's simulation-specific
persistence and anomaly-detection pipeline.
"""
from __future__ import annotations

import asyncio
import logging
import math
import random
import uuid
from datetime import datetime
from typing import Dict, List, Optional, Callable

from app.core.config import settings

logger = logging.getLogger(__name__)


SCENARIOS = {
    "normal": {
        "description": "Normal household operation",
        "spike_probability": 0.01,
        "night_load_probability": 0.02,
        "low_power_probability": 0.02,
    },
    "high_load": {
        "description": "High-load scenario (summer peak)",
        "spike_probability": 0.08,
        "night_load_probability": 0.03,
        "low_power_probability": 0.01,
    },
    "fault_simulation": {
        "description": "Fault injection scenario",
        "spike_probability": 0.15,
        "night_load_probability": 0.10,
        "low_power_probability": 0.10,
    },
    "night_audit": {
        "description": "Night-time audit (unexpected loads)",
        "spike_probability": 0.02,
        "night_load_probability": 0.20,
        "low_power_probability": 0.01,
    },
}


class SimulationEngine:
    def __init__(self):
        self._running = False
        self._session_id: Optional[str] = None
        self._scenario: str = "normal"
        self._speed: float = 1.0
        self._active_devices: List[Dict] = []
        self._callbacks: List[Callable] = []
        self._task: Optional[asyncio.Task] = None
        self._readings_count = 0
        self._cumulative_energy: Dict[int, float] = {}  # device_id -> kWh

    @property
    def is_running(self):
        return self._running

    @property
    def session_id(self):
        return self._session_id

    @property
    def readings_count(self):
        return self._readings_count

    def set_devices(self, devices: List[Dict]):
        self._active_devices = devices
        for d in devices:
            if d["id"] not in self._cumulative_energy:
                self._cumulative_energy[d["id"]] = 0.0

    def add_callback(self, cb: Callable):
        if cb not in self._callbacks:
            self._callbacks.append(cb)

    def remove_callback(self, cb: Callable):
        if cb in self._callbacks:
            self._callbacks.remove(cb)

    async def start(self, scenario: str = "normal", speed: float = 1.0):
        if self._running:
            return self._session_id

        self._scenario = scenario if scenario in SCENARIOS else "normal"
        self._speed = max(0.1, min(10.0, speed))
        self._session_id = str(uuid.uuid4())
        self._running = True
        self._readings_count = 0
        self._task = asyncio.create_task(self._loop())
        return self._session_id

    async def stop(self):
        self._running = False
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
        self._task = None

    async def _loop(self):
        interval = settings.SIMULATION_INTERVAL_SECONDS / self._speed
        while self._running:
            try:
                readings = self._generate_all()
                for reading in readings:
                    for cb in self._callbacks:
                        try:
                            await cb(reading)
                        except Exception:
                            logger.exception("Simulation reading callback failed")
                self._readings_count += len(readings)
                await asyncio.sleep(interval)
            except asyncio.CancelledError:
                break
            except Exception:
                logger.exception("Simulation loop failed; retrying")
                await asyncio.sleep(1.0)

    def _generate_all(self) -> List[Dict]:
        now = datetime.utcnow()
        scenario_cfg = SCENARIOS.get(self._scenario, SCENARIOS["normal"])
        readings = []

        for device in self._active_devices:
            reading = self._generate_reading(device, now, scenario_cfg)
            readings.append(reading)

        return readings

    def _generate_reading(self, device: Dict, dt: datetime, scenario: Dict) -> Dict:
        base_power = device.get("rated_power", 100.0)
        active = self._is_active(device, dt)

        inject_type = None
        label = 0

        rnd = random.random()
        if rnd < scenario["spike_probability"]:
            inject_type = "spike"
        elif rnd < scenario["spike_probability"] + scenario["night_load_probability"]:
            inject_type = "night_load"
        elif rnd < scenario["spike_probability"] + scenario["night_load_probability"] + scenario["low_power_probability"]:
            inject_type = "low"

        if not active:
            power = random.uniform(0.5, 5.0)
        else:
            noise = random.gauss(0, base_power * 0.05)
            hour_factor = 1.0 + 0.08 * math.sin((dt.hour - 14) * math.pi / 12)
            power = max(0.0, base_power * hour_factor + noise)

        if inject_type == "spike":
            power = base_power * random.uniform(1.6, 2.5)
            label = 1
        elif inject_type == "night_load" and not active:
            power = base_power * random.uniform(0.7, 1.1)
            label = 1
        elif inject_type == "low" and active:
            power = base_power * random.uniform(0.05, 0.3)
            label = 1

        voltage = max(210.0, min(230.0, random.gauss(220.0, 2.5)))
        current = power / voltage if voltage > 0 else 0.0
        pf = random.uniform(0.85, 0.99) if power > 10 else random.uniform(0.5, 0.75)
        apparent_power = power / pf if pf > 0 else power
        frequency = random.gauss(60.0, 0.1)

        # Accumulate energy (Wh → kWh for 2-second interval)
        interval_kwh = (power / 1000.0) * (settings.SIMULATION_INTERVAL_SECONDS / 3600.0)
        self._cumulative_energy[device["id"]] = (
            self._cumulative_energy.get(device["id"], 0.0) + interval_kwh
        )

        dow = dt.weekday()
        schedule = self._schedule_label(dt)

        return {
            "device_id": device["id"],
            "device_name": device.get("name", "Unknown"),
            "timestamp": dt.isoformat(),
            "voltage": round(voltage, 2),
            "current": round(current, 4),
            "power": round(power, 2),
            "apparent_power": round(apparent_power, 2),
            "power_factor": round(pf, 4),
            "frequency": round(frequency, 2),
            "energy_kwh": round(interval_kwh, 6),
            "cumulative_energy_kwh": round(self._cumulative_energy[device["id"]], 4),
            "schedule": schedule,
            "hour": dt.hour,
            "day_of_week": dow,
            "is_weekend": dow >= 5,
            "data_source": "simulation",
            "session_id": self._session_id,
            "label": label,
            "injected_anomaly_type": inject_type,
        }

    @staticmethod
    def _is_active(device: Dict, dt: datetime) -> bool:
        try:
            sh, sm = map(int, device.get("schedule_start", "00:00").split(":"))
            eh, em = map(int, device.get("schedule_end", "23:59").split(":"))
        except (ValueError, AttributeError):
            return True
        start = sh * 60 + sm
        end = eh * 60 + em
        cur = dt.hour * 60 + dt.minute
        if start <= end:
            return start <= cur <= end
        return cur >= start or cur <= end

    @staticmethod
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


# Module-level singleton
_engine: Optional[SimulationEngine] = None


def get_engine() -> SimulationEngine:
    global _engine
    if _engine is None:
        _engine = SimulationEngine()
    return _engine
