import logging
import os
from typing import Optional

from motor.motor_asyncio import AsyncIOMotorClient
from pymongo.errors import PyMongoError

from database import DatabaseUnavailableError

logger = logging.getLogger("dunder_mifflin.inventory")


def _build_seed_inventory() -> list[dict]:
    return [
        {
            "id": "INV-101",
            "branch": "Nashua, NH",
            "paper_type": "20lb Standard Copy Paper (8.5x11)",
            "current_stock": 260,
            "daily_usage_rate": 80,
            "reorder_threshold": 400,
            "lead_time_days": 4,
            "supplier": "Hammermill Paper Co.",
        },
        {
            "id": "INV-102",
            "branch": "Utica, NY",
            "paper_type": "80lb Glossy Cardstock",
            "current_stock": 140,
            "daily_usage_rate": 45,
            "reorder_threshold": 250,
            "lead_time_days": 3,
            "supplier": "Northeast Pulp & Mill",
        },
        {
            "id": "INV-103",
            "branch": "Scranton, PA",
            "paper_type": "Recycled Multipurpose Reams",
            "current_stock": 950,
            "daily_usage_rate": 75,
            "reorder_threshold": 450,
            "lead_time_days": 3,
            "supplier": "Finger Lakes Timber & Paper",
        },
        {
            "id": "INV-104",
            "branch": "Stamford, CT",
            "paper_type": "24lb Legal Bond Paper",
            "current_stock": 190,
            "daily_usage_rate": 55,
            "reorder_threshold": 300,
            "lead_time_days": 3,
            "supplier": "Penn-York Paper Mills",
        },
        {
            "id": "INV-105",
            "branch": "Buffalo, NY",
            "paper_type": "Heavyweight Presentation Paper (11x17)",
            "current_stock": 95,
            "daily_usage_rate": 35,
            "reorder_threshold": 200,
            "lead_time_days": 3,
            "supplier": "Sabre Paper Supply",
        },
        {
            "id": "INV-106",
            "branch": "Albany, NY",
            "paper_type": "20lb Standard Copy Paper (8.5x11)",
            "current_stock": 640,
            "daily_usage_rate": 60,
            "reorder_threshold": 350,
            "lead_time_days": 3,
            "supplier": "Hammermill Paper Co.",
        },
        {
            "id": "INV-107",
            "branch": "Scranton, PA",
            "paper_type": "20lb Standard Copy Paper (8.5x11)",
            "current_stock": 310,
            "daily_usage_rate": 90,
            "reorder_threshold": 500,
            "lead_time_days": 2,
            "supplier": "Hammermill Paper Co.",
        },
    ]


class InventoryStore:
    """Async inventory repository supporting MongoDB with automatic in-memory fallback."""

    def __init__(self) -> None:
        self.collection = None
        self._memory: dict[str, dict] = {}

    async def init(self, client: Optional[AsyncIOMotorClient] = None) -> None:
        db_name = os.getenv("MONGO_DB_NAME", "dunder_mifflin").strip() or "dunder_mifflin"

        if client is not None:
            try:
                self.collection = client[db_name]["inventory"]
                await self.collection.create_index("id", unique=True)
                if await self.collection.count_documents({}) == 0:
                    await self.collection.insert_many(_build_seed_inventory())
                logger.info("Initialized MongoDB inventory collection (%s).", db_name)
                return
            except Exception as exc:
                logger.warning(
                    "MongoDB inventory init failed (%s). Using in-memory store.",
                    type(exc).__name__,
                )
                self.collection = None

        self._memory = {item["id"]: item for item in _build_seed_inventory()}
        logger.info("Initialized in-memory inventory store with %d items.", len(self._memory))

    async def list_items(self) -> list[dict]:
        if self.collection is not None:
            try:
                cursor = self.collection.find({}, {"_id": 0}).sort("id", 1)
                return await cursor.to_list(length=500)
            except PyMongoError as exc:
                logger.error("MongoDB list_items failed (%s).", type(exc).__name__)
                raise DatabaseUnavailableError("Database service is temporarily unavailable.") from exc

        return sorted(self._memory.values(), key=lambda x: x["id"])

    async def get_item(self, item_id: str) -> Optional[dict]:
        normalized = item_id.strip().upper()
        if self.collection is not None:
            try:
                return await self.collection.find_one({"id": normalized}, {"_id": 0})
            except PyMongoError as exc:
                logger.error("MongoDB get_item failed (%s).", type(exc).__name__)
                raise DatabaseUnavailableError("Database service is temporarily unavailable.") from exc

        return self._memory.get(normalized)

    async def update_item(
        self,
        item_id: str,
        current_stock: Optional[int] = None,
        daily_usage_rate: Optional[float] = None,
    ) -> Optional[dict]:
        normalized = item_id.strip().upper()
        updates: dict = {}
        if current_stock is not None:
            updates["current_stock"] = current_stock
        if daily_usage_rate is not None:
            updates["daily_usage_rate"] = daily_usage_rate

        if self.collection is not None:
            try:
                return await self.collection.find_one_and_update(
                    {"id": normalized},
                    {"$set": updates},
                    projection={"_id": 0},
                    return_document=True,
                )
            except PyMongoError as exc:
                logger.error("MongoDB update_item failed (%s).", type(exc).__name__)
                raise DatabaseUnavailableError("Database service is temporarily unavailable.") from exc

        existing = self._memory.get(normalized)
        if not existing:
            return None
        existing.update(updates)
        return existing


inventory_store = InventoryStore()
