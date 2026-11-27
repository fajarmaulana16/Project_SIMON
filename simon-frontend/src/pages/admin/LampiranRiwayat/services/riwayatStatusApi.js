const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001/api";

function queryString(filters) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== "" && value !== null && value !== undefined) {
      params.set(key, String(value));
    }
  });
  return params.toString();
}

async function requestJson(token, path, signal) {
  const response = await fetch(`${API_URL}${path}`, {
    headers: { Authorization: `Bearer ${token || ""}` },
    signal,
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Gagal memuat riwayat status.");
  }
  return data;
}

export function fetchAdminStatusHistory(token, filters, signal) {
  return requestJson(
    token,
    `/admin/audit/status-history?${queryString(filters)}`,
    signal
  );
}

export function fetchAdminStatusHistoryDetail(token, historyId, signal) {
  return requestJson(
    token,
    `/admin/audit/status-history/${encodeURIComponent(historyId)}`,
    signal
  );
}
