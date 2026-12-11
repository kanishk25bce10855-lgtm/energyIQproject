from sqlalchemy import (
    Column, Integer, Float, String, Boolean,
    DateTime, ForeignKey, Text, JSON
)
from sqlalchemy.orm import relationship, declarative_base
from datetime import datetime

Base = declarative_base()


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    username = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    full_name = Column(String, default="")
    role = Column(String, default="user")
    tariff_rate = Column(Float, default=11.5)
    tariff_currency = Column(String, default="PHP")
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    devices = relationship("Device", back_populates="owner")
    readings = relationship("SensorReading", back_populates="user")
    anomalies = relationship("Anomaly", back_populates="user")


class Device(Base):
    __tablename__ = "devices"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    name = Column(String, nullable=False)
    category = Column(String, nullable=False)
    rated_power = Column(Float, nullable=False)       # Watts
    rated_voltage = Column(Float, default=220.0)      # Volts
    location = Column(String, default="General")
    is_active = Column(Boolean, default=True)
    is_simulated = Column(Boolean, default=True)
    schedule_start = Column(String, default="06:00")
    schedule_end = Column(String, default="22:00")
    priority = Column(String, default="medium")       # low / medium / high
    created_at = Column(DateTime, default=datetime.utcnow)

    owner = relationship("User", back_populates="devices")
    readings = relationship("SensorReading", back_populates="device")
    anomalies = relationship("Anomaly", back_populates="device")


class SensorReading(Base):
    __tablename__ = "sensor_readings"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    device_id = Column(Integer, ForeignKey("devices.id"), nullable=True)
    timestamp = Column(DateTime, default=datetime.utcnow, index=True)

    # Electrical measurements
    voltage = Column(Float, nullable=False)           # V
    current = Column(Float, nullable=False)           # A
    power = Column(Float, nullable=False)             # W
    apparent_power = Column(Float, nullable=False)    # VA
    power_factor = Column(Float, nullable=False)      # 0-1
    frequency = Column(Float, default=60.0)           # Hz
    energy_kwh = Column(Float, default=0.0)           # kWh cumulative

    # Context
    schedule = Column(String, default="Weekday")
    hour = Column(Integer, default=0)
    day_of_week = Column(Integer, default=0)
    is_weekend = Column(Boolean, default=False)

    # Source
    data_source = Column(String, default="simulation")  # simulation / hardware
    session_id = Column(String, nullable=True)

    # Ground truth for evaluation
    label = Column(Integer, default=0)  # 0 = normal, 1 = anomaly

    user = relationship("User", back_populates="readings")
    device = relationship("Device", back_populates="readings")


class Anomaly(Base):
    __tablename__ = "anomalies"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    device_id = Column(Integer, ForeignKey("devices.id"), nullable=True)
    reading_id = Column(Integer, ForeignKey("sensor_readings.id"), nullable=True)
    timestamp = Column(DateTime, default=datetime.utcnow, index=True)

    observed_power = Column(Float, nullable=False)
    expected_power = Column(Float, nullable=False)
    deviation_pct = Column(Float, nullable=False)
    z_score = Column(Float, default=0.0)
    anomaly_score = Column(Float, default=0.0)   # isolation forest score

    severity = Column(String, default="medium")   # low / medium / high / critical
    detection_method = Column(String, nullable=False)  # rule / zscore / isolation / hybrid
    rule_triggered = Column(String, nullable=True)
    votes = Column(Integer, default=0)

    explanation = Column(Text, nullable=True)
    suggested_action = Column(Text, nullable=True)

    is_acknowledged = Column(Boolean, default=False)
    acknowledged_at = Column(DateTime, nullable=True)

    user = relationship("User", back_populates="anomalies")
    device = relationship("Device", back_populates="anomalies")


class EnergyReport(Base):
    __tablename__ = "energy_reports"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    report_type = Column(String, nullable=False)  # daily / weekly / monthly
    period_start = Column(DateTime, nullable=False)
    period_end = Column(DateTime, nullable=False)
    total_kwh = Column(Float, default=0.0)
    total_cost = Column(Float, default=0.0)
    peak_power = Column(Float, default=0.0)
    avg_power = Column(Float, default=0.0)
    anomaly_count = Column(Integer, default=0)
    efficiency_score = Column(Float, default=0.0)
    report_data = Column(JSON, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class SimulationSession(Base):
    __tablename__ = "simulation_sessions"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    session_id = Column(String, unique=True, nullable=False)
    scenario = Column(String, default="normal")
    is_active = Column(Boolean, default=False)
    speed_multiplier = Column(Float, default=1.0)
    inject_anomalies = Column(Boolean, default=False)
    started_at = Column(DateTime, default=datetime.utcnow)
    ended_at = Column(DateTime, nullable=True)
    readings_generated = Column(Integer, default=0)


class ModelMetric(Base):
    __tablename__ = "model_metrics"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    model_type = Column(String, nullable=False)
    trained_at = Column(DateTime, default=datetime.utcnow)
    accuracy = Column(Float, nullable=True)
    precision = Column(Float, nullable=True)
    recall = Column(Float, nullable=True)
    f1_score = Column(Float, nullable=True)
    false_positive_rate = Column(Float, nullable=True)
    confusion_matrix = Column(JSON, nullable=True)
    training_samples = Column(Integer, default=0)
    test_samples = Column(Integer, default=0)
    feature_importance = Column(JSON, nullable=True)
    is_active = Column(Boolean, default=True)


class Recommendation(Base):
    __tablename__ = "recommendations"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    device_id = Column(Integer, ForeignKey("devices.id"), nullable=True)
    title = Column(String, nullable=False)
    description = Column(Text, nullable=False)
    category = Column(String, default="efficiency")
    priority = Column(String, default="medium")
    estimated_savings_kwh = Column(Float, default=0.0)
    estimated_savings_cost = Column(Float, default=0.0)
    supporting_data = Column(JSON, nullable=True)
    is_dismissed = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)
