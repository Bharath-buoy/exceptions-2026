import React from "react";

const NAV_ITEMS = [
  { id: "overview", label: "Overview" },
  { id: "shipments", label: "Shipments" },
  { id: "inventory", label: "Inventory" },
  { id: "tracking", label: "Tracking" },
  { id: "activity", label: "Activity" },
  { id: "settings", label: "Settings" },
];

function NavIcon({ id }) {
  switch (id) {
    case "overview":
      return (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <rect x="2" y="2" width="5" height="5" rx="1" />
          <rect x="9" y="2" width="5" height="5" rx="1" />
          <rect x="2" y="9" width="5" height="5" rx="1" />
          <rect x="9" y="9" width="5" height="5" rx="1" />
        </svg>
      );
    case "shipments":
      return (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="M2.5 5.5 8 2.5l5.5 3v5L8 13.5l-5.5-3v-5Z" />
          <path d="M2.5 5.5 8 8.5l5.5-3M8 8.5v5" />
        </svg>
      );
    case "inventory":
      return (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="M2.5 13.5h11M4 11V7.5M8 11V4.5M12 11V6" strokeLinecap="round" />
        </svg>
      );
    case "tracking":
      return (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <circle cx="8" cy="7" r="2.2" />
          <path d="M13 7c0 3.8-5 7-5 7S3 10.8 3 7a5 5 0 1 1 10 0Z" />
        </svg>
      );
    case "activity":
      return (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="M2 8h2.5l1.8-4 3.4 8 1.8-4H14" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <circle cx="8" cy="8" r="2.2" />
          <path d="M8 2v1.5M8 12.5V14M2 8h1.5M12.5 8H14M3.8 3.8l1 1M11.2 11.2l1 1M12.2 3.8l-1 1M4.8 11.2l-1 1" strokeLinecap="round" />
        </svg>
      );
  }
}

export default function Sidebar({
  activeNav,
  onSelectNav,
  wsConnected,
  shipmentCount,
  criticalInventoryCount = 0,
}) {
  return (
    <aside className="sidebar" aria-label="Primary Navigation">
      <div className="sidebar-brand">
        <div className="brand-mark" aria-hidden="true">
          S
        </div>
        <div className="brand-text">
          <span className="brand-name">ShipSyndicate</span>
          <span className="brand-tagline">Shipment Intelligence</span>
        </div>
      </div>

      <nav className="sidebar-nav">
        <div className="nav-section-label">Operations</div>
        {NAV_ITEMS.map((item) => {
          const isActive = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${isActive ? "active" : ""}`}
              onClick={() => onSelectNav(item.id)}
              aria-current={isActive ? "page" : undefined}
            >
              <span className="nav-icon">
                <NavIcon id={item.id} />
              </span>
              <span className="nav-label">{item.label}</span>
              {item.id === "shipments" && (
                <span className="nav-badge">{shipmentCount}</span>
              )}
              {item.id === "inventory" && criticalInventoryCount > 0 && (
                <span className="nav-badge nav-badge-danger">{criticalInventoryCount}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <div className="sidebar-stream-meta">
          <span className={`stream-dot ${wsConnected ? "online" : "offline"}`} />
          <span>{wsConnected ? "Stream connected" : "Stream offline"}</span>
        </div>
        <div className="team-identity">
          <span className="team-label">TEAM</span>
          <span className="team-name">NULL SYNDICATE</span>
        </div>
      </div>
    </aside>
  );
}
