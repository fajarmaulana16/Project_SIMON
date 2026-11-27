import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Clock3,
  FileText,
  Paperclip,
  Search,
  RotateCcw,
  UserRound,
} from "lucide-react";
import { formatCount, formatDate } from "../../../utils/supervisorFormatters";
import "./ProgresStaff.css";

const PAGE_SIZE = 10;

const tabs = [
  ["waiting", "Menunggu Verifikasi"],
  ["returned", "Perlu Perbaikan"],
  ["approved", "Disetujui"],
  ["history", "Riwayat"],
];

const progressRanges = [
  ["", "Semua progres"],
  ["0-25", "0–25%"],
  ["26-50", "26–50%"],
  ["51-75", "51–75%"],
  ["76-99", "76–99%"],
  ["100", "100%"],
];

function verificationLabel(status) {
  return {
    menunggu: "Menunggu verifikasi",
    dikembalikan: "Perlu perbaikan",
    disetujui: "Disetujui",
  }[status] || "Status tidak tersedia";
}

function emptyMessage(tab, hasFilters) {
  if (hasFilters) return "Tidak ada laporan yang cocok dengan pencarian atau filter.";
  return {
    waiting: "Belum ada laporan progres yang menunggu verifikasi.",
    returned: "Belum ada laporan yang perlu diperbaiki.",
    approved: "Belum ada laporan progres yang disetujui.",
    history: "Belum ada riwayat laporan yang diperiksa.",
  }[tab];
}

export default function ProgresStaff({
  data,
  loading,
  error,
  onLoad,
  onView,
}) {
  const [tab, setTab] = useState("waiting");
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({
    verification: "",
    staffId: "",
    dateFrom: "",
    dateTo: "",
    progress: "",
  });
  const [page, setPage] = useState(1);
  const updates = data.updates || [];
  const stats = data.stats || {};
  const staffOptions = data.staffOptions || [];
  const pagination = data.pagination || { page: 1, total: 0, totalPages: 1 };
  const hasFilters = Boolean(search.trim() || Object.values(filters).some(Boolean));

  const request = useMemo(() => ({
      tab,
      search: search.trim(),
      ...filters,
      page,
      pageSize: PAGE_SIZE,
    }), [tab, search, filters, page]);

  useEffect(() => {
    onLoad(request);
  }, [onLoad, request]);

  function updateFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  }

  function updateSearch(value) {
    setSearch(value);
    setPage(1);
  }

  function changeTab(nextTab) {
    setTab(nextTab);
    setPage(1);
  }

  function resetFilters() {
    setSearch("");
    setFilters({
      verification: "",
      staffId: "",
      dateFrom: "",
      dateTo: "",
      progress: "",
    });
    setPage(1);
  }

  const tabCounts = {
    waiting: stats.menunggu_verifikasi,
    returned: stats.perlu_perbaikan,
    approved: stats.disetujui,
    history: Number(stats.perlu_perbaikan || 0) + Number(stats.disetujui || 0),
  };

  return (
    <div className="supervisor-module-view supervisor-module-progress">
      <div className="progress-page-heading">
        <span className="progress-page-icon"><Activity size={23} /></span>
        <div>
          <h1>Progres Staff</h1>
          <p>Periksa laporan progres pekerjaan dari tim Anda</p>
        </div>
      </div>

      <section className="progress-stats" aria-label="Statistik laporan progres">
        {[
          { key: "menunggu_verifikasi", label: "Menunggu Verifikasi", Icon: Clock3, tone: "amber" },
          { key: "disetujui", label: "Disetujui", Icon: CheckCircle2, tone: "green" },
          { key: "perlu_perbaikan", label: "Perlu Perbaikan", Icon: RotateCcw, tone: "rose" },
          { key: "pekerjaan_menunggu_verifikasi_akhir", label: "Pekerjaan Menunggu Verifikasi Akhir", Icon: AlertCircle, tone: "blue" },
        ].map(({ key, label, Icon, tone }) => (
          <article className={`progress-stat progress-stat-${tone}`} key={key}>
            <span className="progress-stat-icon"><Icon size={18} /></span>
            <div>
              <span>{label}</span>
              <strong>{data.stats ? formatCount(stats[key] || 0) : "—"}</strong>
            </div>
            <ChevronRight className="progress-stat-arrow" size={19} />
          </article>
        ))}
      </section>

      <div className="progress-tabs" role="tablist" aria-label="Kategori laporan progres">
        {tabs.map(([value, label]) => (
          <button
            type="button"
            role="tab"
            aria-selected={tab === value}
            className={tab === value ? "active" : ""}
            onClick={() => changeTab(value)}
            key={value}
          >
            {label}{value !== "history" && <span>{data.stats ? formatCount(tabCounts[value] || 0) : "—"}</span>}
          </button>
        ))}
      </div>

      <section className="planner-panel sd-panel progress-panel">
        <div className="planner-panel-heading sd-panel-heading progress-panel-heading">
          <div>
            <h2>Review Progres Staff</h2>
            <p>Periksa laporan, bukti pekerjaan, dan progres sebelum memberikan keputusan.</p>
          </div>
          <span className="progress-total">{data.pagination ? `${formatCount(pagination.total || 0)} laporan` : "— laporan"}</span>
        </div>

        <div className="progress-controls">
          <label className="progress-search">
            <Search size={16} />
            <input
              value={search}
              onChange={(event) => updateSearch(event.target.value)}
              placeholder="Cari pekerjaan, kode, atau nama Staff"
              aria-label="Cari laporan progres"
            />
          </label>
          <div className="progress-filters">
            <label>
              <span>Staff Semua</span>
              <select value={filters.staffId} onChange={(event) => updateFilter("staffId", event.target.value)}>
                <option value="">Semua Staff</option>
                {staffOptions.map((staff) => <option value={staff.id} key={staff.id}>{staff.nama}</option>)}
              </select>
            </label>
            <label>
              <span>Prioritas Semua</span>
              <select value={filters.progress} onChange={(event) => updateFilter("progress", event.target.value)}>
                {progressRanges.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
              </select>
            </label>
            <label>
              <span>Rentang Tanggal</span>
              <input type="date" value={filters.dateFrom} onChange={(event) => updateFilter("dateFrom", event.target.value)} />
            </label>
            <button type="button" className="progress-reset" onClick={resetFilters} disabled={!hasFilters}>
              Reset Filter
            </button>
          </div>
        </div>

        <div className="progress-list">
          {error ? (
              <div className="progress-error-state" role="alert">
                <p>{error}</p>
                <button type="button" onClick={() => onLoad(request)}>Coba lagi</button>
              </div>
            ) : loading || !data.pagination ? <div className="sd-empty">Memuat laporan progres...</div>
              : updates.length === 0 ? (
              <div className="sd-empty">{emptyMessage(tab, hasFilters)}</div>
            ) : updates.map((update) => {
              const progress = Math.min(100, Math.max(0, Number(update.nilai_progres) || 0));
              const isFinalRequest = progress === 100 && update.status_verifikasi === "menunggu";
              return (
                <article className={`progress-report${isFinalRequest ? " progress-report-final" : ""}`} key={update.id}>
                  <div className="progress-report-main">
                    <div className="progress-report-heading">
                      <span className="progress-report-icon"><FileText size={21} /></span>
                      <div className="progress-report-copy">
                        <div className="progress-report-title-row">
                          <div>
                            <h3>{update.nama_pekerjaan}</h3>
                            <div className="progress-report-identifiers">
                              <span>{update.kode_pekerjaan}</span>
                              {update.nama_rencana && <span>Rencana: {update.nama_rencana}</span>}
                            </div>
                          </div>
                        </div>
                        {isFinalRequest && (
                          <p className="progress-final-notice">
                            Pengajuan penyelesaian 100% — perlu verifikasi Supervisor sebelum masuk antrean Evaluator.
                          </p>
                        )}
                        <div className="progress-report-meta">
                          <span><UserRound size={14} />{update.staff_nama || "Staff"}</span>
                          <span><Clock3 size={14} />{formatDate(update.created_at)}</span>
                          {Number(update.jumlah_lampiran) > 0 && (
                            <span><Paperclip size={14} />{formatCount(update.jumlah_lampiran)} lampiran</span>
                          )}
                        </div>
                        <p className="progress-report-note">{update.catatan || "Tidak ada deskripsi pekerjaan."}</p>
                        {update.catatan_verifikasi && (
                          <p className="progress-review-note">Catatan Supervisor: {update.catatan_verifikasi}</p>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="progress-report-side">
                    <span className={`progress-status progress-status-${update.status_verifikasi}`}>
                      {verificationLabel(update.status_verifikasi)}
                    </span>
                    <div className="progress-report-value">
                      <strong>{formatCount(progress)}%</strong>
                      <span>Progres diajukan</span>
                    </div>
                    <div className="progress-bar" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={`Progres ${update.nama_pekerjaan}`}>
                      <span style={{ width: `${progress}%` }} />
                    </div>
                    <button type="button" onClick={() => onView(update)}>
                      <FileText size={14} /> Periksa Laporan
                    </button>
                  </div>
                </article>
              );
            })}
        </div>

        {!loading && !error && pagination.total > pagination.pageSize && (
          <div className="progress-pagination">
            <span>
              Menampilkan {formatCount((pagination.page - 1) * pagination.pageSize + 1)}–{formatCount(Math.min(pagination.page * pagination.pageSize, pagination.total))}
              {" "}dari {formatCount(pagination.total)}
            </span>
            <div>
              <button type="button" onClick={() => setPage(pagination.page - 1)} disabled={pagination.page <= 1}>Sebelumnya</button>
              <span>Halaman {pagination.page} dari {pagination.totalPages}</span>
              <button type="button" onClick={() => setPage(pagination.page + 1)} disabled={pagination.page >= pagination.totalPages}>Berikutnya</button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
