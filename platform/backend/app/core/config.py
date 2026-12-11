import os
import secrets


class Settings:
    APP_NAME: str = "EnergyIQ Platform"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = True

    # Security
    SECRET_KEY: str = os.environ.get("SECRET_KEY", secrets.token_urlsafe(32))
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24

    # Database
    DATABASE_URL: str = os.environ.get("DATABASE_URL", "sqlite:///./energyiq.db")

    # CORS
    ALLOWED_ORIGINS: list = [
        "http://localhost:5173",
        "http://localhost:3000",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:3000",
    ]

    # Electricity tariff
    DEFAULT_TARIFF_RATE: float = 11.5
    TARIFF_CURRENCY: str = "PHP"

    # Anomaly detection
    ZSCORE_THRESHOLD: float = float(os.environ.get("ZSCORE_THRESHOLD", "3.0"))
    RULE_SPIKE_MULTIPLIER: float = float(os.environ.get("RULE_SPIKE_MULTIPLIER", "1.5"))
    ISOLATION_CONTAMINATION: float = float(os.environ.get("ISOLATION_CONTAMINATION", "0.05"))
    HYBRID_VOTE_THRESHOLD: int = int(os.environ.get("HYBRID_VOTE_THRESHOLD", "2"))

    # Simulation
    SIMULATION_INTERVAL_SECONDS: float = float(os.environ.get("SIMULATION_INTERVAL_SECONDS", "2.0"))


settings = Settings()
