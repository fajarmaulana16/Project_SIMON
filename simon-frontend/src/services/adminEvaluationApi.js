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

async function requestAdminEvaluation(token, path, signal, fallbackMessage) {
  const response = await fetch(`${API_URL}${path}`, {
    headers: { Authorization: `Bearer ${token || ""}` },
    signal,
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || fallbackMessage);
  }
  return data;
}

export function fetchAdminEvaluationAssignments(token, filters, signal) {
  return requestAdminEvaluation(
    token,
    `/admin/evaluations/assignments?${queryString(filters)}`,
    signal,
    "Gagal memuat penugasan Evaluator."
  );
}

export function fetchAdminEvaluationAssignmentDetail(token, taskId, signal) {
  return requestAdminEvaluation(
    token,
    `/admin/evaluations/assignments/${encodeURIComponent(taskId)}`,
    signal,
    "Gagal memuat detail pekerjaan."
  );
}

export function fetchAdminEvaluationResults(token, filters, signal) {
  return requestAdminEvaluation(
    token,
    `/admin/evaluations/results?${queryString(filters)}`,
    signal,
    "Gagal memuat hasil evaluasi."
  );
}

export function fetchAdminEvaluationResultDetail(token, evaluationId, signal) {
  return requestAdminEvaluation(
    token,
    `/admin/evaluations/results/${encodeURIComponent(evaluationId)}`,
    signal,
    "Gagal memuat detail hasil evaluasi."
  );
}
