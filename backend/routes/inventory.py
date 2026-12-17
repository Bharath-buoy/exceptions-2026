from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Body, HTTPException, status

from database import store
from inventory_store import inventory_store
from models import (
    InventoryPrediction,
    InventoryRiskLevel,
    InventoryUpdate,
    RestockRequest,
    RestockResponse,
    ShipmentCreate,
    ShipmentStatus,
)
from ws_manager import manager

router = APIRouter(prefix="/api/inventory", tags=["inventory"])

RISK_ORDER = {
    InventoryRiskLevel.CRITICAL.value: 0,
    InventoryRiskLevel.LOW.value: 1,
    InventoryRiskLevel.HEALTHY.value: 2,
}


def compute_prediction(item: dict, shipments: list[dict]) -> dict:
    matching = [
        s
        for s in shipments
        if s.get("destination") == item["branch"]
        and s.get("paper_type") == item["paper_type"]
    ]

    incoming_on_time = sum(
        int(s["quantity"])
        for s in matching
        if s.get("status") in (ShipmentStatus.DISPATCHED.value, ShipmentStatus.IN_TRANSIT.value)
    )
    delayed_shipments = [
        s for s in matching if s.get("status") == ShipmentStatus.DELAYED.value
    ]
    incoming_delayed = sum(int(s["quantity"]) for s in delayed_shipments)
    delayed_ids = [s["tracking_id"] for s in delayed_shipments]

    usage = max(float(item["daily_usage_rate"]), 0.1)
    current_stock = int(item["current_stock"])
    lead_time = int(item["lead_time_days"])
    threshold = int(item["reorder_threshold"])

    days_until_stockout = round(current_stock / usage, 1)
    projected_days = round((current_stock + incoming_on_time) / usage, 1)

    if projected_days <= lead_time or (
        incoming_delayed > 0 and days_until_stockout <= lead_time + 3
    ):
        risk_level = InventoryRiskLevel.CRITICAL.value
    elif current_stock <= threshold:
        risk_level = InventoryRiskLevel.LOW.value
    else:
        risk_level = InventoryRiskLevel.HEALTHY.value

    target_stock = usage * (lead_time + 7)
    recommended_reorder_qty = max(
        0, int(round(target_stock - current_stock - incoming_on_time))
    )

    if delayed_ids:
        delayed_label = ", ".join(delayed_ids)
        recommendation_reason = (
            f"Delayed shipment {delayed_label} ({incoming_delayed} reams) leaves "
            f"{days_until_stockout}d of stock vs {lead_time}d lead time."
        )
    elif risk_level == InventoryRiskLevel.CRITICAL.value:
        recommendation_reason = (
            f"Projected {projected_days}d supply does not cover {lead_time}d supplier lead time "
            f"with no active en-route shipment."
        )
    elif risk_level == InventoryRiskLevel.LOW.value:
        if incoming_on_time > 0:
            recommendation_reason = (
                f"Stock ({current_stock}) is below threshold ({threshold}); "
                f"{incoming_on_time} reams on the way extend coverage to {projected_days}d."
            )
        else:
            recommendation_reason = (
                f"Stock ({current_stock}) is below threshold ({threshold}) "
                f"with {days_until_stockout}d remaining."
            )
    else:
        recommendation_reason = (
            f"Stock covers {days_until_stockout}d of demand above {threshold}-ream threshold."
        )

    return {
        **item,
        "incoming_on_time": incoming_on_time,
        "incoming_delayed": incoming_delayed,
        "delayed_tracking_ids": delayed_ids,
        "days_until_stockout": days_until_stockout,
        "projected_days": projected_days,
        "risk_level": risk_level,
        "recommended_reorder_qty": recommended_reorder_qty,
        "recommendation_reason": recommendation_reason,
    }


@router.get("", response_model=list[InventoryPrediction])
async def list_inventory() -> list[dict]:
    items = await inventory_store.list_items()
    shipments = await store.list_shipments()
    predictions = [compute_prediction(item, shipments) for item in items]
    predictions.sort(
        key=lambda p: (RISK_ORDER.get(p["risk_level"], 3), p["days_until_stockout"])
    )
    return predictions


@router.post("/{item_id}/restock", response_model=RestockResponse, status_code=status.HTTP_201_CREATED)
async def restock_inventory(
    item_id: str,
    payload: RestockRequest | None = Body(default=None),
) -> dict:
    item = await inventory_store.get_item(item_id)
    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Inventory item '{item_id}' not found",
        )

    shipments = await store.list_shipments()
    prediction = compute_prediction(item, shipments)

    order_qty = (
        payload.quantity
        if (payload is not None and payload.quantity is not None)
        else prediction["recommended_reorder_qty"]
    )
    if order_qty <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Stock is already sufficient; provide an explicit quantity to force a restock.",
        )

    default_origin = "Buffalo, NY" if item["branch"] == "Scranton, PA" else "Scranton, PA"
    origin = payload.origin if (payload is not None and payload.origin) else default_origin
    eta_date = (
        datetime.now(timezone.utc) + timedelta(days=int(item["lead_time_days"]))
    ).strftime("%Y-%m-%d")

    shipment_create = ShipmentCreate(
        paper_type=item["paper_type"],
        quantity=order_qty,
        origin=origin,
        destination=item["branch"],
        supplier=item["supplier"],
        status=ShipmentStatus.DISPATCHED,
        eta=eta_date,
        last_location=f"{origin} Regional Hub",
        note=f"Automated restock triggered for {item['id']} ({prediction['risk_level']} risk).",
    )
    created_shipment = await store.create_shipment(shipment_create)
    await manager.broadcast("created", created_shipment)

    updated_shipments = [created_shipment, *shipments]
    updated_prediction = compute_prediction(item, updated_shipments)
    return {
        "shipment": created_shipment,
        "inventory": updated_prediction,
    }


@router.patch("/{item_id}", response_model=InventoryPrediction)
async def update_inventory_item(item_id: str, payload: InventoryUpdate) -> dict:
    if payload.current_stock is None and payload.daily_usage_rate is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide current_stock or daily_usage_rate to update.",
        )

    updated_item = await inventory_store.update_item(
        item_id,
        current_stock=payload.current_stock,
        daily_usage_rate=payload.daily_usage_rate,
    )
    if not updated_item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Inventory item '{item_id}' not found",
        )

    shipments = await store.list_shipments()
    return compute_prediction(updated_item, shipments)
