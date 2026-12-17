import React, { useEffect, useState } from "react";
import { SHIPMENT_STATUSES } from "./StatusBadge";

const BRANCH_SUGGESTIONS = [
  "Scranton, PA",
  "Nashua, NH",
  "Stamford, CT",
  "Utica, NY",
  "Buffalo, NY",
  "Albany, NY",
];

function defaultEtaDate() {
  const d = new Date();
  d.setDate(d.getDate() + 2);
  return d.toISOString().slice(0, 10);
}

function createInitialForm() {
  return {
    paper_type: "",
    quantity: "250",
    origin: "Scranton, PA",
    destination: "",
    supplier: "",
    status: "PENDING",
    eta: defaultEtaDate(),
    last_location: "",
    note: "",
  };
}

export default function NewShipmentModal({ isOpen, onClose, onCreate }) {
  const [form, setForm] = useState(createInitialForm);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const paperType = form.paper_type.trim();
    const origin = form.origin.trim();
    const destination = form.destination.trim();
    const supplier = form.supplier.trim();
    const quantity = Number(form.quantity);

    if (!paperType || !origin || !destination || !supplier || !form.eta) {
      setError("Please fill in all required shipment fields.");
      return;
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      setError("Quantity must be a positive whole number.");
      return;
    }

    setSubmitting(true);
    try {
      await onCreate({
        paper_type: paperType,
        quantity,
        origin,
        destination,
        supplier,
        status: form.status,
        eta: form.eta,
        last_location: form.last_location.trim() || undefined,
        note: form.note.trim() || undefined,
      });
      setForm(createInitialForm());
      onClose();
    } catch (err) {
      setError(err.message || "Failed to create shipment.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-shipment-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 id="new-shipment-title">New Shipment</h2>
            <p className="muted-text">
              Register a new dispatch order and publish it to live consoles.
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal">
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="form-grid" noValidate>
          {error && <div className="alert-error full-span">{error}</div>}

          <label className="field full-span">
            <span>Paper Type *</span>
            <input
              name="paper_type"
              value={form.paper_type}
              onChange={handleChange}
              placeholder="e.g., 20lb Standard Copy Paper (8.5x11)"
              required
            />
          </label>

          <label className="field">
            <span>Quantity (Reams) *</span>
            <input
              type="number"
              name="quantity"
              min="1"
              step="1"
              value={form.quantity}
              onChange={handleChange}
              placeholder="250"
              required
            />
          </label>

          <label className="field">
            <span>Supplier *</span>
            <input
              name="supplier"
              value={form.supplier}
              onChange={handleChange}
              placeholder="e.g., Hammermill Paper Co."
              required
            />
          </label>

          <label className="field">
            <span>Origin *</span>
            <input
              name="origin"
              list="dm-branches"
              value={form.origin}
              onChange={handleChange}
              placeholder="Scranton, PA"
              required
            />
          </label>

          <label className="field">
            <span>Destination *</span>
            <input
              name="destination"
              list="dm-branches"
              value={form.destination}
              onChange={handleChange}
              placeholder="Nashua, NH"
              required
            />
          </label>

          <label className="field">
            <span>Initial Status</span>
            <select name="status" value={form.status} onChange={handleChange}>
              {SHIPMENT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st.replace("_", " ")}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Estimated Delivery *</span>
            <input
              type="date"
              name="eta"
              value={form.eta}
              onChange={handleChange}
              required
            />
          </label>

          <label className="field full-span">
            <span>Current Location</span>
            <input
              name="last_location"
              value={form.last_location}
              onChange={handleChange}
              placeholder="Optional — defaults to origin facility"
            />
          </label>

          <label className="field full-span">
            <span>Dispatch Note</span>
            <input
              name="note"
              value={form.note}
              onChange={handleChange}
              placeholder="Optional handling instructions or manifest note"
            />
          </label>

          <datalist id="dm-branches">
            {BRANCH_SUGGESTIONS.map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>

          <div className="modal-actions full-span">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? "Creating..." : "Create Shipment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
