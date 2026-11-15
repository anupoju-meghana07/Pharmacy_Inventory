from datetime import date
from typing import Optional, Dict, Any
from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session
from app.database import get_db
from app.services.report_service import (
    get_sales_analytics, get_medicine_movement_velocity,
    generate_sales_csv, generate_inventory_csv
)

router = APIRouter(prefix="/api/reports", tags=["Reports & Analytics"])


@router.get("/sales")
def read_sales_analytics(
    days: int = Query(30, ge=1, le=365),
    db: Session = Depends(get_db)
) -> Dict[str, Any]:
    """Returns aggregated revenue, transaction volume, and daily trends for charts."""
    return get_sales_analytics(db, days=days)


@router.get("/movement-velocity")
def read_movement_velocity(
    limit: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db)
) -> Dict[str, Any]:
    """Returns top fast-moving and slow-moving medicines based on sales volume."""
    return get_medicine_movement_velocity(db, limit=limit)


@router.get("/export/sales-csv")
def export_sales_csv_report(
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    db: Session = Depends(get_db)
):
    """Exports sales invoice transactions as a downloadable CSV spreadsheet."""
    csv_content = generate_sales_csv(db, start_date=start_date, end_date=end_date)
    filename = f"sales_report_{date.today().strftime('%Y%m%d')}.csv"
    return Response(
        content=csv_content,
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


@router.get("/export/inventory-csv")
def export_inventory_csv_report(
    db: Session = Depends(get_db)
):
    """Exports batch-level inventory valuation and expiry report as a downloadable CSV."""
    csv_content = generate_inventory_csv(db)
    filename = f"inventory_report_{date.today().strftime('%Y%m%d')}.csv"
    return Response(
        content=csv_content,
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )
