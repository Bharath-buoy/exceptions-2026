import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from database import DatabaseUnavailableError, store
from inventory_store import inventory_store
from routes.inventory import router as inventory_router
from routes.shipments import router as shipments_router
from ws_manager import manager


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await store.init()
    await inventory_store.init(client=store.client)
    yield
    await store.close()


app = FastAPI(
    title="Dunder Mifflin Real-Time Shipment Tracker",
    version="1.0.0",
    lifespan=lifespan,
)

raw_origins = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173",
)
allowed_origins = [origin.strip() for origin in raw_origins.split(",") if origin.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(DatabaseUnavailableError)
async def database_unavailable_handler(
    _request: Request, exc: DatabaseUnavailableError
) -> JSONResponse:
    return JSONResponse(
        status_code=503,
        content={"detail": str(exc)},
    )


app.include_router(shipments_router)
app.include_router(inventory_router)


@app.get("/api/health")
async def health_check() -> dict:
    return {
        "status": "ok",
        "storage": store.storage_type,
    }


@app.websocket("/ws/shipments")
async def shipments_websocket(websocket: WebSocket) -> None:
    await manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception:
        manager.disconnect(websocket)
