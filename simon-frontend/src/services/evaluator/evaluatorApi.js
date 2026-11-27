const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001/api";

async function evaluatorRequest(path, token, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token || ""}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Permintaan Evaluator gagal.");
  }
  return data;
}

export async function fetchEvaluatorDashboard(token) {
  const data = await evaluatorRequest("/evaluator/dashboard", token);
  return {
    summary: data.summary || {},
    queue: data.queue || [],
    evaluations: data.evaluations || [],
    notifications: data.notifications || [],
  };
}

export async function fetchEvaluatorQueue(token, { page, pageSize, search, status }) {
  const params = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
    search,
    status,
  });
  return evaluatorRequest(`/evaluator/queue?${params}`, token);
}

export async function fetchEvaluatorHistory(token, filters, signal) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== "" && value !== null && value !== undefined) {
      params.set(key, String(value));
    }
  });
  return evaluatorRequest(`/evaluator/history?${params}`, token, { signal });
}

export async function fetchEvaluatorHistoryDetail(token, evaluationId, signal) {
  return evaluatorRequest(
    `/evaluator/history/${encodeURIComponent(evaluationId)}`,
    token,
    { signal }
  );
}

export async function fetchEvaluatorTaskDetail(token, taskId) {
  return evaluatorRequest(`/evaluator/tasks/${encodeURIComponent(taskId)}/detail`, token);
}

export async function submitEvaluatorEvaluation(token, taskId, payload) {
  return evaluatorRequest(`/evaluator/tasks/${encodeURIComponent(taskId)}/evaluations`, token, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
