import React, { useEffect, useRef, useState } from "react";
import StatusBadge, { SHIPMENT_STATUSES } from "./StatusBadge";

function formatTimestamp(ts) {
  if (!ts) return "—";
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return ts;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ShipmentDrawer({
  shipment,
  focusUpdateForm,
  onClose,
  onUpdateStatus,
}) {
  const [status, setStatus] = useState("IN_TRANSIT");
  const [lastLocation, setLastLocation] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const statusSelectRef = useRef(null);

  useEffect(() => {
    if (!shipment) return;
    setStatus(shipment.status);
    setLastLocation(shipment.last_location || "");
    setNote("");
    setError("");
    // Reset form only when switching to a different shipment, not on live WS updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shipment?.tracking_id]);

  useEffect(() => {
    if (shipment && focusUpdateForm && statusSelectRef.current) {
      statusSelectRef.current.focus();
    }
  }, [shipment, focusUpdateForm]);

  useEffect(() => {
    if (!shipment) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [shipment, onClose]);

  if (!shipment) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const trimmedLocation = lastLocation.trim();
    if (!trimmedLocation) {
      setError("Current location is required.");
      return;
    }

    setSubmitting(true);
    try {
      await onUpdateStatus(shipment.tracking_id, {
        status,
        last_location: trimmedLocation,
        note: note.trim(),
      });
      setNote("");
    } catch (err) {
      setError(err.message || "Failed to update shipment status.");
    } finally {
      setSubmitting(false);
    }
  };

  const timeline = [...(shipment.history || [])].reverse();

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside
        className="drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-label={`Shipment ${shipment.tracking_id} details`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="drawer-header">
          <div>
            <div className="drawer-kicker">Shipment Details</div>
            <div className="drawer-title-row">
              <h2 className="mono">{shipment.tracking_id}</h2>
              <StatusBadge status={shipment.status} />
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close drawer">
            ✕
          </button>
        </div>

        <div className="drawer-body">
          <section className="drawer-section">
            <div className="detail-grid">
              <div className="detail-item">
                <span className="detail-label">Origin</span>
                <span className="detail-value">{shipment.origin}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Destination</span>
                <span className="detail-value">{shipment.destination}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Current Location</span>
                <span className="detail-value">{shipment.last_location}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Estimated Delivery</span>
                <span className="detail-value tabular-nums">{shipment.eta}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Paper Type</span>
                <span className="detail-value">{shipment.paper_type}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Quantity</span>
                <span className="detail-value tabular-nums">{shipment.quantity} reams</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Supplier</span>
                <span className="detail-value">{shipment.supplier}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Last Updated</span>
                <span className="detail-value">{formatTimestamp(shipment.updated_at)}</span>
              </div>
            </div>
          </section>

          <section className="drawer-section">
            <h3 className="drawer-section-title">Update Status</h3>
            <form onSubmit={handleSubmit} className="update-form" noValidate>
              {error && <div className="alert-error">{error}</div>}
              <div className="update-form-row">
                <label className="field">
                  <span>Status</span>
                  <select
                    ref={statusSelectRef}
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                  >
                    {SHIPMENT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st.replace("_", " ")}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  <span>Current Location *</span>
                  <input
                    value={lastLocation}
                    onChange={(e) => setLastLocation(e.target.value)}
                    placeholder="Checkpoint or branch"
                    required
                  />
                </label>
              </div>

              <label className="field">
                <span>Checkpoint Note</span>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional note (e.g., Cleared I-84 weigh station)"
                />
              </label>

              <div className="update-form-actions">
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? "Updating..." : "Update Status"}
                </button>
              </div>
            </form>
          </section>

          <section className="drawer-section">
            <div className="section-heading-row">
              <h3 className="drawer-section-title">Shipment History</h3>
              <span className="muted-text">{timeline.length} events</span>
            </div>
            <ol className="timeline">
              {timeline.map((entry, idx) => (
                <li key={`${entry.timestamp}-${idx}`} className="timeline-item">
                  <div className={`timeline-marker marker-${entry.status.toLowerCase()}`} />
                  <div className="timeline-content">
                    <div className="timeline-top">
                      <StatusBadge status={entry.status} />
                      <span className="timeline-time">{formatTimestamp(entry.timestamp)}</span>
                    </div>
                    <div className="timeline-location">{entry.location}</div>
                    {entry.note && <p className="timeline-note">{entry.note}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </aside>
    </div>
  );
}
