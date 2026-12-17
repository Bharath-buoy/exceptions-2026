import React, { useMemo, useState } from "react";

const RISK_META = {
  CRITICAL: { label: "CRITICAL", className: "badge-delayed" },
  LOW: { label: "LOW", className: "badge-dispatched" },
  HEALTHY: { label: "HEALTHY", className: "badge-delivered" },
};

export default function InventoryView({
  items,
  loading,
  onRestock,
  onUpdateStock,
  onInspectShipment,
}) {
  const [restockingId, setRestockingId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editStock, setEditStock] = useState("");
  const [editUsage, setEditUsage] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [banner, setBanner] = useState(null);
  const [actionError, setActionError] = useState("");

  const kpis = useMemo(() => {
    let critical = 0;
    let low = 0;
    let delayedUnits = 0;
    let totalReorders = 0;
    for (const item of items) {
      if (item.risk_level === "CRITICAL") critical += 1;
      else if (item.risk_level === "LOW") low += 1;
      delayedUnits += item.incoming_delayed || 0;
      totalReorders += item.recommended_reorder_qty || 0;
    }
    return { critical, low, delayedUnits, totalReorders };
  }, [items]);

  const handleReorder = async (item) => {
    setActionError("");
    setBanner(null);
    setRestockingId(item.id);
    try {
      const result = await onRestock(item.id);
      const created = result?.shipment;
      setBanner({
        trackingId: created?.tracking_id,
        message: `Created restock shipment ${created?.tracking_id || ""} (${created?.quantity} reams) to ${item.branch} and broadcast to Shipment Tracker.`,
      });
    } catch (err) {
      setActionError(err.message || "Failed to trigger restock shipment.");
    } finally {
      setRestockingId(null);
    }
  };

  const startEdit = (item) => {
    setActionError("");
    setEditingId(item.id);
    setEditStock(String(item.current_stock));
    setEditUsage(String(item.daily_usage_rate));
  };

  const handleSaveEdit = async (e, itemId) => {
    e.preventDefault();
    setActionError("");
    const stockVal = Number(editStock);
    const usageVal = Number(editUsage);
    if (!Number.isInteger(stockVal) || stockVal < 0) {
      setActionError("Current stock must be a non-negative whole number.");
      return;
    }
    if (Number.isNaN(usageVal) || usageVal <= 0) {
      setActionError("Daily usage must be greater than 0.");
      return;
    }

    setSavingEdit(true);
    try {
      await onUpdateStock(itemId, {
        current_stock: stockVal,
        daily_usage_rate: usageVal,
      });
      setEditingId(null);
    } catch (err) {
      setActionError(err.message || "Failed to update inventory values.");
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <>
      <section className="metrics-strip" aria-label="Inventory Risk Summary">
        <div className="metric-cell">
          <span className="metric-label">
            <span className="metric-indicator ind-delayed" />
            Critical Shortages
          </span>
          <strong className="metric-value tabular-nums">{kpis.critical}</strong>
        </div>
        <div className="metric-cell">
          <span className="metric-label">
            <span className="metric-indicator ind-warning" />
            Low Stock
          </span>
          <strong className="metric-value tabular-nums">{kpis.low}</strong>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Delayed Incoming Units</span>
          <strong className="metric-value tabular-nums">{kpis.delayedUnits}</strong>
        </div>
        <div className="metric-cell">
          <span className="metric-label">
            <span className="metric-indicator ind-transit" />
            Total Recommended Reorders
          </span>
          <strong className="metric-value tabular-nums">{kpis.totalReorders}</strong>
        </div>
      </section>

      {banner && (
        <div className="alert-success banner-alert" role="status">
          <span>{banner.message}</span>
          {banner.trackingId && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onInspectShipment(banner.trackingId)}
            >
              View {banner.trackingId}
            </button>
          )}
        </div>
      )}

      {actionError && <div className="alert-error">{actionError}</div>}

      <section className="surface-panel">
        <div className="panel-header-bar">
          <span className="panel-title">Branch Stock Forecast & Reorder Queue</span>
          <span className="muted-text tabular-nums">{items.length} monitored SKUs</span>
        </div>

        {loading ? (
          <div className="empty-state">Calculating inventory predictions...</div>
        ) : items.length === 0 ? (
          <div className="empty-state">No inventory records match the current search.</div>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Branch</th>
                  <th>Paper Type</th>
                  <th className="num-col">Current Stock</th>
                  <th className="num-col">Daily Usage</th>
                  <th>Incoming (On-time / Delayed)</th>
                  <th className="num-col">Days to Stockout</th>
                  <th>Risk</th>
                  <th>Recommended Reorder</th>
                  <th className="actions-col">Action</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const risk = RISK_META[item.risk_level] || RISK_META.HEALTHY;
                  const canReorder =
                    (item.risk_level === "CRITICAL" || item.risk_level === "LOW") &&
                    item.recommended_reorder_qty > 0;
                  const isEditing = editingId === item.id;

                  return (
                    <tr key={item.id}>
                      <td>
                        <div className="cell-primary">{item.branch}</div>
                        <div className="cell-secondary mono">{item.id}</div>
                      </td>
                      <td>
                        <div className="cell-primary">{item.paper_type}</div>
                        <div className="cell-secondary">
                          {item.supplier} · {item.lead_time_days}d lead
                        </div>
                      </td>
                      <td className="num-col tabular-nums">
                        {isEditing ? (
                          <input
                            type="number"
                            min="0"
                            className="inline-num-input"
                            value={editStock}
                            onChange={(e) => setEditStock(e.target.value)}
                            aria-label="Current stock"
                          />
                        ) : (
                          <span>{item.current_stock}</span>
                        )}
                      </td>
                      <td className="num-col tabular-nums muted-cell">
                        {isEditing ? (
                          <input
                            type="number"
                            min="1"
                            step="1"
                            className="inline-num-input"
                            value={editUsage}
                            onChange={(e) => setEditUsage(e.target.value)}
                            aria-label="Daily usage"
                          />
                        ) : (
                          <span>{item.daily_usage_rate}/d</span>
                        )}
                      </td>
                      <td className="tabular-nums">
                        <div className="incoming-split">
                          <span className="incoming-ok">+{item.incoming_on_time} on-time</span>
                          <span className="action-sep">/</span>
                          <span
                            className={
                              item.incoming_delayed > 0 ? "incoming-delayed" : "muted-cell"
                            }
                          >
                            {item.incoming_delayed} delayed
                          </span>
                        </div>
                      </td>
                      <td className="num-col tabular-nums">
                        <div className="cell-primary">{item.days_until_stockout}d</div>
                        {item.incoming_on_time > 0 && (
                          <div className="cell-secondary">
                            {item.projected_days}d projected
                          </div>
                        )}
                      </td>
                      <td>
                        <span className={`status-badge ${risk.className}`}>
                          <span className="status-dot" aria-hidden="true" />
                          {risk.label}
                        </span>
                      </td>
                      <td className="reorder-cell">
                        <div className="cell-primary tabular-nums">
                          {item.recommended_reorder_qty > 0
                            ? `${item.recommended_reorder_qty} reams`
                            : "0 reams"}
                        </div>
                        <div className="reorder-reason">{item.recommendation_reason}</div>
                      </td>
                      <td className="actions-col">
                        {isEditing ? (
                          <div className="row-actions">
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={savingEdit}
                              onClick={(e) => handleSaveEdit(e, item.id)}
                            >
                              {savingEdit ? "Saving..." : "Save"}
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => setEditingId(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="row-actions">
                            {canReorder && (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                disabled={restockingId === item.id}
                                onClick={() => handleReorder(item)}
                              >
                                {restockingId === item.id ? "Ordering..." : "Reorder Now"}
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn-link"
                              onClick={() => startEdit(item)}
                            >
                              Edit
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
