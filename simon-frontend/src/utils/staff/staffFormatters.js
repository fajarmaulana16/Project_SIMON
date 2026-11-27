export function formatStaffCount(value) {
  return Number(value || 0).toLocaleString("id-ID");
}

export function formatStaffDate(value) {
  if (!value) return "-";
  const text = String(value).slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "-";
    return date.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
  }
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
    .toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function formatStaffDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return formatStaffDate(value);
  return date.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function staffStatusLabel(status) {
  return {
    belum_dimulai: "Belum dimulai",
    berjalan: "Berjalan",
    tertunda: "Tertunda",
    menunggu_evaluasi: "Menunggu evaluasi",
    selesai: "Selesai",
    dibatalkan: "Dibatalkan",
  }[status] || status || "Belum ditentukan";
}

export function staffVerificationLabel(status) {
  return {
    menunggu: "Menunggu verifikasi",
    disetujui: "Terverifikasi",
    dikembalikan: "Perlu diperbaiki",
  }[status] || "Belum ada laporan";
}

export function staffIsOverdue(task) {
  if (!task?.deadline || ["selesai", "dibatalkan"].includes(task.status)) return false;
  const today = new Date();
  const deadline = new Date(`${String(task.deadline).slice(0, 10)}T00:00:00`);
  const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return deadline < startToday;
}

export function staffCanSubmit(task) {
  return task?.status_verifikasi_terbaru !== "menunggu" &&
    !["menunggu_evaluasi", "selesai", "dibatalkan"].includes(task?.status);
}
