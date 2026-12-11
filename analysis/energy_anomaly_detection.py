
from pathlib import Path

import pandas as pd
import numpy as np
import matplotlib.pyplot as plt

from sklearn.ensemble import IsolationForest
from sklearn.metrics import (
    accuracy_score,
    precision_score,
    recall_score,
    f1_score,
    confusion_matrix
)

# 1. LOAD DATASET
project_dir = Path(__file__).resolve().parent
df = pd.read_csv(project_dir / "energy_data.csv")

required_columns = {"timestamp", "schedule", "power"}
missing = required_columns - set(df.columns)

if missing:
    raise ValueError(f"Missing required columns: {missing}")

df["timestamp"] = pd.to_datetime(df["timestamp"], errors="raise")
df["power"] = pd.to_numeric(df["power"], errors="raise")

df = df.dropna(subset=["timestamp", "schedule", "power"])
df = df.sort_values("timestamp").reset_index(drop=True)

if df.empty:
    raise ValueError("The dataset contains no valid readings.")

# 2. EXTRACT TIME FEATURES
df["hour"] = df["timestamp"].dt.hour
df["day_of_week"] = df["timestamp"].dt.dayofweek
df["is_weekend"] = (df["day_of_week"] >= 5).astype(int)

print("\nDATASET PREVIEW")
print(df.head())

print("\nPOWER STATISTICS")
print(df["power"].describe())

print("\nAVERAGE POWER BY SCHEDULE")
print(df.groupby("schedule")["power"].mean())

# 3. SCHEDULE-AWARE BASELINE
# Initial prototype: average power for each schedule and hour.
# Note: this baseline includes the evaluated observations.
df["expected_power"] = df.groupby(
    ["schedule", "hour"]
)["power"].transform("mean")

df["deviation"] = df["power"] - df["expected_power"]

df["relative_deviation"] = np.where(
    df["expected_power"] != 0,
    (df["deviation"] / df["expected_power"]) * 100,
    0
)

# 4. RULE-BASED DETECTION
df["rule_anomaly"] = (
    df["power"] > df["expected_power"] * 1.5
).astype(int)

# 5. Z-SCORE DETECTION
group_mean = df.groupby(
    ["schedule", "hour"]
)["power"].transform("mean")

group_std = df.groupby(
    ["schedule", "hour"]
)["power"].transform("std")

df["z_score"] = (
    (df["power"] - group_mean) / group_std.replace(0, np.nan)
).replace([np.inf, -np.inf], np.nan).fillna(0)

df["z_anomaly"] = (
    df["z_score"].abs() > 3
).astype(int)

# 6. ISOLATION FOREST
features = df[
    ["power", "hour", "day_of_week", "is_weekend"]
].astype(float)

model = IsolationForest(
    n_estimators=100,
    contamination=0.05,
    random_state=42
)

df["isolation_result"] = model.fit_predict(features)

df["isolation_anomaly"] = (
    df["isolation_result"] == -1
).astype(int)

# 7. HYBRID DETECTION: MAJORITY VOTE
df["votes"] = (
    df["rule_anomaly"]
    + df["z_anomaly"]
    + df["isolation_anomaly"]
)

df["hybrid_anomaly"] = (
    df["votes"] >= 2
).astype(int)

print("\nANOMALY COUNTS")
print("Rule-based:", df["rule_anomaly"].sum())
print("Z-score:", df["z_anomaly"].sum())
print("Isolation Forest:", df["isolation_anomaly"].sum())
print("Hybrid:", df["hybrid_anomaly"].sum())

# 8. DISPLAY DETECTED ANOMALIES
anomalies = df[df["hybrid_anomaly"] == 1]

print("\nDETECTED ANOMALIES")

if anomalies.empty:
    print("No anomalies detected.")
else:
    print(
        anomalies[
            [
                "timestamp",
                "schedule",
                "power",
                "expected_power",
                "deviation",
                "z_score",
                "votes"
            ]
        ].to_string(index=False)
    )

# 9. EVALUATION, IF LABELS ARE AVAILABLE
# label: 1 = actual anomaly, 0 = normal observation
if "label" in df.columns:
    y_true = pd.to_numeric(df["label"], errors="raise")
    y_pred = df["hybrid_anomaly"]

    print("\nHYBRID MODEL EVALUATION")
    print("Accuracy:", round(accuracy_score(y_true, y_pred), 4))
    print(
        "Precision:",
        round(precision_score(y_true, y_pred, zero_division=0), 4)
    )
    print(
        "Recall:",
        round(recall_score(y_true, y_pred, zero_division=0), 4)
    )
    print(
        "F1 Score:",
        round(f1_score(y_true, y_pred, zero_division=0), 4)
    )

    print("\nCONFUSION MATRIX")
    print(confusion_matrix(y_true, y_pred, labels=[0, 1]))

# 10. SAVE RESULTS
output_file = project_dir / "anomaly_detection_results.csv"

df.to_csv(output_file, index=False)
print(f"\nResults saved to {output_file}")

# 11. GRAPH 1: ACTUAL VS EXPECTED POWER
plt.figure(figsize=(12, 6))

plt.plot(
    df["timestamp"],
    df["power"],
    label="Actual Power"
)

plt.plot(
    df["timestamp"],
    df["expected_power"],
    label="Expected Power"
)

plt.xlabel("Time")
plt.ylabel("Power (kW)")
plt.title("Actual vs Expected Energy Consumption")
plt.legend()
plt.xticks(rotation=45)
plt.tight_layout()
plt.show()

# 12. GRAPH 2: NORMAL VS ANOMALOUS READINGS
plt.figure(figsize=(12, 6))

normal = df[df["hybrid_anomaly"] == 0]
anomaly = df[df["hybrid_anomaly"] == 1]

plt.scatter(
    normal["timestamp"],
    normal["power"],
    label="Normal"
)

plt.scatter(
    anomaly["timestamp"],
    anomaly["power"],
    label="Anomaly"
)

plt.xlabel("Time")
plt.ylabel("Power (kW)")
plt.title("Energy Consumption Anomaly Detection")
plt.legend()
plt.xticks(rotation=45)
plt.tight_layout()
plt.show()

print("\nBoth graphs completed.")
