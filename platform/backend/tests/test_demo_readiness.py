import unittest
from datetime import datetime, timedelta
from types import SimpleNamespace

import pandas as pd
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.api.routes.readings import _get_expected_power
from app.db.models import Base, SensorReading, SimulationSession, User
from app.db.seed import _generate_reading, _migrate_seeded_demo_data
from app.ml.detector import engineer_features
from app.simulation.engine import SimulationEngine


class DemoReadinessTests(unittest.TestCase):
    def test_seed_energy_matches_15_minute_reading_interval(self):
        device = SimpleNamespace(
            rated_power=1000.0,
            schedule_start="00:00",
            schedule_end="23:59",
        )
        reading = _generate_reading(
            device,
            datetime(2026, 1, 1, 12, 0),
        )

        expected_kwh = round(reading["power"] / 1000 * 0.25, 6)
        self.assertEqual(reading["energy_kwh"], expected_kwh)

    def test_seed_energy_migration_preserves_non_seed_readings(self):
        engine = create_engine("sqlite:///:memory:")
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        db = sessionmaker(bind=engine)()
        self.addCleanup(db.close)

        user = User(
            email="demo@example.com",
            username="demo",
            hashed_password="hash",
        )
        db.add(user)
        db.flush()
        old_seed_timestamp = datetime.utcnow() - timedelta(days=3)
        live_timestamp = datetime.utcnow()
        db.add(SimulationSession(
            user_id=user.id,
            session_id="historical",
            scenario="historical_seed",
            started_at=old_seed_timestamp,
        ))
        db.add_all([
            SensorReading(
                user_id=user.id,
                session_id="historical",
                timestamp=old_seed_timestamp,
                voltage=220,
                current=1,
                power=1000,
                apparent_power=1000,
                power_factor=1,
                energy_kwh=1 / 60,
            ),
            SensorReading(
                user_id=user.id,
                session_id="live",
                timestamp=live_timestamp,
                voltage=220,
                current=1,
                power=1000,
                apparent_power=1000,
                power_factor=1,
                energy_kwh=0.5,
            ),
        ])
        db.commit()

        _migrate_seeded_demo_data(db)

        readings = {
            reading.session_id: reading
            for reading in db.query(SensorReading).all()
        }
        self.assertEqual(readings["historical"].energy_kwh, 0.25)
        self.assertEqual(readings["live"].energy_kwh, 0.5)
        self.assertGreater(readings["historical"].timestamp, old_seed_timestamp)
        self.assertEqual(readings["live"].timestamp, live_timestamp)
        migrated_session = db.query(SimulationSession).filter_by(
            session_id="historical"
        ).one()
        self.assertEqual(migrated_session.scenario, "historical_seed_current_v3")

    def test_expected_power_baseline_excludes_current_reading(self):
        engine = create_engine("sqlite:///:memory:")
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        db = sessionmaker(bind=engine)()
        self.addCleanup(db.close)

        user = User(
            email="baseline@example.com",
            username="baseline",
            hashed_password="hash",
        )
        db.add(user)
        db.flush()
        earlier = SensorReading(
            user_id=user.id,
            voltage=220,
            current=1,
            power=100,
            apparent_power=100,
            power_factor=1,
            schedule="Morning",
            hour=8,
        )
        current = SensorReading(
            user_id=user.id,
            voltage=220,
            current=10,
            power=1000,
            apparent_power=1000,
            power_factor=1,
            schedule="Morning",
            hour=8,
        )
        db.add_all([earlier, current])
        db.commit()
        db.refresh(current)

        expected = _get_expected_power(
            db, user.id, None, "Morning", 8,
            exclude_reading_id=current.id,
        )

        self.assertEqual(expected, 100.0)

    def test_engineered_rolling_statistics_are_per_device(self):
        start = datetime(2026, 1, 1)
        frame = pd.DataFrame([
            {"timestamp": start, "device_id": 1, "schedule": "Day", "hour": 8, "power": 10.0},
            {"timestamp": start, "device_id": 2, "schedule": "Day", "hour": 8, "power": 100.0},
            {"timestamp": start + timedelta(minutes=15), "device_id": 1, "schedule": "Day", "hour": 8, "power": 20.0},
        ])

        features = engineer_features(frame)

        self.assertEqual(features.loc[2, "rolling_mean_power"], 15.0)

    def test_evaluation_baseline_uses_training_rows_only(self):
        start = datetime(2026, 1, 1)
        training = pd.DataFrame([
            {"timestamp": start, "device_id": 1, "schedule": "Day", "hour": 8, "power": 100.0},
            {"timestamp": start + timedelta(minutes=15), "device_id": 1, "schedule": "Day", "hour": 8, "power": 120.0},
        ])
        evaluation = pd.DataFrame([
            {"timestamp": start + timedelta(minutes=30), "device_id": 1, "schedule": "Day", "hour": 8, "power": 1000.0},
        ])

        features = engineer_features(evaluation, reference_df=training)

        self.assertEqual(features.loc[0, "expected_power"], 110.0)
        self.assertEqual(features.loc[0, "deviation_from_mean"], 890.0)

    def test_registering_simulation_callback_twice_is_idempotent(self):
        engine = SimulationEngine()

        async def callback(_reading):
            return None

        engine.add_callback(callback)
        engine.add_callback(callback)

        self.assertEqual(engine._callbacks, [callback])


if __name__ == "__main__":
    unittest.main()
