const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001/api";

async function requestAdmin(token, path, options = {}, fallbackMessage) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...options.headers,
      Authorization: `Bearer ${token || ""}`,
    },
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || fallbackMessage);
  return data;
}

export function fetchAdminProgress(token, filters, signal) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== "" && value !== null && value !== undefined) {
      params.set(key, String(value));
    }
  });
  return requestAdmin(
    token,
    `/admin/progress?${params.toString()}`,
    { signal },
    "Gagal memuat laporan progres."
  );
}

export function fetchAdminProgressDetail(token, progressId) {
  return requestAdmin(
    token,
    `/admin/progress/${progressId}/detail`,
    {},
    "Gagal memuat detail laporan progres."
  );
}

export async function downloadAdminProgressAttachment(token, attachmentId) {
  const response = await fetch(`${API_URL}/admin/progress-attachments/${attachmentId}`, {
    headers: { Authorization: `Bearer ${token || ""}` },
  });
  if (!response.ok) {
    const data = await response.json();
    throw new Error(data.message || "Gagal mengunduh lampiran.");
  }
  return response.blob();
}
