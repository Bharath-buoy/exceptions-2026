import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import InventoryView from "./components/InventoryView";
import NewShipmentModal from "./components/NewShipmentModal";
import { ActivityView, SettingsView, TrackingView } from "./components/SecondaryViews";
import ShipmentDrawer from "./components/ShipmentDrawer";
import Sidebar from "./components/Sidebar";
import StatusBadge, { SHIPMENT_STATUSES } from "./components/StatusBadge";
import {
  WS_SHIPMENTS_URL,
  createShipment,
  fetchHealth,
  fetchInventory,
  fetchShipments,
  triggerRestock,
  updateInventory,
  updateShipmentStatus,
} from "./services/api";

const FILTER_OPTIONS = ["ALL", ...SHIPMENT_STATUSES];

const VIEW_HEADERS = {
  overview: {
    title: "Shipment Overview",
    description:
      "Real-time paper freight visibility, delivery milestones, and active exceptions.",
  },
  shipments: {
    title: "Shipments",
    description:
      "Search, filter, and dispatch regional paper orders across branch facilities.",
  },
  inventory: {
    title: "Inventory Predictor",
    description:
      "Cross-references branch consumption rates against live shipments to flag stockout risks.",
  },
  tracking: {
    title: "Tracking",
    description: "Live corridor checkpoints and estimated delivery windows.",
  },
  activity: {
    title: "Activity",
    description: "Chronological ledger of shipment status transitions and check-ins.",
  },
  settings: {
    title: "Settings",
    description: "Backend API configuration, WebSocket stream health, and storage status.",
  },
};

function upsertShipment(list, incoming) {
  const idx = list.findIndex((item) => item.tracking_id === incoming.tracking_id);
  let next;
  if (idx === -1) {
    next = [incoming, ...list];
  } else {
    next = [...list];
    next[idx] = incoming;
  }
  return next.sort(
    (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
  );
}

export default function App() {
  const [activeNav, setActiveNav] = useState("overview");
  const [shipments, setShipments] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [wsConnected, setWsConnected] = useState(false);
  const [storageMode, setStorageMode] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [focusUpdateForm, setFocusUpdateForm] = useState(false);

  const reconnectTimerRef = useRef(null);
  const needsResyncRef = useRef(false);

  const refreshInventory = useCallback(async () => {
    try {
      const inv = await fetchInventory();
      setInventory(inv);
    } catch {
      // Keep existing inventory list if transient refresh fails
    }
  }, []);

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [list, inv, health] = await Promise.all([
        fetchShipments(),
        fetchInventory().catch(() => []),
        fetchHealth().catch(() => null),
      ]);
      setShipments(list);
      setInventory(inv);
      if (health?.storage) {
        setStorageMode(health.storage);
      }
    } catch (err) {
      setError(err.message || "Unable to load shipments from backend.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  useEffect(() => {
    let active = true;
    let socket = null;

    const connect = () => {
      if (!active) return;
      socket = new WebSocket(WS_SHIPMENTS_URL);

      socket.onopen = () => {
        if (!active) return;
        setWsConnected(true);
        if (needsResyncRef.current) {
          needsResyncRef.current = false;
          Promise.all([fetchShipments(), fetchInventory().catch(() => null)])
            .then(([list, inv]) => {
              if (!active) return;
              setShipments(list);
              if (inv) setInventory(inv);
              setError("");
            })
            .catch(() => {
              // Keep existing list if resync fetch fails transiently
            });
        }
      };

      socket.onmessage = (event) => {
        if (!active) return;
        try {
          const message = JSON.parse(event.data);
          if (
            (message.event === "created" || message.event === "updated") &&
            message.data
          ) {
            setShipments((prev) => upsertShipment(prev, message.data));
            refreshInventory();
          }
        } catch {
          // Ignore malformed non-JSON messages
        }
      };

      socket.onclose = () => {
        if (!active) return;
        setWsConnected(false);
        needsResyncRef.current = true;
        reconnectTimerRef.current = setTimeout(connect, 2500);
      };

      socket.onerror = () => {
        socket?.close();
      };
    };

    connect();

    return () => {
      active = false;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
      }
      if (socket) {
        socket.close();
      }
    };
  }, [refreshInventory]);

  const kpis = useMemo(() => {
    let inTransit = 0;
    let delayed = 0;
    let delivered = 0;
    for (const s of shipments) {
      if (s.status === "IN_TRANSIT") inTransit += 1;
      else if (s.status === "DELAYED") delayed += 1;
      else if (s.status === "DELIVERED") delivered += 1;
    }
    return {
      total: shipments.length,
      inTransit,
      delayed,
      delivered,
    };
  }, [shipments]);

  const statusCounts = useMemo(() => {
    const counts = { ALL: shipments.length };
    for (const st of SHIPMENT_STATUSES) {
      counts[st] = 0;
    }
    for (const s of shipments) {
      counts[s.status] = (counts[s.status] || 0) + 1;
    }
    return counts;
  }, [shipments]);

  const filteredShipments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return shipments.filter((s) => {
      if (statusFilter !== "ALL" && s.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return [
        s.tracking_id,
        s.paper_type,
        s.origin,
        s.destination,
        s.supplier,
        s.last_location,
      ].some((field) => String(field || "").toLowerCase().includes(q));
    });
  }, [shipments, statusFilter, searchQuery]);

  const filteredInventory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return inventory;
    return inventory.filter((item) =>
      [item.id, item.branch, item.paper_type, item.supplier, item.risk_level].some(
        (field) => String(field || "").toLowerCase().includes(q)
      )
    );
  }, [inventory, searchQuery]);

  const criticalInventoryCount = useMemo(
    () => inventory.filter((item) => item.risk_level === "CRITICAL").length,
    [inventory]
  );

  const selectedShipment = useMemo(
    () => shipments.find((s) => s.tracking_id === selectedId) || null,
    [shipments, selectedId]
  );

  const handleCreateShipment = async (payload) => {
    const created = await createShipment(payload);
    setShipments((prev) => upsertShipment(prev, created));
    refreshInventory();
  };

  const handleUpdateStatus = async (trackingId, payload) => {
    const updated = await updateShipmentStatus(trackingId, payload);
    setShipments((prev) => upsertShipment(prev, updated));
    refreshInventory();
  };

  const handleRestock = async (itemId) => {
    const result = await triggerRestock(itemId);
    if (result?.shipment) {
      setShipments((prev) => upsertShipment(prev, result.shipment));
    }
    await refreshInventory();
    return result;
  };

  const handleUpdateInventory = async (itemId, payload) => {
    await updateInventory(itemId, payload);
    await refreshInventory();
  };

  const openDrawer = (trackingId, focusUpdate = false) => {
    setSelectedId(trackingId);
    setFocusUpdateForm(focusUpdate);
  };

  const headerMeta = VIEW_HEADERS[activeNav] || VIEW_HEADERS.overview;
  const showTable = activeNav === "overview" || activeNav === "shipments";

  return (
    <div className="workspace-layout">
      <Sidebar
        activeNav={activeNav}
        onSelectNav={setActiveNav}
        wsConnected={wsConnected}
        shipmentCount={shipments.length}
        criticalInventoryCount={criticalInventoryCount}
      />

      <div className="main-column">
        <header className="top-header">
          <div className="header-title-group">
            <h1>{headerMeta.title}</h1>
            <p className="header-description">{headerMeta.description}</p>
          </div>

          <div className="header-controls">
            {activeNav !== "settings" && (
              <div className="header-search-wrap">
                <svg
                  className="search-icon"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  aria-hidden="true"
                >
                  <circle cx="7" cy="7" r="4.5" />
                  <path d="m10.5 10.5 3 3" strokeLinecap="round" />
                </svg>
                <input
                  type="search"
                  className="search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ID, paper, route, location..."
                  aria-label="Search shipments"
                />
              </div>
            )}

            <div
              className={`ws-pill ${wsConnected ? "ws-live" : "ws-disconnected"}`}
              title={
                wsConnected
                  ? "Connected to real-time WebSocket stream"
                  : "WebSocket disconnected — attempting reconnect"
              }
            >
              <span className="ws-dot" />
              {wsConnected ? "LIVE" : "DISCONNECTED"}
            </div>

            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setIsNewModalOpen(true)}
            >
              + New Shipment
            </button>
          </div>
        </header>

        <main className="content-area">
          {error && (
            <div className="alert-error banner-alert">
              <span>{error}</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={loadInitialData}
              >
                Retry
              </button>
            </div>
          )}

          {activeNav === "overview" && (
            <section className="metrics-strip" aria-label="Operational Summary">
              <div className="metric-cell">
                <span className="metric-label">Total Shipments</span>
                <strong className="metric-value tabular-nums">{kpis.total}</strong>
              </div>
              <div className="metric-cell">
                <span className="metric-label">
                  <span className="metric-indicator ind-transit" />
                  In Transit
                </span>
                <strong className="metric-value tabular-nums">{kpis.inTransit}</strong>
              </div>
              <div className="metric-cell">
                <span className="metric-label">
                  <span className="metric-indicator ind-delayed" />
                  Delayed
                </span>
                <strong className="metric-value tabular-nums">{kpis.delayed}</strong>
              </div>
              <div className="metric-cell">
                <span className="metric-label">
                  <span className="metric-indicator ind-delivered" />
                  Delivered
                </span>
                <strong className="metric-value tabular-nums">{kpis.delivered}</strong>
              </div>
            </section>
          )}

          {showTable && (
            <section className="surface-panel">
              <div className="table-toolbar">
                <div className="filter-tabs" role="tablist" aria-label="Filter by status">
                  {FILTER_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      role="tab"
                      aria-selected={statusFilter === opt}
                      className={`filter-tab ${statusFilter === opt ? "active" : ""}`}
                      onClick={() => setStatusFilter(opt)}
                    >
                      <span>{opt === "ALL" ? "All" : opt.replace("_", " ")}</span>
                      <span className="tab-count tabular-nums">
                        {statusCounts[opt] ?? 0}
                      </span>
                    </button>
                  ))}
                </div>
                <span className="toolbar-meta tabular-nums">
                  {filteredShipments.length} of {shipments.length} shown
                </span>
              </div>

              {loading ? (
                <div className="empty-state">Loading shipment ledger...</div>
              ) : filteredShipments.length === 0 ? (
                <div className="empty-state">
                  No shipments match the current search or status filter.
                </div>
              ) : (
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Tracking ID</th>
                        <th>Paper Type</th>
                        <th className="num-col">Quantity</th>
                        <th>Origin</th>
                        <th>Destination</th>
                        <th>Current Location</th>
                        <th>Estimated Delivery</th>
                        <th>Status</th>
                        <th className="actions-col">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredShipments.map((s) => (
                        <tr
                          key={s.tracking_id}
                          className="table-row-clickable"
                          onClick={() => openDrawer(s.tracking_id, false)}
                        >
                          <td>
                            <span className="tracking-id mono">{s.tracking_id}</span>
                          </td>
                          <td>
                            <div className="cell-primary">{s.paper_type}</div>
                            <div className="cell-secondary">{s.supplier}</div>
                          </td>
                          <td className="num-col tabular-nums">{s.quantity}</td>
                          <td>{s.origin}</td>
                          <td>{s.destination}</td>
                          <td className="muted-cell">{s.last_location}</td>
                          <td className="tabular-nums muted-cell">{s.eta}</td>
                          <td>
                            <StatusBadge status={s.status} />
                          </td>
                          <td
                            className="actions-col"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="row-actions">
                              <button
                                type="button"
                                className="btn-link"
                                onClick={() => openDrawer(s.tracking_id, false)}
                              >
                                Details
                              </button>
                              <span className="action-sep" aria-hidden="true">
                                ·
                              </span>
                              <button
                                type="button"
                                className="btn-link btn-link-primary"
                                onClick={() => openDrawer(s.tracking_id, true)}
                              >
                                Update
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {activeNav === "inventory" && (
            <InventoryView
              items={filteredInventory}
              loading={loading}
              onRestock={handleRestock}
              onUpdateStock={handleUpdateInventory}
              onInspectShipment={(tid) => openDrawer(tid, false)}
            />
          )}

          {activeNav === "tracking" && (
            <TrackingView shipments={filteredShipments} onOpenDrawer={openDrawer} />
          )}

          {activeNav === "activity" && (
            <ActivityView shipments={filteredShipments} onOpenDrawer={openDrawer} />
          )}

          {activeNav === "settings" && (
            <SettingsView
              wsConnected={wsConnected}
              storageMode={storageMode}
              shipmentCount={shipments.length}
              onRefresh={loadInitialData}
            />
          )}
        </main>
      </div>

      <NewShipmentModal
        isOpen={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        onCreate={handleCreateShipment}
      />

      <ShipmentDrawer
        shipment={selectedShipment}
        focusUpdateForm={focusUpdateForm}
        onClose={() => setSelectedId(null)}
        onUpdateStatus={handleUpdateStatus}
      />
    </div>
  );
}
