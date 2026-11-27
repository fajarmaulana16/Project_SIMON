const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001/api";

async function requestAdminWork(token, path, options = {}, fallbackMessage) {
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

export function fetchAdminTasks(token, filters, signal) {
  const searchParams = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== "" && value !== null && value !== undefined) {
      searchParams.set(key, String(value));
    }
  });
  return requestAdminWork(
    token,
    `/admin/tasks?${searchParams.toString()}`,
    { signal },
    "Gagal memuat daftar pekerjaan."
  );
}

export function fetchAdminTaskDetail(token, taskId) {
  return requestAdminWork(
    token,
    `/admin/tasks/${taskId}/detail`,
    {},
    "Gagal memuat detail pekerjaan."
  );
}

export function assignAdminTaskEvaluator(token, taskId, evaluatorId) {
  return requestAdminWork(
    token,
    `/admin/tasks/${taskId}/evaluator`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ evaluator_id: evaluatorId }),
    },
    "Gagal menyimpan penugasan Evaluator."
  );
}

export async function downloadAdminTaskAttachment(token, attachmentId) {
  const response = await fetch(`${API_URL}/admin/task-attachments/${attachmentId}`, {
    headers: { Authorization: `Bearer ${token || ""}` },
  });
  if (!response.ok) {
    const data = await response.json();
    throw new Error(data.message || "Gagal mengunduh lampiran.");
  }
  return response.blob();
}
