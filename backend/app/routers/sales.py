import math
from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.user import User
from app.models.sale import PaymentMethod, SaleStatus
from app.schemas.sale import SaleCreate, SaleOut
from app.schemas.common import PaginatedResponse
from app.services.sale_service import get_sales, get_sale_by_id, process_sale_transaction
from app.services.auth_deps import require_pharmacist_or_admin

router = APIRouter(prefix="/api/sales", tags=["Sales & Billing"])


@router.get("", response_model=PaginatedResponse[SaleOut])
def list_sales(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    search: Optional[str] = Query(None),
    payment_method: Optional[PaymentMethod] = Query(None),
    status_filter: Optional[SaleStatus] = Query(None),
    start_date: Optional[datetime] = Query(None),
    end_date: Optional[datetime] = Query(None),
    db: Session = Depends(get_db)
):
    """Lists sales invoices with customer search, payment method filtering, and date range filters."""
    skip = (page - 1) * page_size
    items, total = get_sales(
        db,
        skip=skip,
        limit=page_size,
        search=search,
        payment_method=payment_method,
        status_filter=status_filter,
        start_date=start_date,
        end_date=end_date
    )
    total_pages = math.ceil(total / page_size) if total > 0 else 1
    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages
    }


@router.get("/{sale_id}", response_model=SaleOut)
def read_sale(
    sale_id: int,
    db: Session = Depends(get_db)
):
    """Retrieves single sale invoice and line items."""
    return get_sale_by_id(db, sale_id)


@router.post("", response_model=SaleOut, status_code=status.HTTP_201_CREATED)
def checkout_sale(
    sale_in: SaleCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_pharmacist_or_admin)
):
    """
    Executes a pharmacy point-of-sale checkout:
    - Automatically enforces FEFO (First-Expiry First-Out) batch allocation.
    - Strictly blocks expired medicines from being dispensed.
    - Atomically deducts inventory with row-level locks.
    - Generates invoice, audits stock movement, and evaluates low-stock alerts.
    """
    return process_sale_transaction(db, sale_in, current_user)
