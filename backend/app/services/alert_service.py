from datetime import date, datetime, timedelta
from typing import List, Tuple, Optional, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.models.alert import Alert, AlertType, AlertSeverity
from app.models.medicine import Medicine
from app.models.batch import Batch
from app.schemas.alert import AlertOut


def scan_and_generate_alerts(db: Session, near_expiry_days: int = 90) -> Dict[str, int]:
    """
    Automated engine that scans the database and registers alerts for:
    1. Low stock medicines
    2. Near-expiry batches
    3. Expired batches
    """
    today = date.today()
    near_cutoff = today + timedelta(days=near_expiry_days)
    new_alerts_count = 0

    # 1. Low stock scan
    medicines = db.query(Medicine).filter(Medicine.is_active == True).all()
    for med in medicines:
        avail_stock = db.query(func.coalesce(func.sum(Batch.available_quantity), 0)).filter(
            Batch.medicine_id == med.id,
            Batch.is_active == True,
            Batch.available_quantity > 0,
            Batch.expiry_date > today
        ).scalar()

        if int(avail_stock) <= med.reorder_threshold:
            existing = db.query(Alert).filter(
                Alert.medicine_id == med.id,
                Alert.alert_type == AlertType.LOW_STOCK,
                Alert.is_resolved == False
            ).first()

            if not existing:
                alert = Alert(
                    alert_type=AlertType.LOW_STOCK if int(avail_stock) > 0 else AlertType.OUT_OF_STOCK,
                    severity=AlertSeverity.CRITICAL if int(avail_stock) == 0 else AlertSeverity.WARNING,
                    medicine_id=med.id,
                    message=f"Stock alert for '{med.name}': {avail_stock} units remaining (Threshold: {med.reorder_threshold})."
                )
                db.add(alert)
                new_alerts_count += 1

    # 2. Near-expiry scan
    near_batches = db.query(Batch).filter(
        Batch.is_active == True,
        Batch.available_quantity > 0,
        Batch.expiry_date > today,
        Batch.expiry_date <= near_cutoff
    ).all()

    for nb in near_batches:
        days_left = (nb.expiry_date - today).days
        existing = db.query(Alert).filter(
            Alert.batch_id == nb.id,
            Alert.alert_type == AlertType.NEAR_EXPIRY,
            Alert.is_resolved == False
        ).first()

        if not existing:
            alert = Alert(
                alert_type=AlertType.NEAR_EXPIRY,
                severity=AlertSeverity.CRITICAL if days_left <= 30 else AlertSeverity.WARNING,
                medicine_id=nb.medicine_id,
                batch_id=nb.id,
                message=f"Batch '{nb.batch_number}' expires in {days_left} days (Date: {nb.expiry_date}, Units: {nb.available_quantity})."
            )
            db.add(alert)
            new_alerts_count += 1

    # 3. Expired batches scan
    expired_batches = db.query(Batch).filter(
        Batch.is_active == True,
        Batch.available_quantity > 0,
        Batch.expiry_date <= today
    ).all()

    for eb in expired_batches:
        existing = db.query(Alert).filter(
            Alert.batch_id == eb.id,
            Alert.alert_type == AlertType.EXPIRED,
            Alert.is_resolved == False
        ).first()

        if not existing:
            alert = Alert(
                alert_type=AlertType.EXPIRED,
                severity=AlertSeverity.CRITICAL,
                medicine_id=eb.medicine_id,
                batch_id=eb.id,
                message=f"CRITICAL: Batch '{eb.batch_number}' expired on {eb.expiry_date}! Quarantine {eb.available_quantity} units immediately."
            )
            db.add(alert)
            new_alerts_count += 1

    if new_alerts_count > 0:
        db.commit()

    return {"new_alerts_registered": new_alerts_count}


def get_alerts(
    db: Session,
    skip: int = 0,
    limit: int = 50,
    alert_type: Optional[AlertType] = None,
    severity: Optional[AlertSeverity] = None,
    is_resolved: Optional[bool] = False
) -> Tuple[List[AlertOut], int]:
    query = db.query(Alert)
    if alert_type:
        query = query.filter(Alert.alert_type == alert_type)
    if severity:
        query = query.filter(Alert.severity == severity)
    if is_resolved is not None:
        query = query.filter(Alert.is_resolved == is_resolved)

    total = query.count()
    items = query.order_by(Alert.created_at.desc()).offset(skip).limit(limit).all()

    enriched: List[AlertOut] = []
    for a in items:
        med_name = a.medicine.name if a.medicine else None
        batch_num = a.batch.batch_number if a.batch else None
        enriched.append(
            AlertOut(
                id=a.id,
                alert_type=a.alert_type,
                severity=a.severity,
                medicine_id=a.medicine_id,
                batch_id=a.batch_id,
                message=a.message,
                is_resolved=a.is_resolved,
                resolved_at=a.resolved_at,
                created_at=a.created_at,
                medicine_name=med_name,
                batch_number=batch_num
            )
        )
    return enriched, total


def resolve_alert(db: Session, alert_id: int) -> Alert:
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if alert:
        alert.is_resolved = True
        alert.resolved_at = datetime.utcnow()
        db.commit()
        db.refresh(alert)
    return alert
