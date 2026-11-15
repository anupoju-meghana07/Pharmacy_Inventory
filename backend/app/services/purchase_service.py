from datetime import datetime, date
from decimal import Decimal
from typing import List, Tuple, Optional
from sqlalchemy.orm import Session
from sqlalchemy import or_
from fastapi import HTTPException, status
from app.models.purchase import Purchase, PurchaseItem, PurchaseStatus
from app.models.batch import Batch
from app.models.medicine import Medicine
from app.models.supplier import Supplier
from app.models.stock_movement import StockMovement, MovementType
from app.models.user import User
from app.schemas.purchase import PurchaseCreate, PurchaseOut


def get_purchases(
    db: Session,
    skip: int = 0,
    limit: int = 50,
    supplier_id: Optional[int] = None,
    status_filter: Optional[PurchaseStatus] = None,
    search: Optional[str] = None,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
) -> Tuple[List[Purchase], int]:
    query = db.query(Purchase)
    if supplier_id is not None:
        query = query.filter(Purchase.supplier_id == supplier_id)
    if status_filter is not None:
        query = query.filter(Purchase.status == status_filter)
    if search:
        search_fmt = f"%{search}%"
        query = query.join(Supplier, Purchase.supplier_id == Supplier.id).filter(
            or_(
                Purchase.invoice_number.ilike(search_fmt),
                Supplier.name.ilike(search_fmt)
            )
        )
    if start_date:
        query = query.filter(Purchase.purchase_date >= start_date)
    if end_date:
        query = query.filter(Purchase.purchase_date <= end_date)

    total = query.count()
    items = query.order_by(Purchase.purchase_date.desc()).offset(skip).limit(limit).all()
    return items, total


def get_purchase_by_id(db: Session, purchase_id: int) -> Purchase:
    purchase = db.query(Purchase).filter(Purchase.id == purchase_id).first()
    if not purchase:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Purchase record with ID {purchase_id} not found."
        )
    return purchase


def create_purchase(db: Session, purchase_in: PurchaseCreate, current_user: User) -> Purchase:
    """
    Executes an atomic purchase transaction:
    1. Verifies supplier and medicines.
    2. Creates or increments batches.
    3. Computes total cost and creates purchase record.
    4. Writes purchase items and logs auditable stock movements.
    """
    # 1. Verify supplier
    supplier = db.query(Supplier).filter(Supplier.id == purchase_in.supplier_id, Supplier.is_active == True).first()
    if not supplier:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Supplier with ID {purchase_in.supplier_id} not found or inactive."
        )

    # 2. Check unique invoice number
    existing_inv = db.query(Purchase).filter(Purchase.invoice_number == purchase_in.invoice_number.strip()).first()
    if existing_inv:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Purchase invoice '{purchase_in.invoice_number}' already exists."
        )

    try:
        total_purchase_amount = Decimal("0.00")
        purchase_items_to_create = []

        # Create purchase header first
        purchase = Purchase(
            invoice_number=purchase_in.invoice_number.strip(),
            supplier_id=purchase_in.supplier_id,
            user_id=current_user.id,
            purchase_date=purchase_in.purchase_date or datetime.utcnow(),
            total_amount=Decimal("0.00"),
            status=PurchaseStatus.RECEIVED,
            notes=purchase_in.notes
        )
        db.add(purchase)
        db.flush()  # obtain purchase.id

        for item_in in purchase_in.items:
            # Verify medicine
            med = db.query(Medicine).filter(Medicine.id == item_in.medicine_id).first()
            if not med:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Medicine ID {item_in.medicine_id} not found."
                )

            # Check if batch exists for this medicine
            batch = db.query(Batch).filter(
                Batch.medicine_id == item_in.medicine_id,
                Batch.batch_number == item_in.batch_number.strip()
            ).first()

            if batch:
                # Increment existing batch
                batch.available_quantity += item_in.quantity
                batch.initial_quantity += item_in.quantity
                batch.purchase_price = item_in.unit_cost
                batch.selling_price = item_in.selling_price
                batch.expiry_date = item_in.expiry_date
                batch.is_active = True
                if item_in.manufacturing_date:
                    batch.manufacturing_date = item_in.manufacturing_date
            else:
                # Create new batch
                batch = Batch(
                    batch_number=item_in.batch_number.strip(),
                    medicine_id=item_in.medicine_id,
                    supplier_id=purchase_in.supplier_id,
                    manufacturing_date=item_in.manufacturing_date,
                    expiry_date=item_in.expiry_date,
                    purchase_price=item_in.unit_cost,
                    selling_price=item_in.selling_price,
                    initial_quantity=item_in.quantity,
                    available_quantity=item_in.quantity,
                    is_active=True
                )
                db.add(batch)

            db.flush()  # obtain batch.id

            line_cost = Decimal(str(item_in.quantity)) * Decimal(str(item_in.unit_cost))
            total_purchase_amount += line_cost

            # Create PurchaseItem
            pi = PurchaseItem(
                purchase_id=purchase.id,
                medicine_id=item_in.medicine_id,
                batch_id=batch.id,
                quantity=item_in.quantity,
                unit_cost=item_in.unit_cost,
                total_cost=line_cost
            )
            db.add(pi)

            # Audit Stock Movement
            sm = StockMovement(
                medicine_id=item_in.medicine_id,
                batch_id=batch.id,
                movement_type=MovementType.PURCHASE,
                quantity=item_in.quantity,
                balance_after=batch.available_quantity,
                reference_id=purchase.invoice_number,
                notes=f"Purchase from {supplier.name}",
                user_id=current_user.id
            )
            db.add(sm)

        purchase.total_amount = total_purchase_amount
        db.commit()
        db.refresh(purchase)
        return purchase

    except Exception as e:
        db.rollback()
        raise e
