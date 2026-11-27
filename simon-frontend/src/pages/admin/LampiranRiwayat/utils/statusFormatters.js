const STATUS_LABELS = {
  belum_dimulai: "Belum Dimulai",
  berjalan: "Dalam Pengerjaan",
  tertunda: "Ditunda",
  menunggu_evaluasi: "Menunggu Evaluasi",
  selesai: "Selesai",
  dibatalkan: "Dibatalkan",
};

export function statusLabel(status) {
  if (!status) return "Belum Tersedia";
  if (STATUS_LABELS[status]) return STATUS_LABELS[status];
  return String(status)
    .split("_")
    .filter(Boolean)
    .map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
    .join(" ");
}

export function statusTone(status) {
  return {
    belum_dimulai: "not-started",
    berjalan: "active",
    tertunda: "paused",
    menunggu_evaluasi: "review",
    selesai: "complete",
    dibatalkan: "cancelled",
  }[status] || "unknown";
}
