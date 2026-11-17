import uuid
from datetime import datetime, date
from decimal import Decimal
from typing import List, Tuple, Optional, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy import or_, func
from fastapi import HTTPException, status
from app.models.sale import Sale, SaleItem, PaymentMethod, SaleStatus
from app.models.batch import Batch
from app.models.medicine import Medicine
from app.models.stock_movement import StockMovement, MovementType
from app.models.alert import Alert, AlertType, AlertSeverity
from app.models.user import User
from app.schemas.sale import SaleCreate, SaleItemCreate


def generate_invoice_number() -> str:
    """Generates unique invoice sequence."""
    now_str = datetime.utcnow().strftime("%Y%m%d%H%M%S")
    rand_suffix = uuid.uuid4().hex[:4].upper()
    return f"INV-{now_str}-{rand_suffix}"


def get_sales(
    db: Session,
    skip: int = 0,
    limit: int = 50,
    search: Optional[str] = None,
    payment_method: Optional[PaymentMethod] = None,
    status_filter: Optional[SaleStatus] = None,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
) -> Tuple[List[Sale], int]:
    query = db.query(Sale)
    if payment_method:
        query = query.filter(Sale.payment_method == payment_method)
    if status_filter:
        query = query.filter(Sale.status == status_filter)
    if search:
        search_fmt = f"%{search}%"
        query = query.filter(
            or_(
                Sale.invoice_number.ilike(search_fmt),
                Sale.customer_name.ilike(search_fmt),
                Sale.customer_phone.ilike(search_fmt)
            )
        )
    if start_date:
        query = query.filter(Sale.sale_date >= start_date)
    if end_date:
        query = query.filter(Sale.sale_date <= end_date)

    total = query.count()
    items = query.order_by(Sale.sale_date.desc()).offset(skip).limit(limit).all()
    return items, total


def get_sale_by_id(db: Session, sale_id: int) -> Sale:
    sale = db.query(Sale).filter(Sale.id == sale_id).first()
    if not sale:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Sale transaction with ID {sale_id} not found."
        )
    return sale


def process_sale_transaction(db: Session, sale_in: SaleCreate, current_user: User) -> Sale:
    """
    Executes a strict FEFO pharmacy checkout transaction:
    - Never permits expired stock to be sold.
    - Locks batch rows (atomic update) to prevent concurrent inventory race conditions.
    - Allocates nearest-expiring batches automatically if batch_id is unspecified.
    - Automatically audits stock movements and generates low-stock alerts.
    """
    today = date.today()
    invoice_num = generate_invoice_number()

    try:
        subtotal = Decimal("0.00")
        sale_items_to_create = []

        # Create Sale header
        sale = Sale(
            invoice_number=invoice_num,
            user_id=current_user.id,
            customer_name=sale_in.customer_name.strip() if sale_in.customer_name else "Walk-in Customer",
            customer_phone=sale_in.customer_phone.strip() if sale_in.customer_phone else None,
            sale_date=datetime.utcnow(),
            subtotal=Decimal("0.00"),
            discount=sale_in.discount,
            tax=sale_in.tax,
            total_amount=Decimal("0.00"),
            payment_method=sale_in.payment_method,
            status=SaleStatus.COMPLETED,
            notes=sale_in.notes
        )
        db.add(sale)
        db.flush()

        for item_req in sale_in.items:
            med = db.query(Medicine).filter(Medicine.id == item_req.medicine_id, Medicine.is_active == True).first()
            if not med:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Medicine ID {item_req.medicine_id} not found or is inactive."
                )

            remaining_qty_to_fill = item_req.quantity

            if item_req.batch_id:
                # Specific batch requested
                batch = db.query(Batch).with_for_update().filter(
                    Batch.id == item_req.batch_id,
                    Batch.medicine_id == item_req.medicine_id,
                    Batch.is_active == True
                ).first()

                if not batch:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=f"Selected batch ID {item_req.batch_id} not found for medicine '{med.name}'."
                    )

                # Strict expiry check
                if batch.expiry_date <= today:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=f"Cannot dispense medicine '{med.name}' from batch '{batch.batch_number}': expired on {batch.expiry_date}."
                    )

                if batch.available_quantity < remaining_qty_to_fill:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=f"Insufficient quantity in batch '{batch.batch_number}'. Requested {remaining_qty_to_fill}, available {batch.available_quantity}."
                    )

                batch.available_quantity -= remaining_qty_to_fill
                unit_price = item_req.unit_price or batch.selling_price
                line_total = Decimal(str(remaining_qty_to_fill)) * Decimal(str(unit_price))
                subtotal += line_total

                si = SaleItem(
                    sale_id=sale.id,
                    medicine_id=med.id,
                    batch_id=batch.id,
                    quantity=remaining_qty_to_fill,
                    unit_price=unit_price,
                    total_price=line_total
                )
                db.add(si)

                sm = StockMovement(
                    medicine_id=med.id,
                    batch_id=batch.id,
                    movement_type=MovementType.SALE,
                    quantity=-remaining_qty_to_fill,
                    balance_after=batch.available_quantity,
                    reference_id=sale.invoice_number,
                    notes=f"Dispensed to {sale.customer_name}",
                    user_id=current_user.id
                )
                db.add(sm)

            else:
                # FEFO Auto-allocation: Query non-expired batches sorted by nearest expiry first
                fefo_batches = db.query(Batch).with_for_update().filter(
                    Batch.medicine_id == med.id,
                    Batch.is_active == True,
                    Batch.available_quantity > 0,
                    Batch.expiry_date > today
                ).order_by(Batch.expiry_date.asc()).all()

                total_avail = sum(b.available_quantity for b in fefo_batches)
                if total_avail < remaining_qty_to_fill:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=f"Insufficient non-expired stock for medicine '{med.name}'. Required: {remaining_qty_to_fill}, Available: {total_avail}."
                    )

                for b in fefo_batches:
                    if remaining_qty_to_fill <= 0:
                        break

                    allocated_from_batch = min(b.available_quantity, remaining_qty_to_fill)
                    b.available_quantity -= allocated_from_batch
                    remaining_qty_to_fill -= allocated_from_batch

                    unit_price = item_req.unit_price or b.selling_price
                    line_total = Decimal(str(allocated_from_batch)) * Decimal(str(unit_price))
                    subtotal += line_total

                    si = SaleItem(
                        sale_id=sale.id,
                        medicine_id=med.id,
                        batch_id=b.id,
                        quantity=allocated_from_batch,
                        unit_price=unit_price,
                        total_price=line_total
                    )
                    db.add(si)

                    sm = StockMovement(
                        medicine_id=med.id,
                        batch_id=b.id,
                        movement_type=MovementType.SALE,
                        quantity=-allocated_from_batch,
                        balance_after=b.available_quantity,
                        reference_id=sale.invoice_number,
                        notes=f"FEFO dispensed from batch {b.batch_number}",
                        user_id=current_user.id
                    )
                    db.add(sm)

            db.flush()

            # Check for low-stock condition after sale
            remaining_med_stock = db.query(func.coalesce(func.sum(Batch.available_quantity), 0)).filter(
                Batch.medicine_id == med.id,
                Batch.is_active == True,
                Batch.available_quantity > 0,
                Batch.expiry_date > today
            ).scalar()

            avail_qty = int(remaining_med_stock)
            if avail_qty <= med.reorder_threshold:
                target_type = AlertType.OUT_OF_STOCK if avail_qty == 0 else AlertType.LOW_STOCK
                target_sev = AlertSeverity.CRITICAL if avail_qty == 0 else AlertSeverity.WARNING
                target_msg = (
                    f"CRITICAL: '{med.name}' is completely OUT OF STOCK! Immediate reorder required."
                    if avail_qty == 0
                    else f"Stock low for '{med.name}': {avail_qty} remaining (Reorder threshold: {med.reorder_threshold})."
                )

                # Add alert if unresolved alert doesn't already exist, or update in-place to avoid duplicate
                existing_alert = db.query(Alert).filter(
                    Alert.medicine_id == med.id,
                    Alert.alert_type.in_([AlertType.LOW_STOCK, AlertType.OUT_OF_STOCK]),
                    Alert.is_resolved == False
                ).first()

                if existing_alert:
                    existing_alert.alert_type = target_type
                    existing_alert.severity = target_sev
                    existing_alert.message = target_msg
                else:
                    db.add(
                        Alert(
                            alert_type=target_type,
                            severity=target_sev,
                            medicine_id=med.id,
                            message=target_msg,
                            is_resolved=False
                        )
                    )

        # Finalize Sale pricing
        sale.subtotal = subtotal
        grand_total = subtotal + sale.tax - sale.discount
        sale.total_amount = max(Decimal("0.00"), grand_total)

        db.commit()
        db.refresh(sale)
        return sale

    except Exception as e:
        db.rollback()
        raise e
