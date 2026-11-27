export function attachmentCategory(attachment) {
  const fileName = String(attachment?.nama_file || "").toLowerCase();
  const mimeType = String(attachment?.mime_type || "").toLowerCase();
  const extension = fileName.includes(".") ? fileName.split(".").pop() : "";

  if (extension === "pdf" || mimeType === "application/pdf") return "pdf";
  if (["xls", "xlsx", "csv"].includes(extension) ||
      mimeType.includes("spreadsheet") || mimeType.includes("excel") ||
      mimeType === "text/csv") return "excel";
  if (["doc", "docx"].includes(extension) || mimeType.includes("word")) return "word";
  if (mimeType.startsWith("image/") ||
      ["jpg", "jpeg", "png", "gif", "webp", "bmp"].includes(extension)) return "image";
  return "other";
}

export function fileExtension(fileName) {
  const parts = String(fileName || "").split(".");
  return parts.length > 1 ? parts.pop().toUpperCase() : "FILE";
}

export function formatFileSize(value) {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes < 0) return "-";
  const kilobytes = bytes / 1024;
  if (kilobytes < 1024) return `${kilobytes.toFixed(kilobytes < 10 ? 1 : 0)} KB`;
  const megabytes = kilobytes / 1024;
  return `${megabytes.toFixed(megabytes < 10 ? 1 : 0)} MB`;
}

function parseDatabaseDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(
    String(value || "")
  );
  if (!match) return null;
  const [, year, month, day, hour = "0", minute = "0", second = "0"] = match;
  return new Date(Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second)
  ));
}

export function formatIndonesianDateTime(value) {
  const date = parseDatabaseDate(value);
  if (!date) return "-";
  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
}

export function formatIndonesianDate(value) {
  const date = parseDatabaseDate(value);
  if (!date) return "-";
  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function downloadBlob(blob, fileName) {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName || "lampiran";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}
