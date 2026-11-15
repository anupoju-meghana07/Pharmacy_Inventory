from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field
from app.schemas.category import CategoryOut


class MedicineBase(BaseModel):
    name: str
    generic_name: Optional[str] = None
    brand: Optional[str] = None
    category_id: int
    manufacturer: Optional[str] = None
    description: Optional[str] = None
    reorder_threshold: int = Field(default=10, ge=0)


class MedicineCreate(MedicineBase):
    pass


class MedicineUpdate(BaseModel):
    name: Optional[str] = None
    generic_name: Optional[str] = None
    brand: Optional[str] = None
    category_id: Optional[int] = None
    manufacturer: Optional[str] = None
    description: Optional[str] = None
    reorder_threshold: Optional[int] = Field(default=None, ge=0)
    is_active: Optional[bool] = None


class MedicineOut(MedicineBase):
    id: int
    is_active: bool
    created_at: datetime
    updated_at: datetime
    category: Optional[CategoryOut] = None

    model_config = ConfigDict(from_attributes=True)


class MedicineWithStock(MedicineOut):
    total_stock: int = 0
    active_batches_count: int = 0
    is_low_stock: bool = False
