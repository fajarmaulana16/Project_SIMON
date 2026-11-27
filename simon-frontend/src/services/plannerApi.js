const API_URL =
  import.meta.env.VITE_API_URL || "http://localhost:3001/api";

export const emptyPlannerDashboard = {
  summary: {
    total_rencana: 0,
    rencana_draft: 0,
    rencana_menunggu_review: 0,
    rencana_revisi: 0,
    rencana_disetujui: 0,
    rencana_berjalan: 0,
    rencana_selesai: 0,
  },
  evaluation: {
    jumlah_dievaluasi: 0,
    jumlah_rekomendasi: 0,
    rata_rata: null,
    summary: null,
    latest: null,
    criteria: [],
    results: [],
    resultsAvailable: false,
  },
  plans: [],
  notifications: [],
  options: {
    jenisPekerjaan: [],
    jenisPekerjaanFilter: [],
    fungsi: [],
    prioritas: [],
    staff: [],
  },
};

async function requestPlannerApi(token, path, options = {}, fallbackMessage) {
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

export async function fetchPlannerDashboard(token) {
  const data = await requestPlannerApi(
    token,
    "/planner/dashboard",
    {},
    "Gagal memuat dashboard planner."
  );
  const resultsAvailable = Array.isArray(data.evaluation?.results);
  return {
    summary: { ...emptyPlannerDashboard.summary, ...data.summary },
    evaluation: {
      ...emptyPlannerDashboard.evaluation,
      ...data.evaluation,
      results: resultsAvailable ? data.evaluation.results : [],
      resultsAvailable,
    },
    plans: data.plans || [],
    notifications: data.notifications || [],
    options: { ...emptyPlannerDashboard.options, ...data.options },
  };
}

export async function fetchPlannerPlanHistory(token, planId) {
  const data = await requestPlannerApi(
    token,
    `/planner/plans/${planId}/history`,
    {},
    "Gagal memuat riwayat rencana."
  );
  return data.history || [];
}

export async function fetchPlannerEvaluationDetail(token, evaluationId) {
  const data = await requestPlannerApi(
    token,
    `/planner/evaluations/${evaluationId}`,
    {},
    "Gagal memuat detail hasil evaluasi."
  );
  if (!data.evaluation || !Array.isArray(data.criteria)) {
    throw new Error("API mengirimkan detail hasil evaluasi yang tidak lengkap.");
  }
  return data;
}

export function fetchPlannerPlanDetail(token, planId) {
  return requestPlannerApi(
    token,
    `/planner/plans/${planId}/detail`,
    {},
    "Gagal memuat detail rencana."
  );
}

export function submitPlannerPlan(token, planId) {
  return requestPlannerApi(
    token,
    `/planner/plans/${planId}/submit`,
    { method: "POST" },
    "Gagal mengirim rencana."
  );
}

export function cancelPlannerPlan(token, planId, reason) {
  return requestPlannerApi(
    token,
    `/planner/plans/${planId}/cancel`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ alasan_batal: reason }),
    },
    "Gagal membatalkan rencana."
  );
}

export function markPlannerNotificationRead(token, notificationId) {
  return requestPlannerApi(
    token,
    `/planner/notifications/${notificationId}/read`,
    { method: "POST" },
    "Gagal memperbarui notifikasi."
  );
}

export function savePlannerResource(token, resource, itemId, payload) {
  const isUpdate = itemId !== null && itemId !== undefined;
  return requestPlannerApi(
    token,
    `/planner/${resource}${isUpdate ? `/${itemId}` : ""}`,
    {
      method: isUpdate ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    "Gagal menyimpan data."
  );
}

export function deletePlannerResource(token, resource, itemId) {
  return requestPlannerApi(
    token,
    `/planner/${resource}/${itemId}`,
    { method: "DELETE" },
    "Gagal menghapus data."
  );
}
