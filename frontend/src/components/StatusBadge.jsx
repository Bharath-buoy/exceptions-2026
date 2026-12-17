import React from "react";

export const SHIPMENT_STATUSES = [
  "PENDING",
  "DISPATCHED",
  "IN_TRANSIT",
  "DELAYED",
  "DELIVERED",
];

const STATUS_META = {
  PENDING: { label: "Pending", className: "badge-pending" },
  DISPATCHED: { label: "Dispatched", className: "badge-dispatched" },
  IN_TRANSIT: { label: "In Transit", className: "badge-in-transit" },
  DELAYED: { label: "Delayed", className: "badge-delayed" },
  DELIVERED: { label: "Delivered", className: "badge-delivered" },
};

export default function StatusBadge({ status }) {
  const meta = STATUS_META[status] || { label: status, className: "badge-pending" };
  return (
    <span className={`status-badge ${meta.className}`}>
      <span className="status-dot" aria-hidden="true" />
      {meta.label}
    </span>
  );
}
