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
    Purchase, PurchaseItem, Sale, SaleItem, StockMovement, Alert
)

client = TestClient(app)


def test_full_pharmacy_api_lifecycle():
    # 1. System Health
    res = client.get("/")
    assert res.status_code == 200
    assert res.json()["status"] == "online"

    res = client.get("/db-health")
    assert res.status_code == 200
    assert res.json()["status"] == "healthy"

    # 2. Authentication
    login_payload = {"username": "admin", "password": "Admin@12345"}
    res = client.post("/api/auth/login", json=login_payload)
    assert res.status_code == 200
    token = res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    res = client.get("/api/auth/me", headers=headers)
    assert res.status_code == 200
    assert res.json()["username"] == "admin"

    # 3. Categories
    cat_payload = {"name": "Test Category CI", "description": "Continuous Integration Test"}
    res = client.post("/api/categories", json=cat_payload, headers=headers)
    assert res.status_code == 201
    cat_id = res.json()["id"]

    # 4. Suppliers
    sup_payload = {
        "name": "Test Global Supply Ltd",
        "phone": "+1-800-555-0188"
    }
    res = client.post("/api/suppliers", json=sup_payload, headers=headers)
    assert res.status_code == 201
    sup_id = res.json()["id"]

    # 5. Medicines
    med_payload = {
        "name": "Azithromycin 250mg CI",
        "category_id": cat_id,
        "reorder_threshold": 10
    }
    res = client.post("/api/medicines", json=med_payload, headers=headers)
    assert res.status_code == 201
    med_id = res.json()["id"]

    # 6. Purchase with 2 Batches
    exp_batch1 = (date.today() + timedelta(days=45)).strftime("%Y-%m-%d")
    exp_batch2 = (date.today() + timedelta(days=300)).strftime("%Y-%m-%d")

    purchase_payload = {
        "invoice_number": f"PO-CI-{date.today().strftime('%Y%m%d%H%M%S')}",
        "supplier_id": sup_id,
        "items": [
            {
                "medicine_id": med_id,
                "batch_number": "AZI-CI-01",
                "expiry_date": exp_batch1,
                "quantity": 30,
                "unit_cost": 3.00,
                "selling_price": 6.00
            },
            {
                "medicine_id": med_id,
                "batch_number": "AZI-CI-02",
                "expiry_date": exp_batch2,
                "quantity": 50,
                "unit_cost": 2.80,
                "selling_price": 6.50
            }
        ]
    }
    res = client.post("/api/purchases", json=purchase_payload, headers=headers)
    assert res.status_code == 201
    purchase_id = res.json()["id"]

    # 7. FEFO Check
    res = client.get(f"/api/batches/fefo/{med_id}", headers=headers)
    assert res.status_code == 200
    batches = res.json()
    assert len(batches) == 2
    assert batches[0]["batch_number"] == "AZI-CI-01"

    # 8. FEFO Sale Deduction
    sale_payload = {
        "customer_name": "Test Customer",
        "payment_method": "cash",
        "items": [{"medicine_id": med_id, "quantity": 40}]  # 30 from AZI-CI-01, 10 from AZI-CI-02
    }
    res = client.post("/api/sales", json=sale_payload, headers=headers)
    assert res.status_code == 201
    sale_id = res.json()["id"]

    # 9. Inventory & Reports
    res = client.get("/api/inventory/summary", headers=headers)
    assert res.status_code == 200
    assert res.json()["total_stock_units"] > 0

    res = client.get("/api/reports/sales", headers=headers)
    assert res.status_code == 200

    # Cleanup
    db = SessionLocal()
    try:
        db.query(Alert).filter(Alert.medicine_id == med_id).delete()
        db.query(SaleItem).filter(SaleItem.sale_id == sale_id).delete()
        db.query(Sale).filter(Sale.id == sale_id).delete()
        db.query(StockMovement).filter(StockMovement.medicine_id == med_id).delete()
        db.query(PurchaseItem).filter(PurchaseItem.purchase_id == purchase_id).delete()
        db.query(Purchase).filter(Purchase.id == purchase_id).delete()
        db.query(Batch).filter(Batch.medicine_id == med_id).delete()
        db.query(Medicine).filter(Medicine.id == med_id).delete()
        db.query(Supplier).filter(Supplier.id == sup_id).delete()
        db.query(Category).filter(Category.id == cat_id).delete()
        db.commit()
    finally:
        db.close()


if __name__ == "__main__":
    test_full_pharmacy_api_lifecycle()
    print("Regression tests passed successfully!")
