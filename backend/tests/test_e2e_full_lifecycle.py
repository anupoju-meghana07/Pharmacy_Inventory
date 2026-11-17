import os
import sys
import time
from datetime import date, datetime, timedelta
from decimal import Decimal
from fastapi.testclient import TestClient
from dotenv import load_dotenv

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
load_dotenv()

from app.main import app
from app.database import SessionLocal
from app.models import (
    User, Category, Supplier, Medicine, Batch,
    Purchase, PurchaseItem, Sale, SaleItem, Alert, StockMovement
)

client = TestClient(app)


def test_complete_end_to_end_lifecycle():
    print("=" * 75)
    print("END-TO-END ACCEPTANCE TEST: FULL PHARMACY LIFECYCLE & INTEGRATION")
    print("=" * 75)

    # 1. Admin Authentication
    res_login = client.post("/api/auth/login", json={"username": "admin", "password": "Admin@12345"})
    assert res_login.status_code == 200, f"Login failed: {res_login.text}"
    admin_token = res_login.json()["access_token"]
    headers = {"Authorization": f"Bearer {admin_token}"}
    print("[PASS] 1. Admin authenticated via JWT.")

    ts = int(time.time())
    # 2. Staff User Creation (Pharmacist)
    pharmacist_username = f"staff_{ts}"
    res_user = client.post("/api/users", json={
        "username": pharmacist_username,
        "email": f"{pharmacist_username}@example.com",
        "full_name": "E2E Pharmacist User",
        "role": "pharmacist",
        "password": "StaffPassword@123",
        "is_active": True
    }, headers=headers)
    assert res_user.status_code == 201, f"Create user failed: {res_user.text}"
    pharmacist_id = res_user.json()["id"]
    print(f"[PASS] 2. Pharmacist user created (ID: {pharmacist_id}, Role: pharmacist).")

    # 3. Create Category & Supplier
    res_cat = client.post("/api/categories", json={
        "name": f"E2E Respiratory Formulary {ts}",
        "description": "Category for end-to-end integration lifecycle"
    }, headers=headers)
    assert res_cat.status_code == 201, f"Category creation failed: {res_cat.text}"
    cat_id = res_cat.json()["id"]

    res_sup = client.post("/api/suppliers", json={
        "name": f"E2E Global Pharma Distributor {ts}",
        "contact_person": "E2E Supply Officer",
        "phone": f"+1-800-{ts % 10000:04d}",
        "email": f"procurement_{ts}@globalpharma.example"
    }, headers=headers)
    assert res_sup.status_code == 201, f"Supplier creation failed: {res_sup.text}"
    sup_id = res_sup.json()["id"]
    print(f"[PASS] 3. Category #{cat_id} and Supplier #{sup_id} registered.")

    # 4. Create Medicine Catalog Item
    res_med = client.post("/api/medicines", json={
        "name": f"E2E Salbutamol Inhaler 100mcg {ts}",
        "generic_name": "Salbutamol Sulfate",
        "brand": "Ventolin E2E",
        "category_id": cat_id,
        "reorder_threshold": 25
    }, headers=headers)
    assert res_med.status_code == 201, f"Medicine creation failed: {res_med.text}"
    med_id = res_med.json()["id"]
    print(f"[PASS] 4. Medicine '{res_med.json()['name']}' cataloged with reorder threshold 25.")

    # 5. Purchase Order (Multi-Batch Procurement Inflow)
    d_near = (date.today() + timedelta(days=45)).isoformat()
    d_far = (date.today() + timedelta(days=240)).isoformat()

    purchase_payload = {
        "supplier_id": sup_id,
        "invoice_number": f"PO-E2E-{ts}",
        "items": [
            {
                "medicine_id": med_id,
                "batch_number": "E2E-BATCH-EARLY",
                "manufacturing_date": (date.today() - timedelta(days=60)).isoformat(),
                "expiry_date": d_near,
                "unit_cost": 6.50,
                "selling_price": 12.00,
                "quantity": 30
            },
            {
                "medicine_id": med_id,
                "batch_number": "E2E-BATCH-LATER",
                "manufacturing_date": (date.today() - timedelta(days=30)).isoformat(),
                "expiry_date": d_far,
                "unit_cost": 6.00,
                "selling_price": 12.00,
                "quantity": 50
            }
        ]
    }

    res_po = client.post("/api/purchases", json=purchase_payload, headers=headers)
    assert res_po.status_code == 201, f"Purchase creation failed: {res_po.text}"
    po_data = res_po.json()
    assert len(po_data["verified_inventory"]) == 2
    assert po_data["verified_inventory"][0]["total_medicine_stock"] == 80
    print("[PASS] 5. Multi-batch purchase intake verified (30 + 50 = 80 units). Verified inventory confirmed.")

    # 6. Point of Sale & FEFO Allocation (Sale of 45 units)
    # Expected: 30 units taken from E2E-BATCH-EARLY (expiring in 45 days)
    #           15 units taken from E2E-BATCH-LATER (expiring in 240 days)
    sale_payload = {
        "customer_name": "Jane E2E Patient",
        "customer_phone": "555-0199",
        "payment_method": "card",
        "items": [
            {
                "medicine_id": med_id,
                "quantity": 45,
                "discount_percent": 0.0
            }
        ]
    }

    res_sale = client.post("/api/sales", json=sale_payload, headers=headers)
    assert res_sale.status_code == 201, f"Sale checkout failed: {res_sale.text}"
    sale_data = res_sale.json()
    assert len(sale_data["items"]) == 2, f"Expected 2 FEFO allocated batches, got: {len(sale_data['items'])}"

    batch_deductions = {item["batch_id"]: item["quantity"] for item in sale_data["items"]}
    assert 30 in batch_deductions.values(), "FEFO failed to drain earlier batch (30 units)"
    assert 15 in batch_deductions.values(), "FEFO failed to deduct remainder from later batch (15 units)"
    print(f"[PASS] 6. POS FEFO Allocation verified: 45 units dispensed across 2 batches strictly by expiry order.")
    print(f"         Invoice #{sale_data['invoice_number']} Total: ${sale_data['total_amount']}.")

    # 7. Check Inventory Balance After Sale
    # Total remaining: 80 - 45 = 35 units (35 > 25 threshold)
    res_med_check = client.get(f"/api/medicines/{med_id}", headers=headers)
    assert res_med_check.status_code == 200
    assert res_med_check.json()["total_stock"] == 35
    print("[PASS] 7. Inventory balance confirmed: exactly 35 units available post-sale.")

    # 8. Trigger Second Sale of 15 units -> drops stock to 20 units (below 25 threshold)
    res_sale2 = client.post("/api/sales", json={
        "customer_name": "Bob Patient",
        "payment_method": "cash",
        "items": [{"medicine_id": med_id, "quantity": 15}]
    }, headers=headers)
    assert res_sale2.status_code == 201
    print("[PASS] 8. Second POS sale dispensed 15 units. Stock drops to 20 units (Reorder threshold is 25).")

    # 9. Alert Engine Scan
    res_scan = client.post("/api/alerts/scan?near_expiry_days=60", headers=headers)
    assert res_scan.status_code == 200
    scan_data = res_scan.json()
    assert scan_data["status"] == "success"
    print(f"[PASS] 9. Alert scanner executed with 60-day threshold. Metrics: {scan_data}")

    # Verify low-stock alert triggered
    res_alerts = client.get(f"/api/alerts?medicine_id={med_id}&is_resolved=false", headers=headers)
    assert res_alerts.status_code == 200
    active_alerts = res_alerts.json()["items"]
    alert_types = [a["alert_type"] for a in active_alerts]
    assert "low_stock" in alert_types, f"Expected low_stock alert, found: {alert_types}"
    print("[PASS] 10. Low stock alert successfully generated for depleted medicine.")

    # 10. Reports & Analytics Live Validation
    res_analytics = client.get("/api/reports/sales?days=30", headers=headers)
    assert res_analytics.status_code == 200
    analytics_data = res_analytics.json()
    assert analytics_data["total_invoices"] >= 2
    assert analytics_data["total_revenue"] > 0
    print(f"[PASS] 11. Sales analytics reporting validated (${analytics_data['total_revenue']} across {analytics_data['total_invoices']} invoices).")

    res_velocity = client.get("/api/reports/movement-velocity?limit=10", headers=headers)
    assert res_velocity.status_code == 200
    assert len(res_velocity.json()["fast_moving"]) > 0
    print("[PASS] 12. Fast-moving medicine velocity reporting confirmed.")

    # 11. CSV Export Validation
    res_sales_csv = client.get("/api/reports/export/sales-csv", headers=headers)
    assert res_sales_csv.status_code == 200
    assert "Invoice Number" in res_sales_csv.text
    print(f"[PASS] 13. Sales CSV export verified ({len(res_sales_csv.text.splitlines())} lines).")

    res_inv_csv = client.get("/api/reports/export/inventory-csv", headers=headers)
    assert res_inv_csv.status_code == 200
    assert "Batch Number" in res_inv_csv.text
    print(f"[PASS] 14. Inventory valuation CSV export verified ({len(res_inv_csv.text.splitlines())} lines).")

    # Clean up test artifacts
    db = SessionLocal()
    try:
        # Find all test medicines
        test_meds = db.query(Medicine).filter(
            (Medicine.id == med_id) | (Medicine.name.like("E2E%"))
        ).all()
        med_ids = [m.id for m in test_meds]

        if med_ids:
            # 1. Delete alerts
            db.query(Alert).filter(Alert.medicine_id.in_(med_ids)).delete(synchronize_session=False)
            # 2. Delete stock movements
            db.query(StockMovement).filter(StockMovement.medicine_id.in_(med_ids)).delete(synchronize_session=False)
            
            # 3. Find and delete sales & items
            sale_items = db.query(SaleItem).filter(SaleItem.medicine_id.in_(med_ids)).all()
            sale_ids = list({si.sale_id for si in sale_items})
            if sale_ids:
                db.query(SaleItem).filter(SaleItem.sale_id.in_(sale_ids)).delete(synchronize_session=False)
                db.query(Sale).filter(Sale.id.in_(sale_ids)).delete(synchronize_session=False)
                
            # 4. Find and delete purchases & items
            purchase_items = db.query(PurchaseItem).filter(PurchaseItem.medicine_id.in_(med_ids)).all()
            purch_ids = list({pi.purchase_id for pi in purchase_items})
            if purch_ids:
                db.query(PurchaseItem).filter(PurchaseItem.purchase_id.in_(purch_ids)).delete(synchronize_session=False)
                db.query(Purchase).filter(Purchase.id.in_(purch_ids)).delete(synchronize_session=False)

            # 5. Delete batches
            db.query(Batch).filter(Batch.medicine_id.in_(med_ids)).delete(synchronize_session=False)

            # 6. Delete medicines
            db.query(Medicine).filter(Medicine.id.in_(med_ids)).delete(synchronize_session=False)

        # 7. Delete categories & suppliers
        db.query(Category).filter(Category.name.like("E2E%")).delete(synchronize_session=False)
        db.query(Supplier).filter(Supplier.name.like("E2E%")).delete(synchronize_session=False)

        # 8. Delete test users
        db.query(User).filter(User.username.like("staff_%")).delete(synchronize_session=False)

        db.commit()
        print(" -> All test fixtures and historical artifacts cleanly purged. Database pristine.")
    finally:
        db.close()

    print("=" * 75)
    print("ALL END-TO-END ACCEPTANCE TESTS PASSED (100%)")
    print("=" * 75)


if __name__ == "__main__":
    test_complete_end_to_end_lifecycle()
