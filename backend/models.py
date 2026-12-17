from datetime import datetime
from enum import Enum
from typing import Annotated, Optional
from pydantic import BaseModel, Field, StringConstraints

NonEmptyStr = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class ShipmentStatus(str, Enum):
    PENDING = "PENDING"
    DISPATCHED = "DISPATCHED"
    IN_TRANSIT = "IN_TRANSIT"
    DELAYED = "DELAYED"
    DELIVERED = "DELIVERED"


class HistoryEntry(BaseModel):
    status: ShipmentStatus
    location: NonEmptyStr
    timestamp: datetime
    note: str = ""


class ShipmentCreate(BaseModel):
    paper_type: NonEmptyStr
    quantity: int = Field(..., gt=0)
    origin: NonEmptyStr
    destination: NonEmptyStr
    supplier: NonEmptyStr
    status: ShipmentStatus = ShipmentStatus.PENDING
    eta: NonEmptyStr
    last_location: Optional[str] = None
    note: Optional[str] = None


class StatusUpdate(BaseModel):
    status: ShipmentStatus
    last_location: NonEmptyStr
    note: str = ""


class Shipment(BaseModel):
    tracking_id: str
    paper_type: str
    quantity: int
    origin: str
    destination: str
    supplier: str
    status: ShipmentStatus
    eta: str
    last_location: str
    history: list[HistoryEntry]
    created_at: datetime
    updated_at: datetime


class InventoryRiskLevel(str, Enum):
    CRITICAL = "CRITICAL"
    LOW = "LOW"
    HEALTHY = "HEALTHY"


class InventoryUpdate(BaseModel):
    current_stock: Optional[int] = Field(default=None, ge=0)
    daily_usage_rate: Optional[float] = Field(default=None, gt=0)


class RestockRequest(BaseModel):
    quantity: Optional[int] = Field(default=None, gt=0)
    origin: Optional[NonEmptyStr] = None


class InventoryPrediction(BaseModel):
    id: str
    branch: str
    paper_type: str
    current_stock: int
    daily_usage_rate: float
    reorder_threshold: int
    lead_time_days: int
    supplier: str
    incoming_on_time: int
    incoming_delayed: int
    delayed_tracking_ids: list[str]
    days_until_stockout: float
    projected_days: float
    risk_level: InventoryRiskLevel
    recommended_reorder_qty: int
    recommendation_reason: str


class RestockResponse(BaseModel):
    shipment: Shipment
    inventory: InventoryPrediction
