const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001/api";

async function requestSupervisorApi(token, path, options = {}, fallbackMessage) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...options.headers,
      Authorization: `Bearer ${token || ""}`,
    },
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || fallbackMessage);
  }
  return data;
}

export function fetchSupervisorHistory(token, filters, signal) {
  const searchParams = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== "" && value !== null && value !== undefined) {
      searchParams.set(key, String(value));
    }
  });
  return requestSupervisorApi(
    token,
    `/supervisor/history?${searchParams.toString()}`,
    { signal },
    "Gagal memuat riwayat pekerjaan."
  );
}

export function fetchSupervisorTaskDetail(token, taskId) {
  return requestSupervisorApi(
    token,
    `/supervisor/tasks/${taskId}/detail`,
    {},
    "Gagal memuat detail pekerjaan."
  );
}
