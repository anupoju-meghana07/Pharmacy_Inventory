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
    Sale, SaleItem, StockMovement
)

client = TestClient(app)


def test_sales_and_fefo_billing_engine():
    print("=" * 70)
    print("TESTING SALES & BILLING MODULE: FEFO ENGINE, EXPIRED BATCH PROTECTION & TRANSACTIONS")
    print("=" * 70)

    # 1. Login Admin
    res = client.post("/api/auth/login", json={"username": "admin", "password": "Admin@12345"})
    assert res.status_code == 200, f"Admin login failed: {res.text}"
    token = res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Setup Category, Supplier & Test Medicine
    res_cat = client.post("/api/categories", json={"name": "Antibiotics Test FEFO"}, headers=headers)
    cat_id = res_cat.json()["id"]

    res_sup = client.post("/api/suppliers", json={"name": "FEFO Pharma Distributors", "phone": "555-0199"}, headers=headers)
    sup_id = res_sup.json()["id"]

    res_med = client.post("/api/medicines", json={
        "name": "Ciprofloxacin 500mg USP",
        "category_id": cat_id,
        "reorder_threshold": 20
    }, headers=headers)
    med_id = res_med.json()["id"]

    today = date.today()
    exp_near = today + timedelta(days=20)   # Earliest expiry: Batch A
    exp_mid = today + timedelta(days=90)    # Mid expiry: Batch B
    exp_long = today + timedelta(days=365)  # Long expiry: Batch C
    exp_past = today - timedelta(days=10)   # Expired: Batch D

    db = SessionLocal()
    b_near_id = None
    b_mid_id = None
    b_long_id = None
    b_past_id = None

    try:
        # 3. Seed Multiple Batches of the Same Medicine
        b_near = Batch(
            batch_number="CIPRO-FEFO-01",
            medicine_id=med_id,
            supplier_id=sup_id,
            expiry_date=exp_near,
            purchase_price=Decimal("2.00"),
            selling_price=Decimal("5.00"),
            initial_quantity=25,
            available_quantity=25,
            is_active=True
        )
        b_mid = Batch(
            batch_number="CIPRO-FEFO-02",
            medicine_id=med_id,
            supplier_id=sup_id,
            expiry_date=exp_mid,
            purchase_price=Decimal("2.10"),
            selling_price=Decimal("5.25"),
            initial_quantity=40,
            available_quantity=40,
            is_active=True
        )
        b_long = Batch(
            batch_number="CIPRO-FEFO-03",
            medicine_id=med_id,
            supplier_id=sup_id,
            expiry_date=exp_long,
            purchase_price=Decimal("2.20"),
            selling_price=Decimal("5.50"),
            initial_quantity=60,
            available_quantity=60,
            is_active=True
        )
        b_past = Batch(
            batch_number="CIPRO-FEFO-EXPIRED",
            medicine_id=med_id,
            supplier_id=sup_id,
            expiry_date=exp_past,
            purchase_price=Decimal("1.50"),
            selling_price=Decimal("4.00"),
            initial_quantity=15,
            available_quantity=15,
            is_active=True
        )

        db.add_all([b_near, b_mid, b_long, b_past])
        db.commit()
        db.refresh(b_near)
        db.refresh(b_mid)
        db.refresh(b_long)
        db.refresh(b_past)

        b_near_id = b_near.id
        b_mid_id = b_mid.id
        b_long_id = b_long.id
        b_past_id = b_past.id

        print(f"[SETUP] Created 4 batches for Medicine '{med_id}':")
        print(f"  - Batch 1 (Near): 25 units, exp {exp_near} ($5.00)")
        print(f"  - Batch 2 (Mid):  40 units, exp {exp_mid} ($5.25)")
        print(f"  - Batch 3 (Long): 60 units, exp {exp_long} ($5.50)")
        print(f"  - Batch 4 (Past): 15 units, exp {exp_past} (EXPIRED)")

        # -------------------------------------------------------------
        # TEST 1: Block Sale from an Expired Batch (Explicit batch_id)
        # -------------------------------------------------------------
        expired_req = {
            "customer_name": "Direct Expired Requester",
            "payment_method": "cash",
            "items": [
                {
                    "medicine_id": med_id,
                    "batch_id": b_past_id,
                    "quantity": 5
                }
            ]
        }
        res_exp = client.post("/api/sales", json=expired_req, headers=headers)
        assert res_exp.status_code == 400, f"Expected 400 for expired batch, got {res_exp.status_code}"
        assert "expired on" in res_exp.json()["detail"].lower()
        print("[PASS] Test 1: Selling an expired batch was strictly prevented (HTTP 400).")

        # -------------------------------------------------------------
        # TEST 2: Prevent Sales Exceeding Non-Expired Stock
        # Total valid stock: 25 + 40 + 60 = 125 units (Batch 4 is 15 expired).
        # Requesting 130 units should fail.
        # -------------------------------------------------------------
        excess_req = {
            "customer_name": "Stock Exceeded Requester",
            "payment_method": "cash",
            "items": [
                {
                    "medicine_id": med_id,
                    "quantity": 130  # Exceeds 125
                }
            ]
        }
        res_excess = client.post("/api/sales", json=excess_req, headers=headers)
        assert res_excess.status_code == 400
        assert "insufficient non-expired stock" in res_excess.json()["detail"].lower()
        print("[PASS] Test 2: Sales exceeding available non-expired stock strictly rejected (HTTP 400).")

        # -------------------------------------------------------------
        # TEST 3: FEFO Automated Batch Deduction Across Multiple Batches
        # Request 50 units:
        # Should allocate:
        #   - ALL 25 units from Batch 1 (CIPRO-FEFO-01, nearest expiry) -> Batch 1 balance becomes 0
        #   - 25 units from Batch 2 (CIPRO-FEFO-02, next nearest expiry) -> Batch 2 balance becomes 15
        #   - 0 units from Batch 3 (CIPRO-FEFO-03) -> Batch 3 balance remains 60
        #   - 0 units from Batch 4 (Expired) -> untouched
        # -------------------------------------------------------------
        fefo_req = {
            "customer_name": "Alice Patient",
            "customer_phone": "555-123-4567",
            "payment_method": "cash",
            "discount": 5.00,
            "tax": 2.50,
            "items": [
                {
                    "medicine_id": med_id,
                    "quantity": 50
                }
            ]
        }
        res_fefo = client.post("/api/sales", json=fefo_req, headers=headers)
        assert res_fefo.status_code == 201, f"FEFO sale checkout failed: {res_fefo.text}"
        sale_data = res_fefo.json()
        assert sale_data["invoice_number"].startswith("INV-")
        assert len(sale_data["items"]) == 2, f"Expected 2 split items from FEFO, got {len(sale_data['items'])}"

        # Validate split line items
        item_b1 = next(it for it in sale_data["items"] if it["batch_id"] == b_near_id)
        assert item_b1["quantity"] == 25
        assert float(item_b1["unit_price"]) == 5.00
        assert float(item_b1["total_price"]) == 125.00
        assert item_b1["batch_number"] == "CIPRO-FEFO-01"
        assert item_b1["medicine_name"] == "Ciprofloxacin 500mg USP"

        item_b2 = next(it for it in sale_data["items"] if it["batch_id"] == b_mid_id)
        assert item_b2["quantity"] == 25
        assert float(item_b2["unit_price"]) == 5.25
        assert float(item_b2["total_price"]) == 131.25
        assert item_b2["batch_number"] == "CIPRO-FEFO-02"
        assert item_b2["medicine_name"] == "Ciprofloxacin 500mg USP"

        # Validate Financial Totals
        expected_subtotal = round(125.00 + 131.25, 2)
        expected_total = round(expected_subtotal + 2.50 - 5.00, 2)
        assert float(sale_data["subtotal"]) == expected_subtotal
        assert float(sale_data["total_amount"]) == expected_total

        # Verify Database Batch Balances
        db.close()
        db = SessionLocal()
        b1_fresh = db.query(Batch).filter(Batch.id == b_near_id).first()
        b2_fresh = db.query(Batch).filter(Batch.id == b_mid_id).first()
        b3_fresh = db.query(Batch).filter(Batch.id == b_long_id).first()
        b4_fresh = db.query(Batch).filter(Batch.id == b_past_id).first()

        assert b1_fresh.available_quantity == 0, f"Batch 1 expected 0, got {b1_fresh.available_quantity}"
        assert b2_fresh.available_quantity == 15, f"Batch 2 expected 15, got {b2_fresh.available_quantity}"
        assert b3_fresh.available_quantity == 60, f"Batch 3 expected 60, got {b3_fresh.available_quantity}"
        assert b4_fresh.available_quantity == 15, f"Batch 4 expected 15, got {b4_fresh.available_quantity}"

        # Verify Stock Movement Audits
        movements = db.query(StockMovement).filter(StockMovement.reference_id == sale_data["invoice_number"]).order_by(StockMovement.id.asc()).all()
        assert len(movements) == 2
        assert movements[0].batch_id == b_near_id
        assert movements[0].quantity == -25
        assert movements[0].balance_after == 0
        assert movements[1].batch_id == b_mid_id
        assert movements[1].quantity == -25
        assert movements[1].balance_after == 15

        print("[PASS] Test 3: FEFO batch allocation properly drained Batch 1 (25) and deducted Batch 2 (25).")

        # -------------------------------------------------------------
        # TEST 4: Subsequent FEFO Sale Drains Remaining Batch 2 and into Batch 3
        # Request 20 units:
        # Should allocate:
        #   - remaining 15 units from Batch 2 -> Batch 2 balance becomes 0
        #   - 5 units from Batch 3 -> Batch 3 balance becomes 55
        # -------------------------------------------------------------
        fefo2_req = {
            "customer_name": "Bob Patient",
            "payment_method": "card",
            "items": [{"medicine_id": med_id, "quantity": 20}]
        }
        res_fefo2 = client.post("/api/sales", json=fefo2_req, headers=headers)
        assert res_fefo2.status_code == 201
        sale2_data = res_fefo2.json()

        db.close()
        db = SessionLocal()
        b2_fresh2 = db.query(Batch).filter(Batch.id == b_mid_id).first()
        b3_fresh2 = db.query(Batch).filter(Batch.id == b_long_id).first()
        assert b2_fresh2.available_quantity == 0
        assert b3_fresh2.available_quantity == 55

        print("[PASS] Test 4: Subsequent FEFO sale drained Batch 2 (15) and transitioned to Batch 3 (5).")

        # -------------------------------------------------------------
        # TEST 5: Database Transaction Rollback Safety on Error
        # Multi-item checkout: Medicine 1 has stock, but Medicine 2 exceeds stock.
        # None of the medicines should have their stock deducted.
        # -------------------------------------------------------------
        b3_before = b3_fresh2.available_quantity  # 55

        failed_multi_req = {
            "customer_name": "Atomic Fail Test",
            "items": [
                {"medicine_id": med_id, "quantity": 10},       # Valid (55 available)
                {"medicine_id": med_id, "quantity": 9999}      # Impossible quantity!
            ]
        }
        res_fail = client.post("/api/sales", json=failed_multi_req, headers=headers)
        assert res_fail.status_code == 400

        db.close()
        db = SessionLocal()
        b3_after_abort = db.query(Batch).filter(Batch.id == b_long_id).first()
        assert b3_after_abort.available_quantity == b3_before, "Stock was modified despite transaction failure!"
        print("[PASS] Test 5: Transaction rollback verified. Zero stock deducted on failed sale.")

        print("=" * 70)
        print("ALL SALES & FEFO BILLING ENGINE TESTS PASSED (100%)")
        print("=" * 70)

    finally:
        # Clean up test fixtures
        db.query(StockMovement).filter(StockMovement.medicine_id == med_id).delete(synchronize_session=False)
        db.query(SaleItem).filter(SaleItem.medicine_id == med_id).delete(synchronize_session=False)
        db.query(Sale).filter(Sale.customer_name.in_(["Alice Patient", "Bob Patient", "Direct Expired Requester", "Stock Exceeded Requester", "Atomic Fail Test"])).delete(synchronize_session=False)
        db.query(Batch).filter(Batch.medicine_id == med_id).delete(synchronize_session=False)
        db.query(Medicine).filter(Medicine.id == med_id).delete(synchronize_session=False)
        db.query(Supplier).filter(Supplier.id == sup_id).delete(synchronize_session=False)
        db.query(Category).filter(Category.id == cat_id).delete(synchronize_session=False)
        db.commit()
        db.close()
        print(" -> Test fixtures cleanly purged from database.")


if __name__ == "__main__":
    test_sales_and_fefo_billing_engine()
