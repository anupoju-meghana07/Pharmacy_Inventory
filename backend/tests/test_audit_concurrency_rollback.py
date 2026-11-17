import os
import sys
import time
from datetime import date, timedelta
from decimal import Decimal
import threading
from concurrent.futures import ThreadPoolExecutor
from fastapi.testclient import TestClient
from dotenv import load_dotenv

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
load_dotenv()

from app.main import app
from app.database import SessionLocal
from app.models import (
    User, Category, Supplier, Medicine, Batch,
    Sale, SaleItem, StockMovement, Alert
)

client = TestClient(app)


def test_concurrency_and_transaction_rollback():
    print("=" * 80)
    print("QUALITY AUDIT: CONCURRENT SALES & TRANSACTION ROLLBACK SAFETY")
    print("=" * 80)

    # 1. Admin Login
    res_login = client.post("/api/auth/login", json={"username": "admin", "password": "Admin@12345"})
    assert res_login.status_code == 200
    token = res_login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    ts = int(time.time())

    # 2. Setup Fixtures: Category, Supplier, Medicine, Batch
    res_cat = client.post("/api/categories", json={"name": f"Concurrency Test Cat {ts}"}, headers=headers)
    assert res_cat.status_code == 201
    cat_id = res_cat.json()["id"]

    res_sup = client.post("/api/suppliers", json={"name": f"Concurrency Vendor {ts}", "phone": "555-4321"}, headers=headers)
    assert res_sup.status_code == 201
    sup_id = res_sup.json()["id"]

    res_med = client.post("/api/medicines", json={
        "name": f"Concurrency Test Med {ts}",
        "category_id": cat_id,
        "reorder_threshold": 5
    }, headers=headers)
    assert res_med.status_code == 201
    med_id = res_med.json()["id"]

    # Batch with exactly 10 units
    future_date = (date.today() + timedelta(days=120)).isoformat()
    res_batch = client.post("/api/batches", json={
        "batch_number": f"BAT-CONC-{ts}",
        "medicine_id": med_id,
        "supplier_id": sup_id,
        "expiry_date": future_date,
        "purchase_price": "10.00",
        "selling_price": "20.00",
        "initial_quantity": 10,
        "available_quantity": 10
    }, headers=headers)
    assert res_batch.status_code == 201
    batch_id = res_batch.json()["id"]
    print(f"[SETUP] Created Medicine ID {med_id} with Batch ID {batch_id} (Available Stock: 10 units)")

    # -------------------------------------------------------------
    # TEST A: Concurrent Sales Race Condition Test
    # Two requests concurrently attempting to purchase 7 units each (Total: 14 units > 10 units).
    # -------------------------------------------------------------
    results = []

    def make_sale_request(thread_id: int):
        thread_client = TestClient(app)
        payload = {
            "customer_name": f"Concurrent Buyer {thread_id}",
            "payment_method": "cash",
            "items": [
                {
                    "medicine_id": med_id,
                    "quantity": 7
                }
            ]
        }
        res = thread_client.post("/api/sales", json=payload, headers=headers)
        return (thread_id, res.status_code, res.text)

    print("[TEST A] Dispatching 2 concurrent sales requests for 7 units each (Available: 10)...")
    with ThreadPoolExecutor(max_workers=2) as executor:
        f1 = executor.submit(make_sale_request, 1)
        f2 = executor.submit(make_sale_request, 2)
        results.append(f1.result())
        results.append(f2.result())

    status_codes = [r[1] for r in results]
    print(f" -> Thread results: {status_codes}")

    # Exactly one request must succeed (201) and the other must be rejected (400)
    assert 201 in status_codes, f"Expected at least one success, got: {status_codes}"
    assert 400 in status_codes, f"Expected the competing request to be rejected with 400, got: {status_codes}"

    # Verify Database State
    db = SessionLocal()
    try:
        fresh_batch = db.query(Batch).filter(Batch.id == batch_id).first()
        print(f" -> Available batch stock in DB post-concurrency: {fresh_batch.available_quantity} units")
        assert fresh_batch.available_quantity == 3, f"Expected remaining stock 3, but got {fresh_batch.available_quantity}"

        sales_count = db.query(SaleItem).filter(SaleItem.medicine_id == med_id).count()
        assert sales_count == 1, f"Expected exactly 1 sale item, but got {sales_count}"
        print("[PASS] Test A: Concurrency row-level locking strictly prevented inventory race condition.")

        # -------------------------------------------------------------
        # TEST B: Transaction Rollback Atomicity Test
        # Multi-item checkout: Item 1 is valid (3 units available), Item 2 is invalid (medicine doesn't exist).
        # Must fail atomically: Zero stock deducted from Batch!
        # -------------------------------------------------------------
        print("\n[TEST B] Testing Transaction Rollback on Multi-Item Failure...")
        invalid_sale_payload = {
            "customer_name": "Rollback Test Patient",
            "payment_method": "card",
            "items": [
                {
                    "medicine_id": med_id,
                    "quantity": 3  # Valid item (3 units available)
                },
                {
                    "medicine_id": 9999999,  # Invalid non-existent medicine
                    "quantity": 1
                }
            ]
        }
        res_fail_sale = client.post("/api/sales", json=invalid_sale_payload, headers=headers)
        assert res_fail_sale.status_code == 400, f"Expected 400, got {res_fail_sale.status_code}"
        print(f" -> Failed checkout correctly returned HTTP 400: {res_fail_sale.json().get('detail')}")

        # Check that Batch stock was NOT touched (must still be 3)
        db.expire_all()
        recheck_batch = db.query(Batch).filter(Batch.id == batch_id).first()
        assert recheck_batch.available_quantity == 3, f"Stock was improperly mutated during rollback! Available: {recheck_batch.available_quantity}"

        # Verify no orphan stock movement was recorded
        movements = db.query(StockMovement).filter(
            StockMovement.medicine_id == med_id,
            StockMovement.notes.like("%Rollback Test Patient%")
        ).all()
        assert len(movements) == 0, f"Found orphan stock movements after rollback: {movements}"
        print("[PASS] Test B: Transaction rollback atomic integrity confirmed. Zero stock leaked.")

        # -------------------------------------------------------------
        # TEST C: Transaction Rollback on Over-draw Boundary Test
        # Cart requests 5 units, but only 3 remain.
        # -------------------------------------------------------------
        print("\n[TEST C] Testing Over-draw Boundary Check (Requesting 5 units when 3 remain)...")
        res_overdraw = client.post("/api/sales", json={
            "customer_name": "Overdraw Patient",
            "payment_method": "cash",
            "items": [{"medicine_id": med_id, "quantity": 5}]
        }, headers=headers)
        assert res_overdraw.status_code == 400
        print(f" -> Over-draw correctly blocked: {res_overdraw.json().get('detail')}")

        db.expire_all()
        final_batch = db.query(Batch).filter(Batch.id == batch_id).first()
        assert final_batch.available_quantity == 3
        print("[PASS] Test C: Over-draw prevented, inventory preserved.")

        # Teardown fixtures
        db.query(Alert).filter(Alert.medicine_id == med_id).delete(synchronize_session=False)
        db.query(StockMovement).filter(StockMovement.medicine_id == med_id).delete(synchronize_session=False)
        db.query(SaleItem).filter(SaleItem.medicine_id == med_id).delete(synchronize_session=False)
        db.query(Sale).filter(Sale.customer_name.like("%Concurrent%")).delete(synchronize_session=False)
        db.query(Batch).filter(Batch.medicine_id == med_id).delete(synchronize_session=False)
        db.query(Medicine).filter(Medicine.id == med_id).delete(synchronize_session=False)
        db.query(Supplier).filter(Supplier.id == sup_id).delete(synchronize_session=False)
        db.query(Category).filter(Category.id == cat_id).delete(synchronize_session=False)
        db.commit()
        print(" -> Concurrency test fixtures cleanly purged. Database pristine.")

    finally:
        db.close()

    print("=" * 80)
    print("CONCURRENCY & TRANSACTION ROLLBACK TESTS PASSED (100%)")
    print("=" * 80)


if __name__ == "__main__":
    test_concurrency_and_transaction_rollback()
