const DEFAULT_API_URL = "http://localhost:8000";

function normalizeApiUrl(rawUrl) {
  return (rawUrl || DEFAULT_API_URL).trim().replace(/\/+$/, "");
}

function deriveWsUrl(apiUrl) {
  const parsed = new URL(apiUrl);
  parsed.protocol = parsed.protocol === "https:" ? "wss:" : "ws:";
  parsed.pathname = "/ws/shipments";
  parsed.search = "";
  parsed.hash = "";
  return parsed.toString();
}

export const API_BASE_URL = normalizeApiUrl(import.meta.env.VITE_API_URL);
export const WS_SHIPMENTS_URL =
  import.meta.env.VITE_WS_URL?.trim() || deriveWsUrl(API_BASE_URL);

async function handleResponse(res) {
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) {
        message = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
      }
    } catch {
      // Ignore JSON parse failure on error responses
    }
    throw new Error(message);
  }
  return res.json();
}

export async function fetchHealth() {
  const res = await fetch(`${API_BASE_URL}/api/health`);
  return handleResponse(res);
}

export async function fetchShipments({ status, search } = {}) {
  const params = new URLSearchParams();
  if (status && status !== "ALL") {
    params.set("status", status);
  }
  if (search && search.trim()) {
    params.set("search", search.trim());
  }
  const query = params.toString();
  const url = `${API_BASE_URL}/api/shipments${query ? `?${query}` : ""}`;
  const res = await fetch(url);
  return handleResponse(res);
}

export async function fetchShipment(trackingId) {
  const res = await fetch(`${API_BASE_URL}/api/shipments/${encodeURIComponent(trackingId)}`);
  return handleResponse(res);
}

export async function createShipment(payload) {
  const res = await fetch(`${API_BASE_URL}/api/shipments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse(res);
}

export async function updateShipmentStatus(trackingId, payload) {
  const res = await fetch(
    `${API_BASE_URL}/api/shipments/${encodeURIComponent(trackingId)}/status`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
  return handleResponse(res);
}

export async function fetchInventory() {
  const res = await fetch(`${API_BASE_URL}/api/inventory`);
  return handleResponse(res);
}

export async function updateInventory(itemId, payload) {
  const res = await fetch(`${API_BASE_URL}/api/inventory/${encodeURIComponent(itemId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse(res);
}

export async function triggerRestock(itemId, payload = null) {
  const options = { method: "POST" };
  if (payload) {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(payload);
  }
  const res = await fetch(
    `${API_BASE_URL}/api/inventory/${encodeURIComponent(itemId)}/restock`,
    options
  );
  return handleResponse(res);
}
