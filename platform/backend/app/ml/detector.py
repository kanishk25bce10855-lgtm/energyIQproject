"""
Anomaly Detection Engine
Implements three detection approaches and a hybrid majority-vote system.
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from dataclasses import dataclass, field
from typing import Optional

try:
    from sklearn.ensemble import IsolationForest
    from sklearn.preprocessing import StandardScaler
    from sklearn.model_selection import train_test_split
    from sklearn.metrics import (
        accuracy_score, precision_score, recall_score,
        f1_score, confusion_matrix
    )
    SKLEARN_AVAILABLE = True
except ImportError:
    SKLEARN_AVAILABLE = False
    IsolationForest = None
    StandardScaler = None
    train_test_split = None


# ─────────────────────────────────────────────────────────────────
# Data structures
# ─────────────────────────────────────────────────────────────────

@dataclass
class DetectionResult:
    rule_anomaly: bool
    zscore_anomaly: bool
    isolation_anomaly: bool
    hybrid_anomaly: bool
    votes: int
    z_score: float
    isolation_score: float
    deviation_pct: float
    expected_power: float
    severity: str
    detection_method: str
    rule_triggered: Optional[str]
    explanation: str
    suggested_action: str


@dataclass
class ModelEvaluation:
    accuracy: float
    precision: float
    recall: float
    f1: float
    false_positive_rate: float
    confusion_matrix: list
    training_samples: int
    test_samples: int


# ─────────────────────────────────────────────────────────────────
# Feature engineering
# ─────────────────────────────────────────────────────────────────

FEATURE_COLS = [
    "power", "voltage", "current", "power_factor",
    "hour", "day_of_week", "is_weekend",
    "rolling_mean_power", "rolling_std_power", "deviation_from_mean",
]


def engineer_features(
    df: pd.DataFrame, reference_df: Optional[pd.DataFrame] = None
) -> pd.DataFrame:
    """Add rolling features and baselines learned only from reference_df."""
    df = df.copy()
    df = df.sort_values("timestamp").reset_index(drop=True)

    # Keep each device's time window separate.
    by_device = df.groupby("device_id", sort=False)["power"]
    df["rolling_mean_power"] = by_device.transform(
        lambda values: values.rolling(window=12, min_periods=1).mean()
    )
    df["rolling_std_power"] = by_device.transform(
        lambda values: values.rolling(window=12, min_periods=1).std().fillna(0)
    )

    reference = reference_df if reference_df is not None else df
    group_mean = reference.groupby(["device_id", "schedule"])["power"].mean()
    df = df.join(group_mean.rename("group_mean"), on=["device_id", "schedule"])

    expected_power = reference.groupby(
        ["device_id", "schedule", "hour"]
    )["power"].mean()
    df = df.join(
        expected_power.rename("expected_power"),
        on=["device_id", "schedule", "hour"],
    )
    fallback_power = float(reference["power"].mean()) if not reference.empty else 0.0
    df["group_mean"] = df["group_mean"].fillna(fallback_power)
    df["expected_power"] = df["expected_power"].fillna(fallback_power)
    df["deviation_from_mean"] = df["power"] - df["group_mean"]

    group_std = reference.groupby(
        ["device_id", "schedule", "hour"]
    )["power"].std()
    df = df.join(group_std.rename("group_std"), on=["device_id", "schedule", "hour"])
    df["group_std"] = df["group_std"].fillna(0)
    df["deviation_pct"] = np.where(
        df["expected_power"] != 0,
        ((df["power"] - df["expected_power"]) / df["expected_power"]) * 100,
        0.0,
    )
    df["z_score"] = (
        (df["power"] - df["expected_power"])
        / df["group_std"].replace(0, np.nan)
    ).replace([np.inf, -np.inf], np.nan).fillna(0)

    return df


# ─────────────────────────────────────────────────────────────────
# Detection engine
# ─────────────────────────────────────────────────────────────────

class AnomalyDetector:
    """
    Wraps rule-based, z-score, and Isolation Forest detectors with a
    hybrid majority-vote combiner.
    """

    def __init__(
        self,
        zscore_threshold: float = 3.0,
        spike_multiplier: float = 1.5,
        contamination: float = 0.05,
        hybrid_vote_threshold: int = 2,
    ):
        self.zscore_threshold = zscore_threshold
        self.spike_multiplier = spike_multiplier
        self.contamination = contamination
        self.hybrid_vote_threshold = hybrid_vote_threshold
        self._iso_model: Optional[IsolationForest] = None
        self._scaler: Optional[StandardScaler] = None
        self._is_trained = False

    # ── Training ──────────────────────────────────────────────────

    def train(self, df: pd.DataFrame) -> ModelEvaluation:
        """
        Train Isolation Forest on a chronological training split.
        Returns evaluation metrics computed on a held-out 20 % test split.
        Test baselines use training data only; test rolling features use only
        observations available up to each timestamp.
        """
        if not SKLEARN_AVAILABLE:
            print("WARNING: scikit-learn not installed. Skipping model training.")
            return ModelEvaluation(
                accuracy=0.0, precision=0.0, recall=0.0, f1=0.0,
                false_positive_rate=0.0, confusion_matrix=[[0, 0], [0, 0]],
                training_samples=0, test_samples=0,
            )

        df = df.sort_values("timestamp").reset_index(drop=True)
        train_raw, test_raw = train_test_split(
            df, test_size=0.2, random_state=42, shuffle=False
        )
        train_raw = train_raw.reset_index(drop=True)
        test_raw = test_raw.reset_index(drop=True)

        train_df = engineer_features(train_raw)
        test_context = pd.concat([train_raw, test_raw], ignore_index=True)
        test_df = engineer_features(
            test_context, reference_df=train_raw
        ).iloc[len(train_raw):].reset_index(drop=True)
        train_df = train_df.dropna(subset=FEATURE_COLS)
        test_df = test_df.dropna(subset=FEATURE_COLS)

        X_train = train_df[FEATURE_COLS].values
        X_test = test_df[FEATURE_COLS].values

        self._scaler = StandardScaler()
        X_train_scaled = self._scaler.fit_transform(X_train)
        X_test_scaled = self._scaler.transform(X_test)

        self._iso_model = IsolationForest(
            n_estimators=200,
            contamination=self.contamination,
            random_state=42,
            n_jobs=-1,
        )
        self._iso_model.fit(X_train_scaled)
        self._is_trained = True

        # Evaluate on test set using all three methods
        pred_iso = (self._iso_model.predict(X_test_scaled) == -1).astype(int)

        z_scores = test_df["z_score"].fillna(0).values
        pred_z = (np.abs(z_scores) > self.zscore_threshold).astype(int)

        expected = test_df["expected_power"].fillna(test_df["power"]).values
        pred_rule = (test_df["power"].values > expected * self.spike_multiplier).astype(int)

        votes = pred_rule + pred_z + pred_iso
        y_pred = (votes >= self.hybrid_vote_threshold).astype(int)

        if "label" in test_df.columns:
            y_true = test_df["label"].fillna(0).astype(int).values
        else:
            # No ground-truth labels — cannot evaluate
            return ModelEvaluation(
                accuracy=0.0, precision=0.0, recall=0.0, f1=0.0,
                false_positive_rate=0.0, confusion_matrix=[[0, 0], [0, 0]],
                training_samples=len(train_df), test_samples=len(test_df),
            )

        cm = confusion_matrix(y_true, y_pred, labels=[0, 1])
        tn, fp, fn, tp = cm.ravel() if cm.shape == (2, 2) else (0, 0, 0, 0)
        fpr = fp / (fp + tn) if (fp + tn) > 0 else 0.0

        return ModelEvaluation(
            accuracy=round(accuracy_score(y_true, y_pred), 4),
            precision=round(precision_score(y_true, y_pred, zero_division=0), 4),
            recall=round(recall_score(y_true, y_pred, zero_division=0), 4),
            f1=round(f1_score(y_true, y_pred, zero_division=0), 4),
            false_positive_rate=round(fpr, 4),
            confusion_matrix=cm.tolist(),
            training_samples=len(train_df),
            test_samples=len(test_df),
        )

    # ── Single-reading inference ──────────────────────────────────

    def detect(
        self,
        power: float,
        voltage: float,
        current: float,
        power_factor: float,
        hour: int,
        day_of_week: int,
        is_weekend: bool,
        expected_power: float,
        rolling_mean: float,
        rolling_std: float,
        z_score: float,
        schedule: str = "Weekday",
        device_name: str = "Unknown",
    ) -> DetectionResult:

        deviation_pct = (
            ((power - expected_power) / expected_power) * 100
            if expected_power > 0 else 0.0
        )
        deviation_from_mean = power - rolling_mean

        # 1. Rule-based
        rule_anomaly = False
        rule_triggered = None

        if power > expected_power * self.spike_multiplier:
            rule_anomaly = True
            rule_triggered = "power_spike"
        elif is_weekend and hour in range(1, 5) and power > expected_power * 1.3:
            rule_anomaly = True
            rule_triggered = "unexpected_night_load"
        elif power > 0 and expected_power < 5 and power > 50:
            rule_anomaly = True
            rule_triggered = "operation_outside_schedule"

        # 2. Z-score
        zscore_anomaly = abs(z_score) > self.zscore_threshold

        # 3. Isolation Forest
        iso_anomaly = False
        iso_score = 0.0
        if SKLEARN_AVAILABLE and self._is_trained and self._iso_model and self._scaler:
            features = np.array([[
                power, voltage, current, power_factor,
                hour, day_of_week, int(is_weekend),
                rolling_mean, rolling_std, deviation_from_mean,
            ]])
            scaled = self._scaler.transform(features)
            iso_pred = self._iso_model.predict(scaled)
            iso_score_raw = self._iso_model.score_samples(scaled)
            iso_anomaly = iso_pred[0] == -1
            iso_score = float(iso_score_raw[0])

        # 4. Hybrid vote
        votes = int(rule_anomaly) + int(zscore_anomaly) + int(iso_anomaly)
        hybrid_anomaly = votes >= self.hybrid_vote_threshold

        # Severity
        if abs(deviation_pct) > 100 or abs(z_score) > 5:
            severity = "critical"
        elif abs(deviation_pct) > 60 or abs(z_score) > 4:
            severity = "high"
        elif abs(deviation_pct) > 30 or abs(z_score) > 3:
            severity = "medium"
        else:
            severity = "low"

        # Detection method label
        methods = []
        if rule_anomaly:
            methods.append("rule")
        if zscore_anomaly:
            methods.append("zscore")
        if iso_anomaly:
            methods.append("isolation")
        detection_method = "+".join(methods) if methods else "none"

        # Explanation
        explanation = _build_explanation(
            power=power,
            expected_power=expected_power,
            deviation_pct=deviation_pct,
            z_score=z_score,
            rule_triggered=rule_triggered,
            iso_anomaly=iso_anomaly,
            schedule=schedule,
            device_name=device_name,
            hour=hour,
        )

        suggested_action = _build_suggestion(rule_triggered, severity, device_name)

        return DetectionResult(
            rule_anomaly=rule_anomaly,
            zscore_anomaly=zscore_anomaly,
            isolation_anomaly=iso_anomaly,
            hybrid_anomaly=hybrid_anomaly,
            votes=votes,
            z_score=round(z_score, 4),
            isolation_score=round(iso_score, 6),
            deviation_pct=round(deviation_pct, 2),
            expected_power=round(expected_power, 2),
            severity=severity,
            detection_method=detection_method,
            rule_triggered=rule_triggered,
            explanation=explanation,
            suggested_action=suggested_action,
        )


# ─────────────────────────────────────────────────────────────────
# Explanation helpers
# ─────────────────────────────────────────────────────────────────

def _build_explanation(
    power: float, expected_power: float, deviation_pct: float,
    z_score: float, rule_triggered: Optional[str], iso_anomaly: bool,
    schedule: str, device_name: str, hour: int,
) -> str:
    parts = []
    if rule_triggered == "power_spike":
        parts.append(
            f"{device_name} is drawing {power:.1f} W, which is "
            f"{deviation_pct:.1f} % above its expected {expected_power:.1f} W "
            f"during {schedule} at {hour:02d}:00."
        )
    elif rule_triggered == "unexpected_night_load":
        parts.append(
            f"{device_name} shows significant consumption ({power:.1f} W) "
            f"at {hour:02d}:00, outside its normal operating window."
        )
    elif rule_triggered == "operation_outside_schedule":
        parts.append(
            f"{device_name} is active ({power:.1f} W) when it should be in standby."
        )
    else:
        parts.append(
            f"{device_name} reading of {power:.1f} W deviates "
            f"{deviation_pct:+.1f} % from the expected {expected_power:.1f} W baseline."
        )

    if abs(z_score) > 3:
        parts.append(
            f"The z-score of {z_score:.2f} indicates this reading is "
            f"{abs(z_score):.1f} standard deviations from the group mean."
        )

    if iso_anomaly:
        parts.append(
            "The Isolation Forest model scored this reading as anomalous based on "
            "its combination of power, time, and historical pattern features."
        )

    return " ".join(parts)


def _build_suggestion(
    rule_triggered: Optional[str], severity: str, device_name: str
) -> str:
    if rule_triggered == "power_spike":
        return (
            f"Inspect {device_name} for faults or overloading. "
            "Check circuit connections and verify the device is operating within rated limits."
        )
    if rule_triggered == "unexpected_night_load":
        return (
            f"Verify that {device_name} is not unintentionally left running overnight. "
            "Consider configuring a smart plug schedule or timer."
        )
    if rule_triggered == "operation_outside_schedule":
        return (
            f"Ensure {device_name} is switched off when not in use. "
            "This may indicate a standby power draw issue."
        )
    if severity in ("critical", "high"):
        return (
            "Immediate inspection recommended. "
            "Review the device's consumption history and contact a qualified electrician if needed."
        )
    return (
        "Monitor this device over the next few readings. "
        "If the pattern continues, review operating schedules and load configuration."
    )


# ─────────────────────────────────────────────────────────────────
# Module-level shared instance (lazy-trained)
# ─────────────────────────────────────────────────────────────────

_detector: Optional[AnomalyDetector] = None


def get_detector() -> AnomalyDetector:
    global _detector
    if _detector is None:
        from app.core.config import settings
        _detector = AnomalyDetector(
            zscore_threshold=settings.ZSCORE_THRESHOLD,
            spike_multiplier=settings.RULE_SPIKE_MULTIPLIER,
            contamination=settings.ISOLATION_CONTAMINATION,
            hybrid_vote_threshold=settings.HYBRID_VOTE_THRESHOLD,
        )
    return _detector
