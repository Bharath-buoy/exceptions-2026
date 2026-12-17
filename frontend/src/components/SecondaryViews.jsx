import React, { useMemo } from "react";
import { API_BASE_URL, WS_SHIPMENTS_URL } from "../services/api";
import StatusBadge from "./StatusBadge";

function formatDateTime(ts) {
  if (!ts) return "—";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function TrackingView({ shipments, onOpenDrawer }) {
  if (shipments.length === 0) {
    return (
      <div className="surface-panel empty-state">
        No shipments match the current search filter.
      </div>
    );
  }

  return (
    <div className="surface-panel">
      <div className="panel-header-bar">
        <span className="panel-title">Active Route Checkpoints</span>
        <span className="muted-text">{shipments.length} tracked corridors</span>
      </div>
      <div className="tracking-list">
        {shipments.map((s) => (
          <div
            key={s.tracking_id}
            className="tracking-row"
            onClick={() => onOpenDrawer(s.tracking_id, false)}
          >
            <div className="tracking-row-main">
              <div className="tracking-row-top">
                <span className="tracking-id mono">{s.tracking_id}</span>
                <StatusBadge status={s.status} />
                <span className="tracking-paper">{s.paper_type}</span>
              </div>
              <div className="tracking-corridor">
                <span>{s.origin}</span>
                <span className="corridor-sep">→</span>
                <strong className="corridor-current">{s.last_location}</strong>
                <span className="corridor-sep">→</span>
                <span>{s.destination}</span>
              </div>
            </div>
            <div className="tracking-row-meta">
              <div className="meta-pair">
                <span className="meta-label">ETA</span>
                <span className="meta-val tabular-nums">{s.eta}</span>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenDrawer(s.tracking_id, true);
                }}
              >
                Update
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ActivityView({ shipments, onOpenDrawer }) {
  const events = useMemo(() => {
    const items = [];
    for (const s of shipments) {
      for (const h of s.history || []) {
        items.push({
          tracking_id: s.tracking_id,
          paper_type: s.paper_type,
          origin: s.origin,
          destination: s.destination,
          status: h.status,
          location: h.location,
          timestamp: h.timestamp,
          note: h.note,
        });
      }
    }
    return items.sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }, [shipments]);

  if (events.length === 0) {
    return (
      <div className="surface-panel empty-state">
        No shipment activity events found.
      </div>
    );
  }

  return (
    <div className="surface-panel">
      <div className="panel-header-bar">
        <span className="panel-title">Chronological Event Ledger</span>
        <span className="muted-text">{events.length} recorded checkpoints</span>
      </div>
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Timestamp</th>
              <th>Tracking ID</th>
              <th>Status</th>
              <th>Checkpoint Location</th>
              <th>Event Note</th>
            </tr>
          </thead>
          <tbody>
            {events.map((ev, idx) => (
              <tr
                key={`${ev.tracking_id}-${ev.timestamp}-${idx}`}
                className="table-row-clickable"
                onClick={() => onOpenDrawer(ev.tracking_id, false)}
              >
                <td className="muted-cell tabular-nums">{formatDateTime(ev.timestamp)}</td>
                <td>
                  <span className="tracking-id mono">{ev.tracking_id}</span>
                </td>
                <td>
                  <StatusBadge status={ev.status} />
                </td>
                <td>{ev.location}</td>
                <td className="muted-cell">{ev.note || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SettingsView({ wsConnected, storageMode, shipmentCount, onRefresh }) {
  return (
    <div className="surface-panel settings-panel">
      <div className="panel-header-bar">
        <span className="panel-title">Platform & Stream Configuration</span>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRefresh}>
          Refresh Feed
        </button>
      </div>
      <div className="settings-list">
        <div className="settings-row">
          <div>
            <div className="settings-label">REST API Endpoint</div>
            <div className="settings-desc">Configured via VITE_API_URL environment variable</div>
          </div>
          <code className="settings-code">{API_BASE_URL}</code>
        </div>
        <div className="settings-row">
          <div>
            <div className="settings-label">WebSocket Stream</div>
            <div className="settings-desc">Real-time shipment broadcast channel</div>
          </div>
          <code className="settings-code">{WS_SHIPMENTS_URL}</code>
        </div>
        <div className="settings-row">
          <div>
            <div className="settings-label">Connection State</div>
            <div className="settings-desc">Live socket status to backend dispatcher</div>
          </div>
          <span className={`ws-pill ${wsConnected ? "ws-live" : "ws-disconnected"}`}>
            <span className="ws-dot" />
            {wsConnected ? "LIVE" : "DISCONNECTED"}
          </span>
        </div>
        <div className="settings-row">
          <div>
            <div className="settings-label">Persistence Layer</div>
            <div className="settings-desc">Reported by backend /api/health endpoint</div>
          </div>
          <span className="settings-value">{storageMode || "Unknown"}</span>
        </div>
        <div className="settings-row">
          <div>
            <div className="settings-label">Loaded Shipments</div>
            <div className="settings-desc">Records currently synchronized in client state</div>
          </div>
          <span className="settings-value tabular-nums">{shipmentCount}</span>
        </div>
      </div>
    </div>
  );
}
