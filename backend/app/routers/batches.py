import math
from typing import Optional, List
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.user import User
from app.schemas.batch import BatchCreate, BatchUpdate, BatchOut, BatchFEFOSelect
from app.schemas.common import PaginatedResponse
from app.services.batch_service import (
    get_batches, get_batch_by_id, get_fefo_batches_for_medicine,
    create_batch, update_batch
)
from app.services.auth_deps import require_pharmacist_or_admin

router = APIRouter(prefix="/api/batches", tags=["Batches"])


@router.get("", response_model=PaginatedResponse[BatchOut])
def list_batches(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    medicine_id: Optional[int] = Query(None),
    supplier_id: Optional[int] = Query(None),
    search: Optional[str] = Query(None),
    is_active: Optional[bool] = Query(None),
    status_filter: Optional[str] = Query(None, description="'available', 'near_expiry', 'expired', 'out_of_stock'"),
    db: Session = Depends(get_db)
):
    """
    Lists inventory batches with days-until-expiry calculations,
    near-expiry filters, expired flags, and search.
    """
    skip = (page - 1) * page_size
    items, total = get_batches(
        db,
        skip=skip,
        limit=page_size,
        medicine_id=medicine_id,
        supplier_id=supplier_id,
        search=search,
        is_active=is_active,
        status_filter=status_filter
    )
    total_pages = math.ceil(total / page_size) if total > 0 else 1
    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages
    }


@router.get("/fefo/{medicine_id}", response_model=List[BatchFEFOSelect])
def list_fefo_batches_for_medicine(
    medicine_id: int,
    db: Session = Depends(get_db)
):
    """
    Returns valid non-expired batches for a medicine sorted strictly by First-Expiry First-Out (FEFO).
    Expired batches are strictly excluded.
    """
    return get_fefo_batches_for_medicine(db, medicine_id)


@router.get("/{batch_id}", response_model=BatchOut)
def read_batch(
    batch_id: int,
    db: Session = Depends(get_db)
):
    """Retrieves batch details by ID."""
    return get_batch_by_id(db, batch_id)


@router.post("", response_model=BatchOut, status_code=status.HTTP_201_CREATED)
def add_batch(
    batch_in: BatchCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_pharmacist_or_admin)
):
    """Creates a new batch record for a medicine. Requires staff credentials."""
    return create_batch(db, batch_in)


@router.put("/{batch_id}", response_model=BatchOut)
def modify_batch(
    batch_id: int,
    batch_in: BatchUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_pharmacist_or_admin)
):
    """Updates batch details or performs manual stock correction. Requires staff credentials."""
    return update_batch(db, batch_id, batch_in)
