from datetime import date
from typing import Optional, Dict, Any, List
from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session
from app.database import get_db
from app.services.inventory_service import get_inventory_summary
from app.services.report_service import (
    get_sales_analytics,
    get_purchase_analytics,
    get_medicine_movement_velocity,
    get_suppliers_performance_report,
    generate_sales_csv,
    generate_inventory_csv,
    generate_purchases_csv,
    generate_suppliers_csv
)

router = APIRouter(prefix="/api/reports", tags=["Reports & Analytics"])


@router.get("/sales")
def read_sales_analytics(
    days: int = Query(30, ge=1, le=365),
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    db: Session = Depends(get_db)
) -> Dict[str, Any]:
    """Returns aggregated revenue, daily/weekly/monthly metrics, and daily trends."""
    return get_sales_analytics(db, days=days, start_date=start_date, end_date=end_date)


@router.get("/purchases")
def read_purchase_analytics(
    days: int = Query(30, ge=1, le=365),
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    db: Session = Depends(get_db)
) -> Dict[str, Any]:
    """Returns purchase expenditure analytics, daily spend trend, and supplier breakdown."""
    return get_purchase_analytics(db, days=days, start_date=start_date, end_date=end_date)


@router.get("/movement-velocity")
def read_movement_velocity(
    limit: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db)
) -> Dict[str, Any]:
    """Returns top fast-moving and slow-moving medicines based on sales volume."""
    return get_medicine_movement_velocity(db, limit=limit)


@router.get("/suppliers")
def read_suppliers_report(
    db: Session = Depends(get_db)
) -> List[Dict[str, Any]]:
    """Returns cross-supplier performance evaluation across procurement, spend, and stock."""
    return get_suppliers_performance_report(db)


@router.get("/inventory-valuation")
def read_inventory_valuation_report(
    db: Session = Depends(get_db)
) -> Dict[str, Any]:
    """Returns real-time inventory valuations, unit totals, near-expiry capital risk, and potential profit."""
    return get_inventory_summary(db)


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


@router.get("/export/purchases-csv")
def export_purchases_csv_report(
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    db: Session = Depends(get_db)
):
    """Exports purchase orders and procurement spend as a downloadable CSV."""
    csv_content = generate_purchases_csv(db, start_date=start_date, end_date=end_date)
    filename = f"purchases_report_{date.today().strftime('%Y%m%d')}.csv"
    return Response(
        content=csv_content,
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


@router.get("/export/suppliers-csv")
def export_suppliers_csv_report(
    db: Session = Depends(get_db)
):
    """Exports supplier performance metrics as a downloadable CSV."""
    csv_content = generate_suppliers_csv(db)
    filename = f"suppliers_report_{date.today().strftime('%Y%m%d')}.csv"
    return Response(
        content=csv_content,
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )
