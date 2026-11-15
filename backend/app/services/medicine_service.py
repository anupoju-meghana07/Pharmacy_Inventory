from typing import List, Tuple, Optional, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy import or_, func
from fastapi import HTTPException, status
from app.models.medicine import Medicine
from app.models.category import Category
from app.models.batch import Batch
from app.models.sale import SaleItem
from app.models.purchase import PurchaseItem
from app.schemas.medicine import MedicineCreate, MedicineUpdate, MedicineWithStock


def calculate_medicine_stock_info(db: Session, medicine_id: int) -> Dict[str, Any]:
    """Calculates active non-expired stock and active batch count for a medicine."""
    result = db.query(
        func.coalesce(func.sum(Batch.available_quantity), 0).label("total_stock"),
        func.count(Batch.id).label("batch_count")
    ).filter(
        Batch.medicine_id == medicine_id,
        Batch.is_active == True,
        Batch.available_quantity > 0,
        Batch.expiry_date >= func.curdate()
    ).first()

    total_stock = int(result.total_stock) if result else 0
    batch_count = int(result.batch_count) if result else 0
    return {"total_stock": total_stock, "active_batches_count": batch_count}


def get_medicines(
    db: Session,
    skip: int = 0,
    limit: int = 50,
    search: Optional[str] = None,
    category_id: Optional[int] = None,
    is_active: Optional[bool] = None,
    is_low_stock: Optional[bool] = None,
) -> Tuple[List[MedicineWithStock], int]:
    query = db.query(Medicine)
    if is_active is not None:
        query = query.filter(Medicine.is_active == is_active)
    if category_id is not None:
        query = query.filter(Medicine.category_id == category_id)
    if search:
        search_fmt = f"%{search}%"
        query = query.filter(
            or_(
                Medicine.name.ilike(search_fmt),
                Medicine.generic_name.ilike(search_fmt),
                Medicine.brand.ilike(search_fmt),
                Medicine.manufacturer.ilike(search_fmt),
            )
        )

    all_matching = query.order_by(Medicine.name.asc()).all()
    results: List[MedicineWithStock] = []

    for med in all_matching:
        stock_info = calculate_medicine_stock_info(db, med.id)
        is_low = stock_info["total_stock"] <= med.reorder_threshold

        if is_low_stock is not None and is_low != is_low_stock:
            continue

        item = MedicineWithStock(
            id=med.id,
            name=med.name,
            generic_name=med.generic_name,
            brand=med.brand,
            category_id=med.category_id,
            manufacturer=med.manufacturer,
            description=med.description,
            reorder_threshold=med.reorder_threshold,
            is_active=med.is_active,
            created_at=med.created_at,
            updated_at=med.updated_at,
            category=med.category,
            total_stock=stock_info["total_stock"],
            active_batches_count=stock_info["active_batches_count"],
            is_low_stock=is_low
        )
        results.append(item)

    total = len(results)
    paginated_items = results[skip : skip + limit]
    return paginated_items, total


def get_medicine_by_id(db: Session, medicine_id: int) -> MedicineWithStock:
    med = db.query(Medicine).filter(Medicine.id == medicine_id).first()
    if not med:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Medicine with ID {medicine_id} not found."
        )
    stock_info = calculate_medicine_stock_info(db, med.id)
    is_low = stock_info["total_stock"] <= med.reorder_threshold
    return MedicineWithStock(
        id=med.id,
        name=med.name,
        generic_name=med.generic_name,
        brand=med.brand,
        category_id=med.category_id,
        manufacturer=med.manufacturer,
        description=med.description,
        reorder_threshold=med.reorder_threshold,
        is_active=med.is_active,
        created_at=med.created_at,
        updated_at=med.updated_at,
        category=med.category,
        total_stock=stock_info["total_stock"],
        active_batches_count=stock_info["active_batches_count"],
        is_low_stock=is_low
    )


def create_medicine(db: Session, medicine_in: MedicineCreate) -> Medicine:
    # Verify category
    cat = db.query(Category).filter(Category.id == medicine_in.category_id, Category.is_active == True).first()
    if not cat:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Category with ID {medicine_in.category_id} does not exist or is inactive."
        )

    existing = db.query(Medicine).filter(Medicine.name.ilike(medicine_in.name.strip())).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Medicine '{medicine_in.name}' already exists."
        )

    medicine = Medicine(
        name=medicine_in.name.strip(),
        generic_name=medicine_in.generic_name.strip() if medicine_in.generic_name else None,
        brand=medicine_in.brand.strip() if medicine_in.brand else None,
        category_id=medicine_in.category_id,
        manufacturer=medicine_in.manufacturer.strip() if medicine_in.manufacturer else None,
        description=medicine_in.description.strip() if medicine_in.description else None,
        reorder_threshold=medicine_in.reorder_threshold,
        is_active=True
    )
    db.add(medicine)
    db.commit()
    db.refresh(medicine)
    return medicine


def update_medicine(db: Session, medicine_id: int, medicine_in: MedicineUpdate) -> Medicine:
    med = db.query(Medicine).filter(Medicine.id == medicine_id).first()
    if not med:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Medicine with ID {medicine_id} not found."
        )

    if medicine_in.category_id is not None and medicine_in.category_id != med.category_id:
        cat = db.query(Category).filter(Category.id == medicine_in.category_id, Category.is_active == True).first()
        if not cat:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Category with ID {medicine_in.category_id} does not exist or is inactive."
            )
        med.category_id = medicine_in.category_id

    if medicine_in.name is not None:
        med.name = medicine_in.name.strip()
    if medicine_in.generic_name is not None:
        med.generic_name = medicine_in.generic_name.strip() if medicine_in.generic_name else None
    if medicine_in.brand is not None:
        med.brand = medicine_in.brand.strip() if medicine_in.brand else None
    if medicine_in.manufacturer is not None:
        med.manufacturer = medicine_in.manufacturer.strip() if medicine_in.manufacturer else None
    if medicine_in.description is not None:
        med.description = medicine_in.description.strip() if medicine_in.description else None
    if medicine_in.reorder_threshold is not None:
        med.reorder_threshold = medicine_in.reorder_threshold
    if medicine_in.is_active is not None:
        med.is_active = medicine_in.is_active

    db.commit()
    db.refresh(med)
    return med


def delete_or_deactivate_medicine(db: Session, medicine_id: int) -> bool:
    med = db.query(Medicine).filter(Medicine.id == medicine_id).first()
    if not med:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Medicine with ID {medicine_id} not found."
        )

    has_batches = db.query(Batch).filter(Batch.medicine_id == medicine_id).count()
    has_sales = db.query(SaleItem).filter(SaleItem.medicine_id == medicine_id).count()
    has_purchases = db.query(PurchaseItem).filter(PurchaseItem.medicine_id == medicine_id).count()

    if has_batches > 0 or has_sales > 0 or has_purchases > 0:
        med.is_active = False
        db.commit()
        return False
    db.delete(med)
    db.commit()
    return True
