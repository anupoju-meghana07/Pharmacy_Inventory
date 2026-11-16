import sys
import os
from datetime import date, timedelta
from decimal import Decimal
from fastapi.testclient import TestClient
from dotenv import load_dotenv

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
load_dotenv()

from app.main import app
from app.database import SessionLocal
from app.models import (
    User, Category, Supplier, Medicine, Batch,
    Alert, AlertType, AlertSeverity
)
from app.services.alert_service import scan_and_generate_alerts

client = TestClient(app)


def test_alert_engine_boundaries_and_stock_thresholds():
    print("=" * 70)
    print("TESTING ALERT ENGINE: EXPIRY BOUNDARIES, STOCK THRESHOLDS & DUPLICATE AVOIDANCE")
    print("=" * 70)

    # 1. Login Admin
    res = client.post("/api/auth/login", json={"username": "admin", "password": "Admin@12345"})
    assert res.status_code == 200, f"Admin login failed: {res.text}"
    token = res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Setup Category & Supplier
    res_cat = client.post("/api/categories", json={"name": "Alert Engine Test Category"}, headers=headers)
    cat_id = res_cat.json()["id"]

    res_sup = client.post("/api/suppliers", json={"name": "Alerts Test Supplier Ltd", "phone": "555-9000"}, headers=headers)
    sup_id = res_sup.json()["id"]

    # 3. Setup Test Medicines
    # Med 1: Reorder threshold = 20
    res_med1 = client.post("/api/medicines", json={
        "name": "Alert Test Antibiotic 250mg",
        "category_id": cat_id,
        "reorder_threshold": 20
    }, headers=headers)
    med1_id = res_med1.json()["id"]

    # Med 2: Reorder threshold = 15
    res_med2 = client.post("/api/medicines", json={
        "name": "Alert Test Painkiller 500mg",
        "category_id": cat_id,
        "reorder_threshold": 15
    }, headers=headers)
    med2_id = res_med2.json()["id"]

    today = date.today()
    d_yesterday = today - timedelta(days=1)
    d_today = today
    d_tomorrow = today + timedelta(days=1)
    d_30days = today + timedelta(days=30)
    d_31days = today + timedelta(days=31)
    d_90days = today + timedelta(days=90)
    d_91days = today + timedelta(days=91)

    db = SessionLocal()
    batch_ids = []

    try:
        # Create Batches Testing Expiry Boundaries on Med 1:
        # Batch A: Expired yesterday (10 units)
        b_yest = Batch(
            batch_number="BOUND-EXP-YEST",
            medicine_id=med1_id,
            supplier_id=sup_id,
            expiry_date=d_yesterday,
            purchase_price=Decimal("1.00"),
            selling_price=Decimal("2.00"),
            initial_quantity=10,
            available_quantity=10,
            is_active=True
        )
        # Batch B: Expiring today (5 units)
        b_tod = Batch(
            batch_number="BOUND-EXP-TODAY",
            medicine_id=med1_id,
            supplier_id=sup_id,
            expiry_date=d_today,
            purchase_price=Decimal("1.00"),
            selling_price=Decimal("2.00"),
            initial_quantity=5,
            available_quantity=5,
            is_active=True
        )
        # Batch C: Expiring tomorrow (8 units) -> near-expiry critical (1 day left)
        b_tom = Batch(
            batch_number="BOUND-NEAR-1D",
            medicine_id=med1_id,
            supplier_id=sup_id,
            expiry_date=d_tomorrow,
            purchase_price=Decimal("1.00"),
            selling_price=Decimal("2.00"),
            initial_quantity=8,
            available_quantity=8,
            is_active=True
        )
        # Batch D: Expiring exactly on 30-day boundary (12 units) -> near-expiry critical
        b_30d = Batch(
            batch_number="BOUND-NEAR-30D",
            medicine_id=med1_id,
            supplier_id=sup_id,
            expiry_date=d_30days,
            purchase_price=Decimal("1.00"),
            selling_price=Decimal("2.00"),
            initial_quantity=12,
            available_quantity=12,
            is_active=True
        )
        # Batch E: Expiring on 31-day boundary (14 units) -> near-expiry warning
        b_31d = Batch(
            batch_number="BOUND-NEAR-31D",
            medicine_id=med1_id,
            supplier_id=sup_id,
            expiry_date=d_31days,
            purchase_price=Decimal("1.00"),
            selling_price=Decimal("2.00"),
            initial_quantity=14,
            available_quantity=14,
            is_active=True
        )
        # Batch F: Expiring on 90-day boundary (20 units) -> near-expiry warning
        b_90d = Batch(
            batch_number="BOUND-NEAR-90D",
            medicine_id=med1_id,
            supplier_id=sup_id,
            expiry_date=d_90days,
            purchase_price=Decimal("1.00"),
            selling_price=Decimal("2.00"),
            initial_quantity=20,
            available_quantity=20,
            is_active=True
        )
        # Batch G: Expiring on 91-day boundary (50 units) -> NOT near-expiry under 90d scan
        b_91d = Batch(
            batch_number="BOUND-HEALTHY-91D",
            medicine_id=med1_id,
            supplier_id=sup_id,
            expiry_date=d_91days,
            purchase_price=Decimal("1.00"),
            selling_price=Decimal("2.00"),
            initial_quantity=50,
            available_quantity=50,
            is_active=True
        )

        # Batch for Med 2: Stock threshold testing
        # Med 2 has threshold 15. Create batch with exactly 15 units (at threshold boundary)
        b_med2 = Batch(
            batch_number="MED2-THRESH-15",
            medicine_id=med2_id,
            supplier_id=sup_id,
            expiry_date=today + timedelta(days=200),
            purchase_price=Decimal("2.00"),
            selling_price=Decimal("4.00"),
            initial_quantity=15,
            available_quantity=15,
            is_active=True
        )

        all_batches = [b_yest, b_tod, b_tom, b_30d, b_31d, b_90d, b_91d, b_med2]
        db.add_all(all_batches)
        db.commit()
        for b in all_batches:
            db.refresh(b)
            batch_ids.append(b.id)

        # -------------------------------------------------------------
        # TEST 1: Expiry Boundary Scan (Default 90-day threshold)
        # -------------------------------------------------------------
        res_scan = client.post("/api/alerts/scan?near_expiry_days=90", headers=headers)
        assert res_scan.status_code == 200
        scan_data = res_scan.json()

        # Query database for generated alerts
        db.close()
        db = SessionLocal()

        # Check Expired Batches (Yesterday & Today)
        alert_yest = db.query(Alert).filter(Alert.batch_id == b_yest.id, Alert.is_resolved == False).first()
        assert alert_yest is not None, "Batch expired yesterday was not detected!"
        assert alert_yest.alert_type == AlertType.EXPIRED
        assert alert_yest.severity == AlertSeverity.CRITICAL

        alert_tod = db.query(Alert).filter(Alert.batch_id == b_tod.id, Alert.is_resolved == False).first()
        assert alert_tod is not None, "Batch expiring today was not detected as expired!"
        assert alert_tod.alert_type == AlertType.EXPIRED
        assert alert_tod.severity == AlertSeverity.CRITICAL
        print("[PASS] Test 1: Expired batches (yesterday & today) identified with CRITICAL severity.")

        # Check Near-Expiry Critical Boundaries (1 day & 30 days)
        alert_tom = db.query(Alert).filter(Alert.batch_id == b_tom.id, Alert.is_resolved == False).first()
        assert alert_tom is not None
        assert alert_tom.alert_type == AlertType.NEAR_EXPIRY
        assert alert_tom.severity == AlertSeverity.CRITICAL

        alert_30d = db.query(Alert).filter(Alert.batch_id == b_30d.id, Alert.is_resolved == False).first()
        assert alert_30d is not None
        assert alert_30d.alert_type == AlertType.NEAR_EXPIRY
        assert alert_30d.severity == AlertSeverity.CRITICAL
        print("[PASS] Test 2: Near-expiry boundaries (<= 30 days) identified with CRITICAL severity.")

        # Check Near-Expiry Warning Boundaries (31 days & 90 days)
        alert_31d = db.query(Alert).filter(Alert.batch_id == b_31d.id, Alert.is_resolved == False).first()
        assert alert_31d is not None
        assert alert_31d.alert_type == AlertType.NEAR_EXPIRY
        assert alert_31d.severity == AlertSeverity.WARNING

        alert_90d = db.query(Alert).filter(Alert.batch_id == b_90d.id, Alert.is_resolved == False).first()
        assert alert_90d is not None
        assert alert_90d.alert_type == AlertType.NEAR_EXPIRY
        assert alert_90d.severity == AlertSeverity.WARNING
        print("[PASS] Test 3: Near-expiry warning boundaries (31-90 days) identified with WARNING severity.")

        # Check 91-day Batch (Beyond 90d threshold)
        alert_91d = db.query(Alert).filter(Alert.batch_id == b_91d.id, Alert.is_resolved == False).first()
        assert alert_91d is None, "Batch expiring at 91 days should NOT trigger alert under 90-day threshold!"
        print("[PASS] Test 4: Threshold boundary strictly respected (91-day batch correctly excluded).")

        # -------------------------------------------------------------
        # TEST 5: Configurable Threshold Scan (Extend to 180 days)
        # -------------------------------------------------------------
        res_scan_180 = client.post("/api/alerts/scan?near_expiry_days=180", headers=headers)
        assert res_scan_180.status_code == 200

        db.close()
        db = SessionLocal()
        alert_91d_after = db.query(Alert).filter(Alert.batch_id == b_91d.id, Alert.is_resolved == False).first()
        assert alert_91d_after is not None, "Batch expiring at 91 days should be detected under 180-day threshold!"
        assert alert_91d_after.alert_type == AlertType.NEAR_EXPIRY
        print("[PASS] Test 5: Configurable near-expiry threshold (180 days) dynamically triggered alert for 91-day batch.")

        # -------------------------------------------------------------
        # TEST 6: Stock Threshold Boundary Testing (Med 2 at exact threshold 15)
        # -------------------------------------------------------------
        alert_med2 = db.query(Alert).filter(Alert.medicine_id == med2_id, Alert.is_resolved == False).first()
        assert alert_med2 is not None, "Medicine at exact reorder threshold was not detected!"
        assert alert_med2.alert_type == AlertType.LOW_STOCK
        assert alert_med2.severity == AlertSeverity.WARNING
        print("[PASS] Test 6: Medicine at exact reorder threshold (15 units) correctly triggered LOW_STOCK alert.")

        # -------------------------------------------------------------
        # TEST 7: Duplicate Alert Avoidance
        # -------------------------------------------------------------
        # Running scan again should report 0 new alerts and maintain existing active alerts
        active_count_before = db.query(Alert).filter(Alert.is_resolved == False).count()
        res_rescan = client.post("/api/alerts/scan?near_expiry_days=180", headers=headers)
        assert res_rescan.status_code == 200
        assert res_rescan.json()["new_alerts_registered"] == 0, "Duplicate active alerts were generated!"

        db.close()
        db = SessionLocal()
        active_count_after = db.query(Alert).filter(Alert.is_resolved == False).count()
        assert active_count_before == active_count_after, "Active alerts count changed during duplicate scan!"
        print("[PASS] Test 7: Duplicate active alert prevention verified (0 new alerts on rescan).")

        # -------------------------------------------------------------
        # TEST 8: Track Resolved Alerts & Audit Trail
        # -------------------------------------------------------------
        res_resolve = client.put(f"/api/alerts/{alert_yest.id}/resolve", headers=headers)
        assert res_resolve.status_code == 200

        db.close()
        db = SessionLocal()
        resolved_rec = db.query(Alert).filter(Alert.id == alert_yest.id).first()
        assert resolved_rec.is_resolved is True
        assert resolved_rec.resolved_at is not None
        print("[PASS] Test 8: Alert resolution and audit timestamp tracking verified.")

        # -------------------------------------------------------------
        # TEST 9: Prevent Expired Inventory from Being Sold
        # -------------------------------------------------------------
        sale_attempt = {
            "customer_name": "Alert Guard Patient",
            "items": [{"medicine_id": med1_id, "batch_id": b_yest.id, "quantity": 1}]
        }
        res_sale_block = client.post("/api/sales", json=sale_attempt, headers=headers)
        assert res_sale_block.status_code == 400
        assert "expired on" in res_sale_block.json()["detail"].lower()
        print("[PASS] Test 9: Dispensing expired inventory strictly rejected at POS.")

        print("=" * 70)
        print("ALL ALERT ENGINE BOUNDARY & THRESHOLD TESTS PASSED (100%)")
        print("=" * 70)

    finally:
        db.close()
        clean_db = SessionLocal()
        try:
            clean_db.query(Alert).filter(Alert.medicine_id.in_([med1_id, med2_id])).delete(synchronize_session=False)
            clean_db.query(Batch).filter(Batch.medicine_id.in_([med1_id, med2_id])).delete(synchronize_session=False)
            clean_db.query(Medicine).filter(Medicine.id.in_([med1_id, med2_id])).delete(synchronize_session=False)
            clean_db.query(Supplier).filter(Supplier.id == sup_id).delete(synchronize_session=False)
            clean_db.query(Category).filter(Category.id == cat_id).delete(synchronize_session=False)
            clean_db.commit()
            print(" -> Test fixtures cleanly purged from database.")
        finally:
            clean_db.close()


if __name__ == "__main__":
    test_alert_engine_boundaries_and_stock_thresholds()
