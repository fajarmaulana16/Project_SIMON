const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001/api";

async function requestJson(token, path, signal) {
  const response = await fetch(`${API_URL}${path}`, {
    headers: { Authorization: `Bearer ${token || ""}` },
    signal,
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Gagal memuat data lampiran.");
  }
  return data;
}

function queryString(filters) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== "" && value !== null && value !== undefined) {
      params.set(key, String(value));
    }
  });
  return params.toString();
}

export function fetchAdminAttachments(token, filters, signal) {
  return requestJson(
    token,
    `/admin/audit/attachments?${queryString(filters)}`,
    signal
  );
}

export function fetchAdminAttachmentDetail(token, attachmentId, signal) {
  return requestJson(
    token,
    `/admin/audit/attachments/${encodeURIComponent(attachmentId)}`,
    signal
  );
}

export async function fetchAdminAttachmentFile(token, attachmentId, preview = false) {
  const previewParam = preview ? "?preview=true" : "";
  const response = await fetch(
    `${API_URL}/admin/audit/attachments/${encodeURIComponent(attachmentId)}/file${previewParam}`,
    { headers: { Authorization: `Bearer ${token || ""}` } }
  );
  if (!response.ok) {
    let message = "Gagal mengambil file lampiran.";
    try {
      const data = await response.json();
      message = data.message || message;
    } catch {
      // Keep the explicit fallback for non-JSON server errors.
    }
    throw new Error(message);
  }
  return response.blob();
}
