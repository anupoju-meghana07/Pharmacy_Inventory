import os
import sys
import time
from datetime import date, timedelta
from fastapi.testclient import TestClient
from dotenv import load_dotenv

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
load_dotenv()

from app.main import app
from app.database import SessionLocal
from app.models import (
    User, Category, Supplier, Medicine, Batch,
    Purchase, PurchaseItem, Sale, SaleItem, StockMovement, Alert
)

client = TestClient(app)


def test_database_constraints_and_referential_integrity():
    print("=" * 80)
    print("QUALITY AUDIT: DATABASE CONSTRAINTS & REFERENTIAL INTEGRITY")
    print("=" * 80)

    # 1. Admin Login
    res_login = client.post("/api/auth/login", json={"username": "admin", "password": "Admin@12345"})
    assert res_login.status_code == 200
    token = res_login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    ts = int(time.time())

    # -------------------------------------------------------------
    # 1. Unique Constraint: User.username & User.email
    # -------------------------------------------------------------
    print("[TEST 1] Testing Unique Constraint on User.username and User.email...")
    user_payload_1 = {
        "username": f"unique_user_{ts}",
        "email": f"unique_user_{ts}@example.com",
        "full_name": "Unique Test User",
        "role": "pharmacist",
        "password": "Password@123"
    }
    res_u1 = client.post("/api/users", json=user_payload_1, headers=headers)
    assert res_u1.status_code == 201
    user_id_1 = res_u1.json()["id"]

    # Attempt duplicate username
    dup_user_payload = {
        "username": f"unique_user_{ts}",  # Duplicate username
        "email": f"diff_email_{ts}@example.com",
        "full_name": "Duplicate Username User",
        "role": "pharmacist",
        "password": "Password@123"
    }
    res_dup_username = client.post("/api/users", json=dup_user_payload, headers=headers)
    assert res_dup_username.status_code == 400, f"Expected 400 for duplicate username, got {res_dup_username.status_code}"
    print("[PASS] Duplicate username strictly rejected with HTTP 400.")

    # Attempt duplicate email
    dup_email_payload = {
        "username": f"diff_user_{ts}",
        "email": f"unique_user_{ts}@example.com",  # Duplicate email
        "full_name": "Duplicate Email User",
        "role": "pharmacist",
        "password": "Password@123"
    }
    res_dup_email = client.post("/api/users", json=dup_email_payload, headers=headers)
    assert res_dup_email.status_code == 400, f"Expected 400 for duplicate email, got {res_dup_email.status_code}"
    print("[PASS] Duplicate email strictly rejected with HTTP 400.")

    # -------------------------------------------------------------
    # 2. Unique Constraint: Category.name
    # -------------------------------------------------------------
    print("\n[TEST 2] Testing Unique Constraint on Category.name...")
    cat_name = f"Constraint Category {ts}"
    res_c1 = client.post("/api/categories", json={"name": cat_name}, headers=headers)
    assert res_c1.status_code == 201
    cat_id = res_c1.json()["id"]

    res_dup_cat = client.post("/api/categories", json={"name": cat_name}, headers=headers)
    assert res_dup_cat.status_code == 400, f"Expected 400 for duplicate category name, got {res_dup_cat.status_code}"
    print("[PASS] Duplicate Category name strictly rejected with HTTP 400.")

    # -------------------------------------------------------------
    # 3. Unique Constraint: Batch (medicine_id, batch_number)
    # -------------------------------------------------------------
    print("\n[TEST 3] Testing Unique Constraint on (medicine_id, batch_number)...")
    res_med = client.post("/api/medicines", json={
        "name": f"Constraint Med {ts}",
        "category_id": cat_id,
        "reorder_threshold": 10
    }, headers=headers)
    assert res_med.status_code == 201
    med_id = res_med.json()["id"]

    res_sup = client.post("/api/suppliers", json={"name": f"Constraint Supplier {ts}", "phone": "555-1234"}, headers=headers)
    assert res_sup.status_code == 201
    sup_id = res_sup.json()["id"]

    batch_payload = {
        "batch_number": f"BAT-DUP-{ts}",
        "medicine_id": med_id,
        "supplier_id": sup_id,
        "expiry_date": (date.today() + timedelta(days=90)).isoformat(),
        "purchase_price": "12.00",
        "selling_price": "18.00",
        "initial_quantity": 25,
        "available_quantity": 25
    }
    res_b1 = client.post("/api/batches", json=batch_payload, headers=headers)
    assert res_b1.status_code == 201
    batch_id = res_b1.json()["id"]

    # Attempt duplicate batch number for the same medicine
    res_dup_batch = client.post("/api/batches", json=batch_payload, headers=headers)
    assert res_dup_batch.status_code == 400, f"Expected 400 for duplicate batch number, got {res_dup_batch.status_code}"
    print("[PASS] Duplicate batch number for same medicine strictly rejected with HTTP 400.")

    # -------------------------------------------------------------
    # 4. Foreign Key Constraints
    # -------------------------------------------------------------
    print("\n[TEST 4] Testing Foreign Key Integrity...")
    # Attempt to create batch for non-existent medicine
    orphan_batch_payload = {
        "batch_number": f"BAT-ORPHAN-{ts}",
        "medicine_id": 999999,  # Non-existent
        "supplier_id": sup_id,
        "expiry_date": (date.today() + timedelta(days=90)).isoformat(),
        "purchase_price": "10.00",
        "selling_price": "15.00",
        "initial_quantity": 10,
        "available_quantity": 10
    }
    res_orphan_batch = client.post("/api/batches", json=orphan_batch_payload, headers=headers)
    assert res_orphan_batch.status_code == 400
    print("[PASS] Non-existent foreign key (medicine_id) strictly rejected with HTTP 400.")

    # Attempt to delete Category with active linked medicines
    # Should safely deactivate category instead of hard deleting and breaking referential integrity
    res_del_cat = client.delete(f"/api/categories/{cat_id}", headers=headers)
    assert res_del_cat.status_code == 200
    assert "deactivated" in res_del_cat.json()["message"]
    print("[PASS] Category with linked medicines safely deactivated to protect audit integrity.")

    # -------------------------------------------------------------
    # 5. Check Constraints: Negative Value Prevention
    # -------------------------------------------------------------
    print("\n[TEST 5] Testing Check Constraints on Numeric Fields...")
    # Negative reorder threshold
    res_neg_thresh = client.post("/api/medicines", json={
        "name": f"Neg Thresh Med {ts}",
        "category_id": cat_id,
        "reorder_threshold": -5
    }, headers=headers)
    assert res_neg_thresh.status_code in (400, 422)
    print("[PASS] Negative reorder threshold strictly rejected.")

    # Negative prices or quantities on batch
    res_neg_price = client.post("/api/batches", json={
        "batch_number": f"BAT-NEG-{ts}",
        "medicine_id": med_id,
        "expiry_date": (date.today() + timedelta(days=90)).isoformat(),
        "purchase_price": "-10.00",
        "selling_price": "15.00",
        "initial_quantity": 10,
        "available_quantity": 10
    }, headers=headers)
    assert res_neg_price.status_code in (400, 422)
    print("[PASS] Negative purchase price strictly rejected.")

    # -------------------------------------------------------------
    # Teardown
    # -------------------------------------------------------------
    db = SessionLocal()
    try:
        db.query(Alert).filter(Alert.medicine_id == med_id).delete(synchronize_session=False)
        db.query(StockMovement).filter(StockMovement.medicine_id == med_id).delete(synchronize_session=False)
        db.query(Batch).filter(Batch.medicine_id == med_id).delete(synchronize_session=False)
        db.query(Medicine).filter(Medicine.id == med_id).delete(synchronize_session=False)
        db.query(Supplier).filter(Supplier.id == sup_id).delete(synchronize_session=False)
        db.query(Category).filter(Category.id == cat_id).delete(synchronize_session=False)
        db.query(User).filter(User.id == user_id_1).delete(synchronize_session=False)
        db.commit()
        print(" -> All constraint test fixtures cleanly purged. Database pristine.")
    finally:
        db.close()

    print("=" * 80)
    print("ALL DATABASE CONSTRAINT & INTEGRITY TESTS PASSED (100%)")
    print("=" * 80)


if __name__ == "__main__":
    test_database_constraints_and_referential_integrity()
