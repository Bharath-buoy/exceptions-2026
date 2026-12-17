from typing import Optional

from fastapi import APIRouter, HTTPException, Query, status

from database import store
from models import Shipment, ShipmentCreate, ShipmentStatus, StatusUpdate
from ws_manager import manager

router = APIRouter(prefix="/api/shipments", tags=["shipments"])


@router.get("", response_model=list[Shipment])
async def list_shipments(
    shipment_status: Optional[ShipmentStatus] = Query(default=None, alias="status"),
    search: Optional[str] = Query(default=None),
) -> list[dict]:
    status_val = shipment_status.value if shipment_status else None
    return await store.list_shipments(status=status_val, search=search)


@router.get("/{tracking_id}", response_model=Shipment)
async def get_shipment(tracking_id: str) -> dict:
    shipment = await store.get_shipment(tracking_id)
    if not shipment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Shipment '{tracking_id}' not found",
        )
    return shipment


@router.post("", response_model=Shipment, status_code=status.HTTP_201_CREATED)
async def create_shipment(payload: ShipmentCreate) -> dict:
    created = await store.create_shipment(payload)
    await manager.broadcast("created", created)
    return created


@router.patch("/{tracking_id}/status", response_model=Shipment)
async def update_shipment_status(tracking_id: str, payload: StatusUpdate) -> dict:
    updated = await store.update_status(tracking_id, payload)
    if not updated:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Shipment '{tracking_id}' not found",
        )
    await manager.broadcast("updated", updated)
    return updated
