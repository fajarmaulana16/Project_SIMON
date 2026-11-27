const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001/api";

async function requestStaff(token, path, options = {}, fallbackMessage) {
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

export function fetchStaffDashboard(token) {
  return requestStaff(token, "/staff/dashboard", {}, "Gagal memuat dashboard Staff.");
}

export function fetchStaffTaskHistory(token, taskId) {
  return requestStaff(
    token,
    `/staff/tasks/${taskId}/progress-history`,
    {},
    "Gagal memuat riwayat progres pekerjaan."
  );
}

export function fetchStaffProgressHistory(token, filters) {
  const query = new URLSearchParams({
    page: String(filters.page),
    page_size: String(filters.pageSize),
    search: filters.search,
    status_pekerjaan: filters.statusPekerjaan,
    tanggal_mulai: filters.tanggalMulai,
    tanggal_akhir: filters.tanggalAkhir,
  });
  return requestStaff(
    token,
    `/staff/progress-history?${query.toString()}`,
    {},
    "Gagal memuat riwayat progres."
  );
}

export function fetchStaffJobProgressHistory(token, taskId) {
  return requestStaff(
    token,
    `/staff/progress-history/jobs/${taskId}`,
    {},
    "Gagal memuat riwayat progres pekerjaan."
  );
}

export function submitStaffProgress(token, taskId, formData) {
  return requestStaff(
    token,
    `/staff/tasks/${taskId}/progress`,
    { method: "POST", body: formData },
    "Gagal memperbarui progres."
  );
}

export async function downloadStaffProgressAttachment(token, attachmentId) {
  const response = await fetch(`${API_URL}/staff/progress-attachments/${attachmentId}`, {
    headers: { Authorization: `Bearer ${token || ""}` },
  });
  if (!response.ok) {
    const data = await response.json();
    throw new Error(data.message || "Gagal mengunduh lampiran.");
  }
  return response.blob();
}
