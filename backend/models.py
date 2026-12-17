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
