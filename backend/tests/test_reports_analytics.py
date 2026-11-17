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


def test_reports_and_analytics_reconciliation():
    print("=" * 75)
    print("TESTING REPORTS & ANALYTICS: MULTI-TIMEFRAME RECONCILIATION & CSV EXPORTS")
    print("=" * 75)

    # 1. Admin Login
    res_login = client.post("/api/auth/login", json={"username": "admin", "password": "Admin@12345"})
    assert res_login.status_code == 200
    token = res_login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    ts = int(time.time())

    # 2. Setup Fixtures: Category, 2 Suppliers, 2 Medicines
    res_cat = client.post("/api/categories", json={"name": f"Analytics Test Cat {ts}"}, headers=headers)
    assert res_cat.status_code == 201
    cat_id = res_cat.json()["id"]

    res_sup1 = client.post("/api/suppliers", json={
        "name": f"Analytics Pharma Vendor A {ts}",
        "phone": "555-8801",
        "contact_person": "Vendor Rep A"
    }, headers=headers)
    sup1_id = res_sup1.json()["id"]

    res_sup2 = client.post("/api/suppliers", json={
        "name": f"Analytics Pharma Vendor B {ts}",
        "phone": "555-8802",
        "contact_person": "Vendor Rep B"
    }, headers=headers)
    sup2_id = res_sup2.json()["id"]

    res_med1 = client.post("/api/medicines", json={
        "name": f"Analytics Med Alpha {ts}",
        "category_id": cat_id,
        "reorder_threshold": 20
    }, headers=headers)
    med1_id = res_med1.json()["id"]

    res_med2 = client.post("/api/medicines", json={
        "name": f"Analytics Med Beta {ts}",
        "category_id": cat_id,
        "reorder_threshold": 10
    }, headers=headers)
    med2_id = res_med2.json()["id"]

    today = date.today()

    # 3. Create Purchases across suppliers
    # Purchase 1 from Supplier 1: 50 units Med 1 ($4.00 cost, $10.00 sell)
    # Expiring in 60 days (Near Expiry)
    p1_payload = {
        "supplier_id": sup1_id,
        "invoice_number": f"PO-AN1-{ts}",
        "items": [
            {
                "medicine_id": med1_id,
                "batch_number": f"BAT-A1-{ts}",
                "expiry_date": (today + timedelta(days=60)).isoformat(),
                "unit_cost": 4.00,
                "selling_price": 10.00,
                "quantity": 50
            }
        ]
    }
    res_p1 = client.post("/api/purchases", json=p1_payload, headers=headers)
    assert res_p1.status_code == 201
    po1_id = res_p1.json()["id"]

    # Purchase 2 from Supplier 2: 40 units Med 2 ($5.00 cost, $12.00 sell)
    # Expiring in 300 days (Long term)
    p2_payload = {
        "supplier_id": sup2_id,
        "invoice_number": f"PO-AN2-{ts}",
        "items": [
            {
                "medicine_id": med2_id,
                "batch_number": f"BAT-B1-{ts}",
                "expiry_date": (today + timedelta(days=300)).isoformat(),
                "unit_cost": 5.00,
                "selling_price": 12.00,
                "quantity": 40
            }
        ]
    }
    res_p2 = client.post("/api/purchases", json=p2_payload, headers=headers)
    assert res_p2.status_code == 201
    po2_id = res_p2.json()["id"]

    print("[PASS] 1. Test purchases recorded across 2 suppliers.")

    # 4. Create Sales (Checkout 20 units of Med 1 -> $200.00 revenue)
    # Med 1 sells 20 units (Fast moving), Med 2 sells 0 units (Slow moving)
    sale_payload = {
        "customer_name": f"Analytics Customer {ts}",
        "payment_method": "cash",
        "items": [
            {
                "medicine_id": med1_id,
                "quantity": 20
            }
        ]
    }
    res_sale = client.post("/api/sales", json=sale_payload, headers=headers)
    assert res_sale.status_code == 201
    sale_id = res_sale.json()["id"]
    print("[PASS] 2. Test sale processed via FEFO.")

    try:
        # -------------------------------------------------------------
        # TEST A: Sales Analytics (Daily, Weekly, Monthly)
        # -------------------------------------------------------------
        res_sales_rep = client.get("/api/reports/sales?days=30", headers=headers)
        assert res_sales_rep.status_code == 200
        sales_rep = res_sales_rep.json()

        assert sales_rep["today"]["revenue"] >= 200.00
        assert sales_rep["today"]["invoices"] >= 1
        assert sales_rep["weekly"]["revenue"] >= sales_rep["today"]["revenue"]
        assert sales_rep["monthly"]["revenue"] >= sales_rep["weekly"]["revenue"]
        assert len(sales_rep["daily_trend"]) >= 1
        assert any(pm["method"] == "cash" for pm in sales_rep["payment_methods"])
        print("[PASS] Test A: Multi-timeframe sales analytics (Daily, Weekly, Monthly, Trend) verified.")

        # -------------------------------------------------------------
        # TEST B: Purchase History Analytics & Supplier Spend
        # -------------------------------------------------------------
        res_purch_rep = client.get("/api/reports/purchases?days=30", headers=headers)
        assert res_purch_rep.status_code == 200
        purch_rep = res_purch_rep.json()

        assert purch_rep["total_orders"] >= 2
        # Spend should include PO1 ($200.00) + PO2 ($200.00) = $400.00
        assert purch_rep["total_spend"] >= 400.00
        assert len(purch_rep["daily_trend"]) >= 1
        assert len(purch_rep["top_suppliers"]) >= 2
        print("[PASS] Test B: Purchase history and procurement spend analytics verified.")

        # -------------------------------------------------------------
        # TEST C: Inventory Valuation & Near-Expiry At Risk
        # -------------------------------------------------------------
        res_inv = client.get("/api/inventory/summary", headers=headers)
        assert res_inv.status_code == 200
        inv_data = res_inv.json()

        # Med 1: 30 units remaining * $4.00 = $120.00 (expiring in 60d <= 90d near-cutoff)
        # Med 2: 40 units remaining * $5.00 = $200.00 (expiring in 300d)
        # Total purchase valuation >= $320.00
        assert inv_data["inventory_purchase_value"] >= 320.00
        assert inv_data["inventory_selling_value"] > inv_data["inventory_purchase_value"]
        assert inv_data["potential_profit"] == round(inv_data["inventory_selling_value"] - inv_data["inventory_purchase_value"], 2)
        assert inv_data["near_expiry_valuation"] >= 120.00
        assert inv_data["near_expiry_batches_count"] >= 1
        print("[PASS] Test C: Inventory valuations (Purchase, Retail, Margin, Near-Expiry Risk) verified.")

        # -------------------------------------------------------------
        # TEST D: Fast-Moving & Slow-Moving Velocity
        # -------------------------------------------------------------
        res_vel = client.get("/api/reports/movement-velocity?limit=10", headers=headers)
        assert res_vel.status_code == 200
        vel_data = res_vel.json()

        fast_med_ids = [m["medicine_id"] for m in vel_data["fast_moving"]]
        assert med1_id in fast_med_ids, f"Expected Med 1 ({med1_id}) in fast moving: {fast_med_ids}"

        slow_med_ids = [m["medicine_id"] for m in vel_data["slow_moving"]]
        assert med2_id in slow_med_ids, f"Expected Med 2 ({med2_id}) in slow moving: {slow_med_ids}"
        print("[PASS] Test D: Fast-moving and slow-moving turnover velocity verified.")

        # -------------------------------------------------------------
        # TEST E: Cross-Supplier Performance Matrix
        # -------------------------------------------------------------
        res_sup_rep = client.get("/api/reports/suppliers", headers=headers)
        assert res_sup_rep.status_code == 200
        sup_matrix = res_sup_rep.json()

        matrix_sup1 = next(s for s in sup_matrix if s["supplier_id"] == sup1_id)
        assert matrix_sup1["total_orders"] >= 1
        assert matrix_sup1["total_spend"] >= 200.00
        assert matrix_sup1["batches_supplied"] >= 1
        assert matrix_sup1["active_stock_units"] >= 30

        matrix_sup2 = next(s for s in sup_matrix if s["supplier_id"] == sup2_id)
        assert matrix_sup2["total_orders"] >= 1
        assert matrix_sup2["total_spend"] >= 200.00
        assert matrix_sup2["active_stock_units"] >= 40
        print("[PASS] Test E: Cross-supplier performance matrix verified.")

        # -------------------------------------------------------------
        # TEST F: All 4 CSV Export Endpoints
        # -------------------------------------------------------------
        res_sales_csv = client.get("/api/reports/export/sales-csv", headers=headers)
        assert res_sales_csv.status_code == 200
        assert "Invoice Number,Sale Date,Customer Name" in res_sales_csv.text

        res_inv_csv = client.get("/api/reports/export/inventory-csv", headers=headers)
        assert res_inv_csv.status_code == 200
        assert "Medicine Name,Batch Number,Category" in res_inv_csv.text

        res_purch_csv = client.get("/api/reports/export/purchases-csv", headers=headers)
        assert res_purch_csv.status_code == 200
        assert "Invoice Number,Purchase Date,Supplier Name" in res_purch_csv.text

        res_sup_csv = client.get("/api/reports/export/suppliers-csv", headers=headers)
        assert res_sup_csv.status_code == 200
        assert "Supplier ID,Supplier Name,Contact Person" in res_sup_csv.text

        print("[PASS] Test F: All 4 CSV report exports (Sales, Inventory, Purchases, Suppliers) verified.")

        print("=" * 75)
        print("ALL REPORTS & ANALYTICS RECONCILIATION TESTS PASSED (100%)")
        print("=" * 75)

    finally:
        # Clean up fixtures
        db = SessionLocal()
        try:
            db.query(StockMovement).filter(StockMovement.medicine_id.in_([med1_id, med2_id])).delete(synchronize_session=False)
            db.query(SaleItem).filter(SaleItem.sale_id == sale_id).delete(synchronize_session=False)
            db.query(Sale).filter(Sale.id == sale_id).delete(synchronize_session=False)

            db.query(PurchaseItem).filter(PurchaseItem.purchase_id.in_([po1_id, po2_id])).delete(synchronize_session=False)
            db.query(Purchase).filter(Purchase.id.in_([po1_id, po2_id])).delete(synchronize_session=False)

            db.query(Batch).filter(Batch.medicine_id.in_([med1_id, med2_id])).delete(synchronize_session=False)
            db.query(Medicine).filter(Medicine.id.in_([med1_id, med2_id])).delete(synchronize_session=False)

            db.query(Supplier).filter(Supplier.id.in_([sup1_id, sup2_id])).delete(synchronize_session=False)
            db.query(Category).filter(Category.id == cat_id).delete(synchronize_session=False)
            db.commit()
            print(" -> Analytics test fixtures cleanly purged from database.")
        finally:
            db.close()


if __name__ == "__main__":
    test_reports_and_analytics_reconciliation()
