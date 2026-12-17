import asyncio
import logging
import os
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ReturnDocument
from pymongo.errors import PyMongoError

from models import ShipmentCreate, ShipmentStatus, StatusUpdate

load_dotenv(dotenv_path=Path(__file__).resolve().parent / ".env")
logger = logging.getLogger("dunder_mifflin.db")


class DatabaseUnavailableError(Exception):
    """Raised when a MongoDB operation fails at runtime."""


def _build_seed_shipments() -> list[dict]:
    now = datetime.now(timezone.utc)
    return [
        {
            "tracking_id": "DM-1001",
            "paper_type": "20lb Standard Copy Paper (8.5x11)",
            "quantity": 450,
            "origin": "Scranton, PA",
            "destination": "Nashua, NH",
            "supplier": "Hammermill Paper Co.",
            "status": ShipmentStatus.IN_TRANSIT.value,
            "eta": (now + timedelta(days=1)).strftime("%Y-%m-%d"),
            "last_location": "Hartford Distribution Hub, CT",
            "history": [
                {
                    "status": ShipmentStatus.PENDING.value,
                    "location": "Scranton, PA",
                    "timestamp": now - timedelta(hours=18),
                    "note": "Requisition approved by Scranton warehouse.",
                },
                {
                    "status": ShipmentStatus.DISPATCHED.value,
                    "location": "Scranton Warehouse Dock 3, PA",
                    "timestamp": now - timedelta(hours=14),
                    "note": "Loaded onto Vance Refrigeration freight truck #14.",
                },
                {
                    "status": ShipmentStatus.IN_TRANSIT.value,
                    "location": "Hartford Distribution Hub, CT",
                    "timestamp": now - timedelta(hours=3),
                    "note": "Cleared I-84 checkpoint on schedule.",
                },
            ],
            "created_at": now - timedelta(hours=18),
            "updated_at": now - timedelta(hours=3),
        },
        {
            "tracking_id": "DM-1002",
            "paper_type": "80lb Glossy Cardstock",
            "quantity": 180,
            "origin": "Stamford, CT",
            "destination": "Utica, NY",
            "supplier": "Northeast Pulp & Mill",
            "status": ShipmentStatus.DELAYED.value,
            "eta": (now + timedelta(days=2)).strftime("%Y-%m-%d"),
            "last_location": "Albany I-90 Weigh Station, NY",
            "history": [
                {
                    "status": ShipmentStatus.PENDING.value,
                    "location": "Stamford, CT",
                    "timestamp": now - timedelta(hours=26),
                    "note": "Rush order scheduled for Utica branch client.",
                },
                {
                    "status": ShipmentStatus.DISPATCHED.value,
                    "location": "Stamford Depot, CT",
                    "timestamp": now - timedelta(hours=20),
                    "note": "Carrier departed Stamford depot.",
                },
                {
                    "status": ShipmentStatus.IN_TRANSIT.value,
                    "location": "Poughkeepsie, NY",
                    "timestamp": now - timedelta(hours=11),
                    "note": "Crossing Hudson corridor.",
                },
                {
                    "status": ShipmentStatus.DELAYED.value,
                    "location": "Albany I-90 Weigh Station, NY",
                    "timestamp": now - timedelta(hours=2),
                    "note": "Severe lake-effect snow advisory holding westbound freight.",
                },
            ],
            "created_at": now - timedelta(hours=26),
            "updated_at": now - timedelta(hours=2),
        },
        {
            "tracking_id": "DM-1003",
            "paper_type": "Recycled Multipurpose Reams",
            "quantity": 600,
            "origin": "Buffalo, NY",
            "destination": "Scranton, PA",
            "supplier": "Finger Lakes Timber & Paper",
            "status": ShipmentStatus.DELIVERED.value,
            "eta": now.strftime("%Y-%m-%d"),
            "last_location": "Scranton, PA",
            "history": [
                {
                    "status": ShipmentStatus.PENDING.value,
                    "location": "Buffalo, NY",
                    "timestamp": now - timedelta(hours=36),
                    "note": "Palletized 600 recycled reams.",
                },
                {
                    "status": ShipmentStatus.DISPATCHED.value,
                    "location": "Buffalo Regional Terminal, NY",
                    "timestamp": now - timedelta(hours=30),
                    "note": "Departed southbound via Route 219.",
                },
                {
                    "status": ShipmentStatus.IN_TRANSIT.value,
                    "location": "Binghamton Relay, NY",
                    "timestamp": now - timedelta(hours=15),
                    "note": "Driver rest stop completed.",
                },
                {
                    "status": ShipmentStatus.DELIVERED.value,
                    "location": "Scranton, PA",
                    "timestamp": now - timedelta(hours=5),
                    "note": "Signed by Darryl Philbin at Scranton loading dock.",
                },
            ],
            "created_at": now - timedelta(hours=36),
            "updated_at": now - timedelta(hours=5),
        },
        {
            "tracking_id": "DM-1004",
            "paper_type": "24lb Legal Bond Paper",
            "quantity": 220,
            "origin": "Albany, NY",
            "destination": "Stamford, CT",
            "supplier": "Penn-York Paper Mills",
            "status": ShipmentStatus.DISPATCHED.value,
            "eta": (now + timedelta(days=1)).strftime("%Y-%m-%d"),
            "last_location": "Albany East Freight Yard, NY",
            "history": [
                {
                    "status": ShipmentStatus.PENDING.value,
                    "location": "Albany, NY",
                    "timestamp": now - timedelta(hours=8),
                    "note": "Order staged for legal client fulfillment.",
                },
                {
                    "status": ShipmentStatus.DISPATCHED.value,
                    "location": "Albany East Freight Yard, NY",
                    "timestamp": now - timedelta(hours=4),
                    "note": "Bill of lading scanned; departing down I-87.",
                },
            ],
            "created_at": now - timedelta(hours=8),
            "updated_at": now - timedelta(hours=4),
        },
        {
            "tracking_id": "DM-1005",
            "paper_type": "Heavyweight Presentation Paper (11x17)",
            "quantity": 120,
            "origin": "Utica, NY",
            "destination": "Buffalo, NY",
            "supplier": "Sabre Paper Supply",
            "status": ShipmentStatus.PENDING.value,
            "eta": (now + timedelta(days=3)).strftime("%Y-%m-%d"),
            "last_location": "Utica Fulfillment Annex, NY",
            "history": [
                {
                    "status": ShipmentStatus.PENDING.value,
                    "location": "Utica Fulfillment Annex, NY",
                    "timestamp": now - timedelta(hours=1),
                    "note": "Awaiting carrier assignment at Utica annex.",
                },
            ],
            "created_at": now - timedelta(hours=1),
            "updated_at": now - timedelta(hours=1),
        },
    ]


class ShipmentStore:
    """Async shipment repository supporting MongoDB with automatic in-memory fallback."""

    def __init__(self) -> None:
        self.client: Optional[AsyncIOMotorClient] = None
        self.collection = None
        self._counters_collection = None
        self.storage_type: str = "in-memory"
        self._memory: dict[str, dict] = {}
        self._memory_lock = asyncio.Lock()

    async def init(self) -> None:
        mongo_url = os.getenv("MONGO_URL", "").strip()
        db_name = os.getenv("MONGO_DB_NAME", "dunder_mifflin").strip() or "dunder_mifflin"

        if mongo_url:
            try:
                client = AsyncIOMotorClient(mongo_url, serverSelectionTimeoutMS=2500)
                await client.admin.command("ping")
                self.client = client
                self.collection = client[db_name]["shipments"]
                self._counters_collection = client[db_name]["counters"]
                await self.collection.create_index("tracking_id", unique=True)
                self.storage_type = "mongodb"
                if await self.collection.count_documents({}) == 0:
                    await self.collection.insert_many(_build_seed_shipments())
                max_num = await self._scan_max_tracking_num_mongo()
                await self._counters_collection.update_one(
                    {"_id": "shipment_tracking_id"},
                    {"$max": {"seq": max_num}},
                    upsert=True,
                )
                logger.info("Connected to MongoDB (%s).", db_name)
                return
            except Exception as exc:
                logger.warning(
                    "MongoDB unavailable (%s). Falling back to in-memory store.",
                    type(exc).__name__,
                )
                if self.client is not None:
                    self.client.close()
                self.client = None
                self.collection = None
                self._counters_collection = None

        self.storage_type = "in-memory"
        self._memory = {item["tracking_id"]: item for item in _build_seed_shipments()}
        logger.info("Initialized in-memory store with %d seeded shipments.", len(self._memory))

    async def close(self) -> None:
        if self.client is not None:
            self.client.close()
            self.client = None
        self.collection = None
        self._counters_collection = None

    async def _scan_max_tracking_num_mongo(self) -> int:
        max_num = 1000
        pattern = re.compile(r"^DM-(\d+)$")
        cursor = self.collection.find({}, {"tracking_id": 1, "_id": 0})
        async for doc in cursor:
            match = pattern.match(doc.get("tracking_id", ""))
            if match:
                max_num = max(max_num, int(match.group(1)))
        return max_num

    async def _next_tracking_id(self) -> str:
        if self._counters_collection is not None:
            counter = await self._counters_collection.find_one_and_update(
                {"_id": "shipment_tracking_id"},
                {"$inc": {"seq": 1}},
                upsert=True,
                return_document=ReturnDocument.AFTER,
            )
            seq = int(counter["seq"])
            if seq <= 1000:
                max_num = await self._scan_max_tracking_num_mongo()
                await self._counters_collection.update_one(
                    {"_id": "shipment_tracking_id"},
                    {"$max": {"seq": max_num}},
                    upsert=True,
                )
                counter = await self._counters_collection.find_one_and_update(
                    {"_id": "shipment_tracking_id"},
                    {"$inc": {"seq": 1}},
                    upsert=True,
                    return_document=ReturnDocument.AFTER,
                )
                seq = int(counter["seq"])
            return f"DM-{seq}"

        max_num = 1000
        pattern = re.compile(r"^DM-(\d+)$")
        for tid in self._memory.keys():
            match = pattern.match(tid)
            if match:
                max_num = max(max_num, int(match.group(1)))
        return f"DM-{max_num + 1}"

    @staticmethod
    def _matches_search(doc: dict, term: str) -> bool:
        q = term.lower()
        fields = [
            doc.get("tracking_id", ""),
            doc.get("paper_type", ""),
            doc.get("origin", ""),
            doc.get("destination", ""),
            doc.get("supplier", ""),
            doc.get("last_location", ""),
        ]
        return any(q in str(val).lower() for val in fields)

    async def list_shipments(
        self,
        status: Optional[str] = None,
        search: Optional[str] = None,
    ) -> list[dict]:
        if self.collection is not None:
            query: dict = {}
            if status:
                query["status"] = status
            if search:
                escaped = re.escape(search.strip())
                regex = {"$regex": escaped, "$options": "i"}
                query["$or"] = [
                    {"tracking_id": regex},
                    {"paper_type": regex},
                    {"origin": regex},
                    {"destination": regex},
                    {"supplier": regex},
                    {"last_location": regex},
                ]
            try:
                cursor = self.collection.find(query, {"_id": 0}).sort("updated_at", -1)
                return await cursor.to_list(length=500)
            except PyMongoError as exc:
                logger.error("MongoDB list_shipments failed (%s).", type(exc).__name__)
                raise DatabaseUnavailableError("Database service is temporarily unavailable.") from exc

        results = list(self._memory.values())
        if status:
            results = [s for s in results if s["status"] == status]
        if search and search.strip():
            term = search.strip()
            results = [s for s in results if self._matches_search(s, term)]

        results.sort(key=lambda s: s["updated_at"], reverse=True)
        return results

    async def get_shipment(self, tracking_id: str) -> Optional[dict]:
        normalized_id = tracking_id.strip().upper()
        if self.collection is not None:
            try:
                return await self.collection.find_one({"tracking_id": normalized_id}, {"_id": 0})
            except PyMongoError as exc:
                logger.error("MongoDB get_shipment failed (%s).", type(exc).__name__)
                raise DatabaseUnavailableError("Database service is temporarily unavailable.") from exc
        return self._memory.get(normalized_id)

    async def create_shipment(self, payload: ShipmentCreate) -> dict:
        now = datetime.now(timezone.utc)
        initial_location = (payload.last_location or "").strip() or payload.origin
        raw_note = (payload.note or "").strip()

        if self.collection is not None:
            try:
                tracking_id = await self._next_tracking_id()
                initial_note = raw_note or f"Shipment {tracking_id} logged at {payload.origin}."
                doc = {
                    "tracking_id": tracking_id,
                    "paper_type": payload.paper_type,
                    "quantity": payload.quantity,
                    "origin": payload.origin,
                    "destination": payload.destination,
                    "supplier": payload.supplier,
                    "status": payload.status.value,
                    "eta": payload.eta,
                    "last_location": initial_location,
                    "history": [
                        {
                            "status": payload.status.value,
                            "location": initial_location,
                            "timestamp": now,
                            "note": initial_note,
                        }
                    ],
                    "created_at": now,
                    "updated_at": now,
                }
                await self.collection.insert_one(dict(doc))
                return doc
            except PyMongoError as exc:
                logger.error("MongoDB create_shipment failed (%s).", type(exc).__name__)
                raise DatabaseUnavailableError("Database service is temporarily unavailable.") from exc

        async with self._memory_lock:
            tracking_id = await self._next_tracking_id()
            initial_note = raw_note or f"Shipment {tracking_id} logged at {payload.origin}."
            doc = {
                "tracking_id": tracking_id,
                "paper_type": payload.paper_type,
                "quantity": payload.quantity,
                "origin": payload.origin,
                "destination": payload.destination,
                "supplier": payload.supplier,
                "status": payload.status.value,
                "eta": payload.eta,
                "last_location": initial_location,
                "history": [
                    {
                        "status": payload.status.value,
                        "location": initial_location,
                        "timestamp": now,
                        "note": initial_note,
                    }
                ],
                "created_at": now,
                "updated_at": now,
            }
            self._memory[tracking_id] = doc
            return doc

    async def update_status(self, tracking_id: str, payload: StatusUpdate) -> Optional[dict]:
        normalized_id = tracking_id.strip().upper()
        now = datetime.now(timezone.utc)
        entry = {
            "status": payload.status.value,
            "location": payload.last_location,
            "timestamp": now,
            "note": payload.note.strip(),
        }

        if self.collection is not None:
            try:
                updated = await self.collection.find_one_and_update(
                    {"tracking_id": normalized_id},
                    {
                        "$set": {
                            "status": payload.status.value,
                            "last_location": payload.last_location,
                            "updated_at": now,
                        },
                        "$push": {"history": entry},
                    },
                    projection={"_id": 0},
                    return_document=ReturnDocument.AFTER,
                )
                return updated
            except PyMongoError as exc:
                logger.error("MongoDB update_status failed (%s).", type(exc).__name__)
                raise DatabaseUnavailableError("Database service is temporarily unavailable.") from exc

        existing = self._memory.get(normalized_id)
        if not existing:
            return None

        existing["status"] = payload.status.value
        existing["last_location"] = payload.last_location
        existing["updated_at"] = now
        existing["history"].append(entry)
        return existing


store = ShipmentStore()
