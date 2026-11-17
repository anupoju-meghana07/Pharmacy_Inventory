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
    Purchase, PurchaseItem, Sale, SaleItem, StockMovement, Alert
)

client = TestClient(app)


def test_audit_all_backend_endpoints():
    print("=" * 80)
    print("QUALITY AUDIT: TESTING ALL BACKEND API ENDPOINTS")
    print("=" * 80)

    # 1. System Health
    res_root = client.get("/")
    assert res_root.status_code == 200, f"Root failed: {res_root.text}"
    assert res_root.json()["status"] == "online"
    print("[PASS] GET /: 200 OK (System online)")

    res_db = client.get("/db-health")
    assert res_db.status_code == 200, f"DB Health failed: {res_db.text}"
    assert res_db.json()["status"] == "healthy"
    print("[PASS] GET /db-health: 200 OK (MySQL database healthy)")

    # 2. Authentication
    res_login = client.post("/api/auth/login", json={"username": "admin", "password": "Admin@12345"})
    assert res_login.status_code == 200, f"Login failed: {res_login.text}"
    admin_token = res_login.json()["access_token"]
    admin_headers = {"Authorization": f"Bearer {admin_token}"}
    print("[PASS] POST /api/auth/login: 200 OK (JWT issued)")

    res_me = client.get("/api/auth/me", headers=admin_headers)
    assert res_me.status_code == 200
    assert res_me.json()["username"] == "admin"
    print("[PASS] GET /api/auth/me: 200 OK (User profile retrieved)")

    ts = int(time.time())

    # 3. Users Management (Admin only)
    res_users = client.get("/api/users", headers=admin_headers)
    assert res_users.status_code == 200
    assert "items" in res_users.json()
    print("[PASS] GET /api/users: 200 OK")

    test_user_payload = {
        "username": f"audit_pharma_{ts}",
        "email": f"audit_pharma_{ts}@example.com",
        "full_name": "Audit Test Pharmacist",
        "role": "pharmacist",
        "password": "Password@123"
    }
    res_create_user = client.post("/api/users", json=test_user_payload, headers=admin_headers)
    assert res_create_user.status_code == 201
    created_user_id = res_create_user.json()["id"]
    print(f"[PASS] POST /api/users: 201 Created (User ID: {created_user_id})")

    res_get_user = client.get(f"/api/users/{created_user_id}", headers=admin_headers)
    assert res_get_user.status_code == 200
    assert res_get_user.json()["username"] == test_user_payload["username"]
    print(f"[PASS] GET /api/users/{created_user_id}: 200 OK")

    res_put_user = client.put(f"/api/users/{created_user_id}", json={"full_name": "Updated Audit Pharmacist"}, headers=admin_headers)
    assert res_put_user.status_code == 200
    assert res_put_user.json()["full_name"] == "Updated Audit Pharmacist"
    print(f"[PASS] PUT /api/users/{created_user_id}: 200 OK")

    res_del_user = client.delete(f"/api/users/{created_user_id}", headers=admin_headers)
    assert res_del_user.status_code == 200
    print(f"[PASS] DELETE /api/users/{created_user_id}: 200 OK")

    # 4. Categories Management
    res_cat_list = client.get("/api/categories")
    assert res_cat_list.status_code == 200
    print("[PASS] GET /api/categories: 200 OK")

    res_cat_create = client.post("/api/categories", json={"name": f"Audit Category {ts}", "description": "Audit testing"}, headers=admin_headers)
    assert res_cat_create.status_code == 201
    cat_id = res_cat_create.json()["id"]
    print(f"[PASS] POST /api/categories: 201 Created (Category ID: {cat_id})")

    res_cat_get = client.get(f"/api/categories/{cat_id}")
    assert res_cat_get.status_code == 200
    print(f"[PASS] GET /api/categories/{cat_id}: 200 OK")

    res_cat_put = client.put(f"/api/categories/{cat_id}", json={"description": "Updated category description"}, headers=admin_headers)
    assert res_cat_put.status_code == 200
    print(f"[PASS] PUT /api/categories/{cat_id}: 200 OK")

    # 5. Suppliers Management
    res_sup_list = client.get("/api/suppliers")
    assert res_sup_list.status_code == 200
    print("[PASS] GET /api/suppliers: 200 OK")

    res_sup_create = client.post("/api/suppliers", json={
        "name": f"Audit Supplier {ts}",
        "contact_person": "Audit Agent",
        "phone": "555-0999",
        "email": f"vendor_{ts}@example.com"
    }, headers=admin_headers)
    assert res_sup_create.status_code == 201
    sup_id = res_sup_create.json()["id"]
    print(f"[PASS] POST /api/suppliers: 201 Created (Supplier ID: {sup_id})")

    res_sup_get = client.get(f"/api/suppliers/{sup_id}")
    assert res_sup_get.status_code == 200
    print(f"[PASS] GET /api/suppliers/{sup_id}: 200 OK")

    res_sup_perf = client.get(f"/api/suppliers/{sup_id}/performance")
    assert res_sup_perf.status_code == 200
    print(f"[PASS] GET /api/suppliers/{sup_id}/performance: 200 OK")

    res_sup_put = client.put(f"/api/suppliers/{sup_id}", json={"contact_person": "Updated Vendor Lead"}, headers=admin_headers)
    assert res_sup_put.status_code == 200
    print(f"[PASS] PUT /api/suppliers/{sup_id}: 200 OK")

    # 6. Medicines Management
    res_med_list = client.get("/api/medicines")
    assert res_med_list.status_code == 200
    print("[PASS] GET /api/medicines: 200 OK")

    res_med_create = client.post("/api/medicines", json={
        "name": f"Audit Med Compound {ts}",
        "generic_name": "Audit Generic",
        "category_id": cat_id,
        "reorder_threshold": 15
    }, headers=admin_headers)
    assert res_med_create.status_code == 201
    med_id = res_med_create.json()["id"]
    print(f"[PASS] POST /api/medicines: 201 Created (Medicine ID: {med_id})")

    res_med_get = client.get(f"/api/medicines/{med_id}")
    assert res_med_get.status_code == 200
    print(f"[PASS] GET /api/medicines/{med_id}: 200 OK")

    res_med_put = client.put(f"/api/medicines/{med_id}", json={"reorder_threshold": 20}, headers=admin_headers)
    assert res_med_put.status_code == 200
    print(f"[PASS] PUT /api/medicines/{med_id}: 200 OK")

    # 7. Batches Management
    res_batch_list = client.get("/api/batches")
    assert res_batch_list.status_code == 200
    print("[PASS] GET /api/batches: 200 OK")

    future_exp = (date.today() + timedelta(days=180)).isoformat()
    res_batch_create = client.post("/api/batches", json={
        "batch_number": f"BAT-AUD-{ts}-1",
        "medicine_id": med_id,
        "supplier_id": sup_id,
        "expiry_date": future_exp,
        "purchase_price": "10.00",
        "selling_price": "15.00",
        "initial_quantity": 50,
        "available_quantity": 50
    }, headers=admin_headers)
    assert res_batch_create.status_code == 201
    batch_id = res_batch_create.json()["id"]
    print(f"[PASS] POST /api/batches: 201 Created (Batch ID: {batch_id})")

    res_batch_get = client.get(f"/api/batches/{batch_id}")
    assert res_batch_get.status_code == 200
    print(f"[PASS] GET /api/batches/{batch_id}: 200 OK")

    res_batch_fefo = client.get(f"/api/batches/fefo/{med_id}")
    assert res_batch_fefo.status_code == 200
    assert len(res_batch_fefo.json()) >= 1
    print(f"[PASS] GET /api/batches/fefo/{med_id}: 200 OK")

    res_batch_put = client.put(f"/api/batches/{batch_id}", json={"selling_price": "16.50"}, headers=admin_headers)
    assert res_batch_put.status_code == 200
    print(f"[PASS] PUT /api/batches/{batch_id}: 200 OK")

    # 8. Purchases Management
    res_purchases_list = client.get("/api/purchases")
    assert res_purchases_list.status_code == 200
    print("[PASS] GET /api/purchases: 200 OK")

    res_purchase_create = client.post("/api/purchases", json={
        "supplier_id": sup_id,
        "invoice_number": f"PO-AUD-{ts}",
        "items": [
            {
                "medicine_id": med_id,
                "batch_number": f"BAT-AUD-{ts}-2",
                "expiry_date": (date.today() + timedelta(days=240)).isoformat(),
                "unit_cost": "10.00",
                "selling_price": "16.50",
                "quantity": 30
            }
        ]
    }, headers=admin_headers)
    assert res_purchase_create.status_code == 201
    purchase_id = res_purchase_create.json()["id"]
    print(f"[PASS] POST /api/purchases: 201 Created (Purchase ID: {purchase_id})")

    res_purchase_get = client.get(f"/api/purchases/{purchase_id}")
    assert res_purchase_get.status_code == 200
    print(f"[PASS] GET /api/purchases/{purchase_id}: 200 OK")

    # 9. Sales & Billing Management
    res_sales_list = client.get("/api/sales")
    assert res_sales_list.status_code == 200
    print("[PASS] GET /api/sales: 200 OK")

    res_sale_create = client.post("/api/sales", json={
        "customer_name": "Audit Walk-in Patient",
        "payment_method": "cash",
        "items": [
            {
                "medicine_id": med_id,
                "quantity": 5
            }
        ]
    }, headers=admin_headers)
    assert res_sale_create.status_code == 201
    sale_id = res_sale_create.json()["id"]
    print(f"[PASS] POST /api/sales: 201 Created (Sale ID: {sale_id}, Invoice: {res_sale_create.json()['invoice_number']})")

    res_sale_get = client.get(f"/api/sales/{sale_id}")
    assert res_sale_get.status_code == 200
    print(f"[PASS] GET /api/sales/{sale_id}: 200 OK")

    # 10. Inventory & Stock Movements
    res_inv_summary = client.get("/api/inventory/summary")
    assert res_inv_summary.status_code == 200
    assert "total_stock_units" in res_inv_summary.json()
    print("[PASS] GET /api/inventory/summary: 200 OK")

    res_movements = client.get("/api/inventory/movements")
    assert res_movements.status_code == 200
    assert "items" in res_movements.json()
    print("[PASS] GET /api/inventory/movements: 200 OK")

    # 11. Alerts Engine
    res_alerts_list = client.get("/api/alerts")
    assert res_alerts_list.status_code == 200
    print("[PASS] GET /api/alerts: 200 OK")

    res_alerts_summary = client.get("/api/alerts/summary")
    assert res_alerts_summary.status_code == 200
    assert "total_active_alerts" in res_alerts_summary.json()
    print("[PASS] GET /api/alerts/summary: 200 OK")

    res_alert_scan = client.post("/api/alerts/scan?near_expiry_days=90", headers=admin_headers)
    assert res_alert_scan.status_code == 200
    print("[PASS] POST /api/alerts/scan: 200 OK")

    # 12. Reports & Analytics
    res_rep_sales = client.get("/api/reports/sales?days=30")
    assert res_rep_sales.status_code == 200
    assert "total_revenue" in res_rep_sales.json()
    print("[PASS] GET /api/reports/sales: 200 OK")

    res_rep_purchases = client.get("/api/reports/purchases?days=30")
    assert res_rep_purchases.status_code == 200
    assert "total_spend" in res_rep_purchases.json()
    print("[PASS] GET /api/reports/purchases: 200 OK")

    res_rep_valuation = client.get("/api/reports/inventory-valuation")
    assert res_rep_valuation.status_code == 200
    assert "inventory_purchase_value" in res_rep_valuation.json()
    print("[PASS] GET /api/reports/inventory-valuation: 200 OK")

    res_rep_velocity = client.get("/api/reports/movement-velocity?limit=10")
    assert res_rep_velocity.status_code == 200
    assert "fast_moving" in res_rep_velocity.json()
    print("[PASS] GET /api/reports/movement-velocity: 200 OK")

    res_rep_suppliers = client.get("/api/reports/suppliers")
    assert res_rep_suppliers.status_code == 200
    assert isinstance(res_rep_suppliers.json(), list)
    print("[PASS] GET /api/reports/suppliers: 200 OK")

    # 13. CSV Exports
    res_csv_sales = client.get("/api/reports/export/sales-csv")
    assert res_csv_sales.status_code == 200
    assert "text/csv" in res_csv_sales.headers["content-type"]
    print("[PASS] GET /api/reports/export/sales-csv: 200 OK (CSV Streamed)")

    res_csv_inv = client.get("/api/reports/export/inventory-csv")
    assert res_csv_inv.status_code == 200
    assert "text/csv" in res_csv_inv.headers["content-type"]
    print("[PASS] GET /api/reports/export/inventory-csv: 200 OK (CSV Streamed)")

    res_csv_purchases = client.get("/api/reports/export/purchases-csv")
    assert res_csv_purchases.status_code == 200
    assert "text/csv" in res_csv_purchases.headers["content-type"]
    print("[PASS] GET /api/reports/export/purchases-csv: 200 OK (CSV Streamed)")

    res_csv_suppliers = client.get("/api/reports/export/suppliers-csv")
    assert res_csv_suppliers.status_code == 200
    assert "text/csv" in res_csv_suppliers.headers["content-type"]
    print("[PASS] GET /api/reports/export/suppliers-csv: 200 OK (CSV Streamed)")

    # 14. Teardown
    db = SessionLocal()
    try:
        db.query(Alert).filter(Alert.medicine_id == med_id).delete(synchronize_session=False)
        db.query(StockMovement).filter(StockMovement.medicine_id == med_id).delete(synchronize_session=False)
        db.query(SaleItem).filter(SaleItem.medicine_id == med_id).delete(synchronize_session=False)
        db.query(Sale).filter(Sale.id == sale_id).delete(synchronize_session=False)
        db.query(PurchaseItem).filter(PurchaseItem.medicine_id == med_id).delete(synchronize_session=False)
        db.query(Purchase).filter(Purchase.id == purchase_id).delete(synchronize_session=False)
        db.query(Batch).filter(Batch.medicine_id == med_id).delete(synchronize_session=False)
        db.query(Medicine).filter(Medicine.id == med_id).delete(synchronize_session=False)
        db.query(Supplier).filter(Supplier.id == sup_id).delete(synchronize_session=False)
        db.query(Category).filter(Category.id == cat_id).delete(synchronize_session=False)
        db.query(User).filter(User.id == created_user_id).delete(synchronize_session=False)
        db.commit()
        print(" -> All audit test fixtures cleanly purged. Database pristine.")
    finally:
        db.close()

    print("=" * 80)
    print("ALL BACKEND API ENDPOINTS TESTED AND VERIFIED (100% PASS)")
    print("=" * 80)


if __name__ == "__main__":
    test_audit_all_backend_endpoints()
