export function formatCount(value) {
  return Number(value || 0).toLocaleString("id-ID");
}

export function formatDate(value) {
  if (!value) return "-";
  let date;
  if (typeof value === "string") {
    const dateOnlyMatch = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (dateOnlyMatch) {
      const [, year, month, day] = dateOnlyMatch;
      date = new Date(Number(year), Number(month) - 1, Number(day));
    } else {
      date = new Date(value);
    }
  } else {
    date = new Date(value);
  }
  return Number.isNaN(date.getTime())
    ? "-"
    : date.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
}

export function statusLabel(status) {
  return {
    draft: "Draft",
    menunggu_review: "Menunggu Review",
    revisi: "Revisi",
    disetujui: "Disetujui",
    belum_dimulai: "Belum dimulai",
    berjalan: "Berjalan",
    tertunda: "Tertunda",
    menunggu_evaluasi: "Menunggu evaluasi",
    selesai: "Selesai",
    dibatalkan: "Dibatalkan",
  }[status] || status || "Belum ditentukan";
}

export function verificationLabel(status) {
  return {
    menunggu: "Menunggu verifikasi",
    disetujui: "Disetujui",
    dikembalikan: "Perlu diperbaiki",
  }[status] || "Status belum tersedia";
}

export function initials(name) {
  return String(name || "SIMON")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();
}
