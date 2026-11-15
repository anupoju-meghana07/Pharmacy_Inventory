import io
import csv
from datetime import datetime, date, timedelta
from typing import Dict, Any, List, Optional
from sqlalchemy.orm import Session
from sqlalchemy import func, desc, asc
from app.models.sale import Sale, SaleItem, SaleStatus
from app.models.purchase import Purchase
from app.models.medicine import Medicine
from app.models.batch import Batch
from app.models.supplier import Supplier


def get_sales_analytics(db: Session, days: int = 30) -> Dict[str, Any]:
    """Generates sales aggregations, daily trends, and revenue metrics."""
    today = date.today()
    start_date = today - timedelta(days=days)

    sales_query = db.query(Sale).filter(
        Sale.status == SaleStatus.COMPLETED,
        Sale.sale_date >= start_date
    )

    total_sales_count = sales_query.count()
    total_revenue = db.query(func.coalesce(func.sum(Sale.total_amount), 0.0)).filter(
        Sale.status == SaleStatus.COMPLETED,
        Sale.sale_date >= start_date
    ).scalar()

    # Today's sales
    today_sales_count = db.query(Sale).filter(
        Sale.status == SaleStatus.COMPLETED,
        func.date(Sale.sale_date) == today
    ).count()

    today_revenue = db.query(func.coalesce(func.sum(Sale.total_amount), 0.0)).filter(
        Sale.status == SaleStatus.COMPLETED,
        func.date(Sale.sale_date) == today
    ).scalar()

    # Daily aggregation for charts
    daily_records = db.query(
        func.date(Sale.sale_date).label("date"),
        func.count(Sale.id).label("invoices"),
        func.coalesce(func.sum(Sale.total_amount), 0.0).label("revenue")
    ).filter(
        Sale.status == SaleStatus.COMPLETED,
        Sale.sale_date >= start_date
    ).group_by(func.date(Sale.sale_date)).order_by(asc("date")).all()

    daily_chart = [
        {"date": str(rec.date), "invoices": int(rec.invoices), "revenue": round(float(rec.revenue), 2)}
        for rec in daily_records
    ]

    return {
        "period_days": days,
        "total_invoices": total_sales_count,
        "total_revenue": round(float(total_revenue), 2),
        "today_invoices": today_sales_count,
        "today_revenue": round(float(today_revenue), 2),
        "daily_trend": daily_chart
    }


def get_medicine_movement_velocity(db: Session, limit: int = 10) -> Dict[str, Any]:
    """Calculates fast-moving and slow-moving medicines based on sales volume."""
    fast_moving_query = db.query(
        Medicine.id,
        Medicine.name,
        func.coalesce(func.sum(SaleItem.quantity), 0).label("units_sold"),
        func.coalesce(func.sum(SaleItem.total_price), 0.0).label("revenue_generated")
    ).join(SaleItem, Medicine.id == SaleItem.medicine_id).join(
        Sale, SaleItem.sale_id == Sale.id
    ).filter(
        Sale.status == SaleStatus.COMPLETED
    ).group_by(Medicine.id, Medicine.name).order_by(desc("units_sold")).limit(limit).all()

    fast_moving = [
        {
            "medicine_id": row.id,
            "medicine_name": row.name,
            "units_sold": int(row.units_sold),
            "revenue": round(float(row.revenue_generated), 2)
        }
        for row in fast_moving_query
    ]

    # Medicines with lowest or zero sales
    all_meds = db.query(Medicine).filter(Medicine.is_active == True).all()
    slow_moving = []
    sold_ids = {row.id for row in fast_moving_query}
    for med in all_meds:
        if med.id not in sold_ids:
            slow_moving.append({
                "medicine_id": med.id,
                "medicine_name": med.name,
                "units_sold": 0,
                "revenue": 0.0
            })
        if len(slow_moving) >= limit:
            break

    return {
        "fast_moving": fast_moving,
        "slow_moving": slow_moving
    }


def generate_sales_csv(db: Session, start_date: Optional[date] = None, end_date: Optional[date] = None) -> str:
    """Generates CSV string of sales transactions."""
    query = db.query(Sale).filter(Sale.status == SaleStatus.COMPLETED)
    if start_date:
        query = query.filter(func.date(Sale.sale_date) >= start_date)
    if end_date:
        query = query.filter(func.date(Sale.sale_date) <= end_date)

    sales = query.order_by(Sale.sale_date.desc()).all()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "Invoice Number", "Sale Date", "Customer Name", "Customer Phone",
        "Subtotal", "Discount", "Tax", "Total Amount", "Payment Method", "Status"
    ])

    for s in sales:
        writer.writerow([
            s.invoice_number,
            s.sale_date.strftime("%Y-%m-%d %H:%M:%S") if s.sale_date else "",
            s.customer_name or "Walk-in",
            s.customer_phone or "",
            f"{float(s.subtotal):.2f}",
            f"{float(s.discount):.2f}",
            f"{float(s.tax):.2f}",
            f"{float(s.total_amount):.2f}",
            s.payment_method.value if hasattr(s.payment_method, "value") else str(s.payment_method),
            s.status.value if hasattr(s.status, "value") else str(s.status)
        ])

    return output.getvalue()


def generate_inventory_csv(db: Session) -> str:
    """Generates CSV string of current batch-level stock."""
    batches = db.query(Batch).filter(Batch.is_active == True).order_by(Batch.medicine_id, Batch.expiry_date.asc()).all()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "Medicine Name", "Batch Number", "Category", "Supplier",
        "Mfg Date", "Expiry Date", "Available Qty", "Initial Qty",
        "Purchase Price", "Selling Price", "Valuation (Purchase)"
    ])

    for b in batches:
        med_name = b.medicine.name if b.medicine else ""
        cat_name = b.medicine.category.name if b.medicine and b.medicine.category else ""
        sup_name = b.supplier.name if b.supplier else "N/A"
        val = float(b.available_quantity) * float(b.purchase_price)

        writer.writerow([
            med_name,
            b.batch_number,
            cat_name,
            sup_name,
            b.manufacturing_date.strftime("%Y-%m-%d") if b.manufacturing_date else "",
            b.expiry_date.strftime("%Y-%m-%d") if b.expiry_date else "",
            b.available_quantity,
            b.initial_quantity,
            f"{float(b.purchase_price):.2f}",
            f"{float(b.selling_price):.2f}",
            f"{val:.2f}"
        ])

    return output.getvalue()
