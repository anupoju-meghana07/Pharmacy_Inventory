import sys
import os
from datetime import date, timedelta
from fastapi.testclient import TestClient
from dotenv import load_dotenv

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
load_dotenv()

from app.main import app
from app.database import SessionLocal
from app.models import (
    User, Category, Supplier, Medicine, Batch,
    Purchase, PurchaseItem, StockMovement
)

client = TestClient(app)


def test_purchase_inventory_and_duplicate_batch_validation():
    print("=" * 70)
    print("TESTING PURCHASE INTAKE, DUPLICATE BATCH VALIDATION & QUANTITY VERIFICATION")
    print("=" * 70)

    # 1. Login Admin
    res = client.post("/api/auth/login", json={"username": "admin", "password": "Admin@12345"})
    assert res.status_code == 200, f"Admin login failed: {res.text}"
    token = res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Setup Category, Supplier & Medicine
    res = client.post("/api/categories", json={"name": "Procurement Test Category"}, headers=headers)
    cat_id = res.json()["id"]

    res = client.post("/api/suppliers", json={"name": "Procurement Test Supplier Ltd", "phone": "1234567890"}, headers=headers)
    sup_id = res.json()["id"]

    res = client.post("/api/medicines", json={
        "name": "Amoxicillin Trihydrate 500mg",
        "category_id": cat_id,
        "reorder_threshold": 25
    }, headers=headers)
    med_id = res.json()["id"]

    exp_date1 = (date.today() + timedelta(days=365)).isoformat()
    exp_date2 = (date.today() + timedelta(days=180)).isoformat()

    try:
        # TEST A: Duplicate batch within the SAME purchase payload must fail (400)
        dup_payload = {
            "invoice_number": f"PO-DUP-{date.today().strftime('%Y%m%d%H%M%S')}",
            "supplier_id": sup_id,
            "items": [
                {
                    "medicine_id": med_id,
                    "batch_number": "BATCH-DUP-01",
                    "expiry_date": exp_date1,
                    "quantity": 50,
                    "unit_cost": 2.50,
                    "selling_price": 5.00
                },
                {
                    "medicine_id": med_id,
                    "batch_number": "BATCH-DUP-01",  # DUPLICATE
                    "expiry_date": exp_date1,
                    "quantity": 25,
                    "unit_cost": 2.50,
                    "selling_price": 5.00
                }
            ]
        }
        res_dup = client.post("/api/purchases", json=dup_payload, headers=headers)
        assert res_dup.status_code == 400, f"Expected 400 for duplicate batch in payload, got {res_dup.status_code}"
        assert "Duplicate batch detected in purchase order" in res_dup.json()["detail"]
        print("[PASS] Test A: Duplicate batch within payload rejected with HTTP 400.")

        # TEST B: Valid Purchase with multiple medicines & batches
        res2_med = client.post("/api/medicines", json={
            "name": "Paracetamol 650mg Tabs",
            "category_id": cat_id,
            "reorder_threshold": 50
        }, headers=headers)
        med2_id = res2_med.json()["id"]

        valid_po = {
            "invoice_number": f"PO-OK-{date.today().strftime('%Y%m%d%H%M%S')}",
            "supplier_id": sup_id,
            "items": [
                {
                    "medicine_id": med_id,
                    "batch_number": "AMX-BATCH-100",
                    "expiry_date": exp_date1,
                    "quantity": 100,
                    "unit_cost": 2.20,
                    "selling_price": 4.50
                },
                {
                    "medicine_id": med2_id,
                    "batch_number": "PCM-BATCH-200",
                    "expiry_date": exp_date2,
                    "quantity": 200,
                    "unit_cost": 1.10,
                    "selling_price": 2.50
                }
            ]
        }
        res_valid = client.post("/api/purchases", json=valid_po, headers=headers)
        assert res_valid.status_code == 201, f"Purchase creation failed: {res_valid.text}"
        po_data = res_valid.json()
        assert float(po_data["total_amount"]) == round((100 * 2.20) + (200 * 1.10), 2)
        assert "verified_inventory" in po_data
        assert len(po_data["verified_inventory"]) == 2

        # Check verified quantities
        item1 = next(x for x in po_data["verified_inventory"] if x["medicine_id"] == med_id)
        assert item1["quantity_added"] == 100
        assert item1["total_medicine_stock"] == 100
        assert item1["batch_available_quantity"] == 100
        assert item1["is_verified"] is True

        item2 = next(x for x in po_data["verified_inventory"] if x["medicine_id"] == med2_id)
        assert item2["quantity_added"] == 200
        assert item2["total_medicine_stock"] == 200
        assert item2["batch_available_quantity"] == 200
        assert item2["is_verified"] is True
        print("[PASS] Test B: Multi-item purchase recorded and inventory automatically verified.")

        # TEST C: Conflicting Expiry Date on Existing Batch must fail (400)
        conflict_payload = {
            "invoice_number": f"PO-CONF-{date.today().strftime('%Y%m%d%H%M%S')}",
            "supplier_id": sup_id,
            "items": [
                {
                    "medicine_id": med_id,
                    "batch_number": "AMX-BATCH-100",  # Same batch number
                    "expiry_date": (date.today() + timedelta(days=999)).isoformat(),  # CONFLICTING expiry date
                    "quantity": 50,
                    "unit_cost": 2.20,
                    "selling_price": 4.50
                }
            ]
        }
        res_conf = client.post("/api/purchases", json=conflict_payload, headers=headers)
        assert res_conf.status_code == 400
        assert "Batch conflict" in res_conf.json()["detail"]
        print("[PASS] Test C: Conflicting batch expiry date rejected with HTTP 400.")

        # TEST D: Stock Movement Auditing
        res_mov = client.get(f"/api/inventory/movements?reference_id={valid_po['invoice_number']}", headers=headers)
        assert res_mov.status_code == 200
        movements = res_mov.json()["items"]
        assert len(movements) == 2
        assert all(m["movement_type"] == "purchase" for m in movements)
        print("[PASS] Test D: Stock movements logged with purchase reference ID and audit details.")

        print("=" * 70)
        print("ALL PURCHASE & INVENTORY MANAGEMENT TESTS PASSED (100%)")
        print("=" * 70)

    finally:
        db = SessionLocal()
        try:
            # Clean up test records
            db.query(StockMovement).filter(StockMovement.medicine_id.in_([med_id, med2_id])).delete(synchronize_session=False)
            db.query(PurchaseItem).filter(PurchaseItem.medicine_id.in_([med_id, med2_id])).delete(synchronize_session=False)
            db.query(Purchase).filter(Purchase.supplier_id == sup_id).delete(synchronize_session=False)
            db.query(Batch).filter(Batch.medicine_id.in_([med_id, med2_id])).delete(synchronize_session=False)
            db.query(Medicine).filter(Medicine.id.in_([med_id, med2_id])).delete(synchronize_session=False)
            db.query(Supplier).filter(Supplier.id == sup_id).delete(synchronize_session=False)
            db.query(Category).filter(Category.id == cat_id).delete(synchronize_session=False)
            db.commit()
            print(" -> Test fixtures cleanly purged from database.")
        finally:
            db.close()


if __name__ == "__main__":
    test_purchase_inventory_and_duplicate_batch_validation()
