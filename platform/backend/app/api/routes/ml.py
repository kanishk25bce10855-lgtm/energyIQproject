"""
ML model management: training, evaluation, and status endpoints.
"""
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy.orm import Session
from datetime import datetime, timedelta
import pandas as pd

from app.db.database import get_db
from app.db.models import User, SensorReading, ModelMetric
from app.api.routes.auth import get_current_user
from app.ml.detector import get_detector, engineer_features

router = APIRouter(prefix="/ml", tags=["ml"])

_training_in_progress = False


@router.post("/train")
async def train_model(
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    global _training_in_progress
    if _training_in_progress:
        raise HTTPException(status_code=400, detail="Training already in progress")

    since = datetime.utcnow() - timedelta(days=30)
    rows = (
        db.query(SensorReading)
        .filter(SensorReading.user_id == current_user.id, SensorReading.timestamp >= since)
        .order_by(SensorReading.timestamp)
        .all()
    )
    if len(rows) < 100:
        raise HTTPException(status_code=400, detail="Not enough data to train (need ≥ 100 readings)")

    df = pd.DataFrame([
        {
            "timestamp": r.timestamp,
            "device_id": r.device_id or 0,
            "power": r.power,
            "voltage": r.voltage,
            "current": r.current,
            "power_factor": r.power_factor,
            "hour": r.hour,
            "day_of_week": r.day_of_week,
            "is_weekend": int(r.is_weekend),
            "schedule": r.schedule,
            "label": r.label,
        }
        for r in rows
    ])

    background_tasks.add_task(_train_task, df, current_user.id)
    return {"message": "Training started", "samples": len(df)}


def _train_task(df: pd.DataFrame, user_id: int):
    global _training_in_progress
    _training_in_progress = True
    try:
        detector = get_detector()
        evaluation = detector.train(df)

        db = __import__("app.db.database", fromlist=["SessionLocal"]).SessionLocal()
        try:
            # Deactivate previous metrics
            db.query(ModelMetric).filter(
                ModelMetric.user_id == user_id, ModelMetric.model_type == "hybrid_isolation_forest"
            ).update({"is_active": False})

            metric = ModelMetric(
                user_id=user_id,
                model_type="hybrid_isolation_forest",
                accuracy=evaluation.accuracy,
                precision=evaluation.precision,
                recall=evaluation.recall,
                f1_score=evaluation.f1,
                false_positive_rate=evaluation.false_positive_rate,
                confusion_matrix=evaluation.confusion_matrix,
                training_samples=evaluation.training_samples,
                test_samples=evaluation.test_samples,
                is_active=True,
            )
            db.add(metric)
            db.commit()
        finally:
            db.close()
    finally:
        _training_in_progress = False


@router.get("/status")
def model_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    detector = get_detector()
    metric = (
        db.query(ModelMetric)
        .filter(ModelMetric.user_id == current_user.id, ModelMetric.is_active == True)
        .order_by(ModelMetric.trained_at.desc())
        .first()
    )

    return {
        "is_trained": detector._is_trained,
        "training_in_progress": _training_in_progress,
        "latest_metric": {
            "model_type": metric.model_type,
            "trained_at": metric.trained_at.isoformat(),
            "accuracy": metric.accuracy,
            "precision": metric.precision,
            "recall": metric.recall,
            "f1_score": metric.f1_score,
            "false_positive_rate": metric.false_positive_rate,
            "confusion_matrix": metric.confusion_matrix,
            "training_samples": metric.training_samples,
            "test_samples": metric.test_samples,
        } if metric else None,
    }


@router.get("/metrics/history")
def metrics_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(ModelMetric)
        .filter(ModelMetric.user_id == current_user.id)
        .order_by(ModelMetric.trained_at.desc())
        .limit(10)
        .all()
    )
    return [
        {
            "id": m.id,
            "model_type": m.model_type,
            "trained_at": m.trained_at.isoformat(),
            "accuracy": m.accuracy,
            "precision": m.precision,
            "recall": m.recall,
            "f1_score": m.f1_score,
            "false_positive_rate": m.false_positive_rate,
            "is_active": m.is_active,
        }
        for m in rows
    ]
