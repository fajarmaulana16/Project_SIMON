import { formatEvaluatorCount } from "./evaluator/evaluatorFormatters";

export function formatAdminEvaluationDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ""));
  if (!match) return "-";
  return new Date(Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3])
  )).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatAdminEvaluationDateTime(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(
    String(value || "")
  );
  if (!match) return formatAdminEvaluationDate(value);
  return new Date(Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
    Number(match[6] || 0)
  )).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
}

export function formatAdminEvaluationScore(value) {
  return formatEvaluatorCount(value, true);
}

export function assignmentStatusLabel(status) {
  return {
    belum_ditugaskan: "Belum Ditugaskan",
    ditugaskan: "Ditugaskan",
  }[status] || "Status Tidak Diketahui";
}
