export function formatCount(value) {
  return Number(value || 0).toLocaleString("id-ID");
}

export function formatDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "-"
    : date.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
}

export function parseDateOnly(value) {
  if (!value) return null;
  const [year, month, day] = String(value).slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return null;
  const date = new Date(year, month - 1, day);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function calendarDayDuration(startValue, endValue) {
  const start = parseDateOnly(startValue);
  const end = parseDateOnly(endValue);
  if (!start || !end || end < start) return "";
  const startUtc = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const endUtc = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
  return String(Math.max(1, Math.floor((endUtc - startUtc) / 86400000)));
}

export function formatTableDate(value) {
  const date = parseDateOnly(value);
  if (!date) return "-";
  return [
    String(date.getDate()).padStart(2, "0"),
    String(date.getMonth() + 1).padStart(2, "0"),
    date.getFullYear(),
  ].join("/");
}

export function statusLabel(status) {
  return {
    draft: "Draft",
    menunggu_review: "Menunggu Review",
    revisi: "Revisi",
    disetujui: "Disetujui",
    berjalan: "Berjalan",
    belum_dimulai: "Belum dimulai",
    tertunda: "Tertunda",
    menunggu_evaluasi: "Menunggu evaluasi",
    menunggu: "Menunggu verifikasi",
    dikembalikan: "Dikembalikan",
    selesai: "Selesai",
    dibatalkan: "Dibatalkan",
    arsip: "Arsip",
  }[status] || status || "Belum ditentukan";
}

export function enumLabel(value) {
  return {
    plan: "Rencana utama",
    extra: "Tambahan",
    special: "Khusus",
    jangka_pendek: "Jangka pendek",
    bulanan: "Bulanan",
    tahunan: "Tahunan",
    email: "Surel",
    surat: "Surat",
    whatsapp: "WhatsApp",
    lisan: "Lisan",
    rapat: "Rapat",
    hardcopy: "Dokumen cetak",
    lainnya: "Lainnya",
    aktif: "Aktif",
    arsip: "Arsip",
  }[value] || String(value || "").replaceAll("_", " ");
}

export function initials(name) {
  return String(name || "Planner")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();
}
