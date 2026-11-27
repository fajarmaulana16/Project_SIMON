import { useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  Eye,
  FileText,
  RefreshCw,
  RotateCcw,
  Search,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import {
  downloadAdminProgressAttachment,
  fetchAdminProgress,
  fetchAdminProgressDetail,
} from "../../../services/adminProgressApi";
import "./AdminProgressMonitor.css";

const EMPTY = {
  stats: { total: 0, menunggu: 0, disetujui: 0, dikembalikan: 0 },
  rows: [],
  total: 0,
  pagination: { page: 1, pageSize: 10, totalPages: 1 },
  divisions: [],
};

const STATUS_LABELS = {
  menunggu: "Menunggu Verifikasi",
  disetujui: "Disetujui",
  dikembalikan: "Perlu Perbaikan",
};

const TASK_STATUS_LABELS = {
  belum_dimulai: "Belum Dimulai",
  berjalan: "Sedang Berjalan",
  tertunda: "Tertunda",
  menunggu_evaluasi: "Menunggu Evaluasi",
  selesai: "Selesai",
  dibatalkan: "Dibatalkan",
};

function formatDate(value) {
  const text = String(value || "").slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return "-";
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
    .toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}

function formatDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? formatDate(value)
    : date.toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
}

function formatBytes(value) {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function percentage(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(100, Math.max(0, number)) : 0;
}

function InfoGrid({ items }) {
  const visible = items.filter((item) =>
    item.value !== null && item.value !== undefined && String(item.value).trim() !== ""
  );
  if (!visible.length) return null;
  return (
    <dl className="admin-progress-detail-grid">
      {visible.map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function ProgressDetailModal({ token, report, detail, loading, error, onClose }) {
  const [downloading, setDownloading] = useState(null);
  const [attachmentError, setAttachmentError] = useState("");

  useEffect(() => {
    function closeOnEscape(event) {
      if (event.key === "Escape" && !downloading) onClose();
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [downloading, onClose]);

  async function handleDownload(attachment) {
    setDownloading(attachment.id);
    setAttachmentError("");
    try {
      const blob = await downloadAdminProgressAttachment(token, attachment.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = attachment.nama_file || "lampiran";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (requestError) {
      setAttachmentError(requestError.message || "Gagal mengunduh lampiran.");
    } finally {
      setDownloading(null);
    }
  }

  const data = detail?.progress || report;
  const timeline = [];
  if (data?.pekerjaan_dibuat) {
    timeline.push({
      id: "work-created",
      time: data.pekerjaan_dibuat,
      title: "Pekerjaan dibuat",
      description: data.nama_pekerjaan,
    });
  }
  if (data) {
    timeline.push({
      id: "report-sent",
      time: data.waktu_pengiriman,
      title: "Staff mengirim laporan progres",
      actor: data.staff_nama,
      description: `${percentage(data.nilai_progres)}% · ${data.catatan || "Tidak ada deskripsi laporan."}`,
    });
  }
  if (data?.tgl_verifikasi) {
    const approved = data.status_verifikasi === "disetujui";
    timeline.push({
      id: "verification",
      time: data.tgl_verifikasi,
      title: approved ? "Laporan disetujui Supervisor" : "Supervisor meminta perbaikan",
      actor: data.diverifikasi_oleh,
      description: data.catatan_verifikasi,
    });
  }
  (detail?.statusHistory || []).forEach((entry) => {
    timeline.push({
      id: `status-${entry.id}`,
      time: entry.created_at,
      title: `${TASK_STATUS_LABELS[entry.status_lama] || entry.status_lama || "Status awal"} → ${TASK_STATUS_LABELS[entry.status_baru] || entry.status_baru}`,
      actor: entry.diubah_oleh,
      description: entry.alasan,
    });
  });
  timeline.sort((left, right) => new Date(left.time || 0).getTime() - new Date(right.time || 0).getTime());

  return (
    <div
      className="admin-progress-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !downloading) onClose();
      }}
    >
      <section className="admin-progress-detail-modal" role="dialog" aria-modal="true" aria-labelledby="admin-progress-detail-title">
        <header className="admin-progress-detail-header">
          <div>
            <span>Detail Laporan Progres · {data?.kode_pekerjaan || "-"}</span>
            <h2 id="admin-progress-detail-title">{data?.nama_pekerjaan || "Laporan progres"}</h2>
            <p>
              Dilaporkan oleh {data?.staff_nama || "-"}
              {data?.waktu_pengiriman ? ` · ${formatDateTime(data.waktu_pengiriman)}` : ""}
            </p>
          </div>
          <span className={`admin-progress-status is-${data?.status_verifikasi}`}>
            {STATUS_LABELS[data?.status_verifikasi] || "Belum diverifikasi"}
          </span>
          <button type="button" onClick={onClose} aria-label="Tutup detail" disabled={Boolean(downloading)}>
            <X size={18} />
          </button>
        </header>

        <div className="admin-progress-detail-body">
          {loading ? (
            <div className="admin-progress-detail-state"><span className="admin-progress-spinner" />Memuat laporan progres...</div>
          ) : error ? (
            <div className="admin-progress-inline-error" role="alert"><AlertCircle size={17} />{error}</div>
          ) : detail ? (
            <>
              {attachmentError && (
                <div className="admin-progress-inline-error" role="alert"><AlertCircle size={17} />{attachmentError}</div>
              )}
              <section className="admin-progress-detail-section">
                <h3>Informasi Pekerjaan</h3>
                <InfoGrid items={[
                  { label: "Nama pekerjaan", value: data.nama_pekerjaan },
                  { label: "Kode pekerjaan", value: data.kode_pekerjaan },
                  { label: "Rencana asal", value: data.nama_rencana },
                  { label: "Staff penanggung jawab", value: data.staff_nama },
                  { label: "Supervisor", value: data.supervisor_nama },
                  { label: "Tanggal mulai", value: formatDate(data.tgl_mulai) },
                  { label: "Deadline", value: formatDate(data.deadline) },
                  { label: "Status pekerjaan", value: TASK_STATUS_LABELS[data.status_pekerjaan] || data.status_pekerjaan },
                  { label: "Divisi", value: data.divisi_nama },
                ]} />
              </section>

              <section className="admin-progress-detail-section">
                <h3>Informasi Laporan Progres</h3>
                <div className="admin-progress-detail-progress">
                  <div>
                    <span>Progres dilaporkan</span>
                    <strong>{percentage(data.nilai_progres)}%</strong>
                  </div>
                  <div>
                    <span>Progres terverifikasi</span>
                    <strong>{percentage(data.progres_terverifikasi)}%</strong>
                  </div>
                </div>
                <div className="admin-progress-main-bar" aria-label={`Progres ${percentage(data.nilai_progres)} persen`}>
                  <span style={{ width: `${percentage(data.nilai_progres)}%` }} />
                </div>
                <InfoGrid items={[
                  { label: "Tanggal laporan", value: formatDate(data.tanggal_laporan) },
                ]} />
                <div className="admin-progress-description">
                  <span>Deskripsi pekerjaan yang dilakukan</span>
                  <p>{data.catatan || "Tidak ada deskripsi laporan."}</p>
                </div>
              </section>

              <section className="admin-progress-detail-section">
                <h3>Lampiran</h3>
                {detail.attachments.length ? (
                  <ul className="admin-progress-attachments">
                    {detail.attachments.map((attachment) => (
                      <li key={attachment.id}>
                        <FileText size={18} />
                        <div>
                          <strong>{attachment.nama_file}</strong>
                          <small>
                            {[attachment.mime_type, formatBytes(attachment.ukuran_byte), formatDateTime(attachment.created_at)]
                              .filter(Boolean).join(" · ")}
                          </small>
                        </div>
                        <button type="button" onClick={() => handleDownload(attachment)} disabled={downloading === attachment.id}>
                          <Download size={14} />
                          {downloading === attachment.id ? "Mengunduh..." : "Unduh"}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="admin-progress-empty-note">Tidak ada lampiran pada laporan ini.</p>
                )}
              </section>

              <section className="admin-progress-detail-section">
                <h3>Informasi Verifikasi</h3>
                <InfoGrid items={[
                  { label: "Status verifikasi", value: STATUS_LABELS[data.status_verifikasi] || "Belum diverifikasi" },
                  { label: "Nama Supervisor", value: data.diverifikasi_oleh },
                  { label: "Tanggal verifikasi", value: data.tgl_verifikasi ? formatDateTime(data.tgl_verifikasi) : null },
                  { label: "Catatan atau alasan perbaikan", value: data.catatan_verifikasi },
                ]} />
              </section>

              <section className="admin-progress-detail-section">
                <h3>Riwayat Aktivitas</h3>
                {timeline.length ? (
                  <ol className="admin-progress-timeline">
                    {timeline.map((entry) => (
                      <li key={entry.id}>
                        <span />
                        <article>
                          <strong>{entry.title}</strong>
                          <small>{formatDateTime(entry.time)}{entry.actor ? ` · ${entry.actor}` : ""}</small>
                          {entry.description && <p>{entry.description}</p>}
                        </article>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="admin-progress-empty-note">Riwayat aktivitas belum tersedia.</p>
                )}

                {detail.history.length > 1 && (
                  <>
                    <h4>Riwayat Perubahan Progres</h4>
                    <ol className="admin-progress-history">
                      {detail.history.map((entry) => (
                        <li key={entry.id}>
                          <strong>{percentage(entry.nilai_progres)}%</strong>
                          <div>
                            <span>{formatDate(entry.tanggal_laporan)} · {entry.staff_nama || "Staff"}</span>
                            <small>{STATUS_LABELS[entry.status_verifikasi] || entry.status_verifikasi}</small>
                            {entry.catatan && <p>{entry.catatan}</p>}
                          </div>
                        </li>
                      ))}
                    </ol>
                  </>
                )}
              </section>
            </>
          ) : null}
        </div>
      </section>
    </div>
  );
}

export default function AdminProgressMonitor({ token }) {
  const [filters, setFilters] = useState({
    search: "",
    status: "",
    divisiId: "",
    dateFrom: "",
    dateTo: "",
    progressFrom: "",
    progressTo: "",
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const data = await fetchAdminProgress(token, { ...filters, page, pageSize }, controller.signal);
        setResult(data);
        if (data.pagination?.page && data.pagination.page !== page) setPage(data.pagination.page);
      } catch (requestError) {
        if (requestError.name !== "AbortError") {
          setResult(null);
          setError(requestError instanceof TypeError
            ? "Backend tidak dapat dihubungi. Pastikan server berjalan."
            : requestError.message || "Gagal memuat laporan progres.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 200);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [filters, page, pageSize, refreshKey, token]);

  useEffect(() => {
    if (!selected) return undefined;
    let active = true;
    fetchAdminProgressDetail(token, selected.id)
      .then((data) => { if (active) setDetail(data); })
      .catch((requestError) => {
        if (active) setDetailError(requestError.message || "Gagal memuat detail laporan progres.");
      })
      .finally(() => { if (active) setDetailLoading(false); });
    return () => { active = false; };
  }, [selected, token]);

  function updateFilter(name, value) {
    setFilters((current) => ({ ...current, [name]: value }));
    setPage(1);
  }

  function resetFilters() {
    setFilters({ search: "", status: "", divisiId: "", dateFrom: "", dateTo: "", progressFrom: "", progressTo: "" });
    setPage(1);
  }

  function openDetail(report) {
    setDetail(null);
    setDetailError("");
    setDetailLoading(true);
    setSelected(report);
  }

  const data = result || EMPTY;
  const stats = data.stats || EMPTY.stats;
  const pagination = data.pagination || EMPTY.pagination;
  const totalPages = Math.max(1, Number(pagination.totalPages) || 1);
  const hasFilters = Object.values(filters).some(Boolean);

  const cards = [
    { key: "total", label: "Total Laporan Progres", Icon: FileText, tone: "blue" },
    { key: "menunggu", label: "Menunggu Verifikasi", Icon: Clock3, tone: "amber" },
    { key: "disetujui", label: "Disetujui", Icon: CheckCircle2, tone: "green" },
    { key: "dikembalikan", label: "Perlu Perbaikan", Icon: AlertTriangle, tone: "red" },
  ];

  return (
    <div className="admin-module-page admin-progress-page">
      <div className="admin-progress-heading">
        <div>
          <span>Monitoring</span>
          <h2>Progres &amp; Verifikasi</h2>
          <p>Pantau laporan progres Staff dan keputusan verifikasi Supervisor.</p>
        </div>
        <button type="button" onClick={() => setRefreshKey((value) => value + 1)} disabled={loading}>
          <RefreshCw size={16} className={loading ? "is-spinning" : ""} />
          Muat Ulang
        </button>
      </div>

      <div className="admin-progress-stats">
        {cards.map(({ key, label, Icon, tone }) => (
          <article key={key}>
            <span className={`admin-progress-stat-icon is-${tone}`}><Icon size={20} /></span>
            <div><span>{label}</span><strong>{loading && !result || error ? "—" : Number(stats[key] || 0).toLocaleString("id-ID")}</strong></div>
          </article>
        ))}
      </div>

      <section className="admin-progress-panel">
        <header>
          <div><h3>Daftar Laporan Progres</h3><p>Data berasal dari seluruh laporan progres yang diterima Staff.</p></div>
          {result && <span>{Number(result.total || 0).toLocaleString("id-ID")} laporan</span>}
        </header>

        <div className="admin-progress-filters">
          <label className="admin-progress-search">
            <Search size={16} />
            <input
              type="search"
              value={filters.search}
              onChange={(event) => updateFilter("search", event.target.value)}
              placeholder="Cari pekerjaan, kode, Staff, atau Supervisor..."
              aria-label="Cari laporan progres"
            />
          </label>
          <label>
            <span>Status Verifikasi</span>
            <select value={filters.status} onChange={(event) => updateFilter("status", event.target.value)}>
              <option value="">Semua Status</option>
              {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>
            <span>Divisi</span>
            <select value={filters.divisiId} onChange={(event) => updateFilter("divisiId", event.target.value)}>
              <option value="">Semua Divisi</option>
              {(data.divisions || []).map((division) => <option key={division.id} value={division.id}>{division.nama}</option>)}
            </select>
          </label>
          <label>
            <span>Tanggal Dari</span>
            <input type="date" value={filters.dateFrom} max={filters.dateTo || undefined} onChange={(event) => updateFilter("dateFrom", event.target.value)} />
          </label>
          <label>
            <span>Tanggal Sampai</span>
            <input type="date" value={filters.dateTo} min={filters.dateFrom || undefined} onChange={(event) => updateFilter("dateTo", event.target.value)} />
          </label>
          <label>
            <span>Progres Minimum</span>
            <input type="number" min="0" max={filters.progressTo || 100} value={filters.progressFrom} onChange={(event) => updateFilter("progressFrom", event.target.value)} placeholder="0" />
          </label>
          <label>
            <span>Progres Maksimum</span>
            <input type="number" min={filters.progressFrom || 0} max="100" value={filters.progressTo} onChange={(event) => updateFilter("progressTo", event.target.value)} placeholder="100" />
          </label>
          <button type="button" className="admin-progress-reset" onClick={resetFilters} disabled={!hasFilters}>
            <RotateCcw size={15} />Reset Filter
          </button>
        </div>

        {error && (
          <div className="admin-progress-error" role="alert">
            <AlertCircle size={17} /><span>{error}</span>
            <button type="button" onClick={() => setRefreshKey((value) => value + 1)}>Coba lagi</button>
          </div>
        )}

        <div className="admin-progress-table-wrap">
          <table className="admin-progress-table">
            <thead>
              <tr>
                <th>No.</th><th>Pekerjaan</th><th>Staff</th><th>Tanggal Laporan</th>
                <th>Progres</th><th>Status Verifikasi</th><th>Diverifikasi Oleh</th><th>Tanggal Verifikasi</th><th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="9" className="admin-progress-table-state"><span className="admin-progress-spinner" />Memuat laporan progres...</td></tr>
              ) : error ? (
                <tr><td colSpan="9" className="admin-progress-table-state">Laporan progres belum dapat dimuat.</td></tr>
              ) : !data.rows.length ? (
                <tr>
                  <td colSpan="9" className="admin-progress-table-state">
                    <span className="admin-progress-empty-icon"><FileText size={19} /></span>
                    <strong>{hasFilters ? "Laporan tidak ditemukan" : "Belum ada laporan progres"}</strong>
                    <span>{hasFilters ? "Ubah kata kunci atau reset filter." : "Laporan Staff yang dikirim akan tampil di sini."}</span>
                  </td>
                </tr>
              ) : data.rows.map((report, index) => (
                <tr key={report.id}>
                  <td>{(pagination.page - 1) * pagination.pageSize + index + 1}</td>
                  <td className="admin-progress-task">
                    <strong>{report.nama_pekerjaan}</strong>
                    <small>{report.kode_pekerjaan || "-"}</small>
                  </td>
                  <td><span className="admin-progress-person"><UserRound size={14} />{report.staff_nama || "-"}</span></td>
                  <td>{formatDate(report.tanggal_laporan)}</td>
                  <td>
                    <div className="admin-progress-bar"><span style={{ width: `${percentage(report.nilai_progres)}%` }} /></div>
                    <strong className="admin-progress-percent">{percentage(report.nilai_progres)}%</strong>
                  </td>
                  <td><span className={`admin-progress-status is-${report.status_verifikasi}`}>{STATUS_LABELS[report.status_verifikasi] || report.status_verifikasi}</span></td>
                  <td><span className="admin-progress-person"><UsersRound size={14} />{report.diverifikasi_oleh || "-"}</span></td>
                  <td>{report.tgl_verifikasi ? formatDateTime(report.tgl_verifikasi) : "-"}</td>
                  <td>
                    <button type="button" className="admin-progress-detail-button" onClick={() => openDetail(report)}>
                      <Eye size={14} />Detail
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <footer className="admin-progress-pagination">
          <label>
            <span>Baris per halaman</span>
            <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}>
              {[10, 25, 50].map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
          <span>Halaman {pagination.page || page} dari {totalPages}{result ? ` · ${Number(result.total || 0).toLocaleString("id-ID")} data` : ""}</span>
          <div>
            <button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={loading || page <= 1}><ChevronLeft size={16} />Sebelumnya</button>
            <button type="button" onClick={() => setPage((value) => Math.min(totalPages, value + 1))} disabled={loading || page >= totalPages}>Berikutnya<ChevronRight size={16} /></button>
          </div>
        </footer>
      </section>

      {selected && (
        <ProgressDetailModal
          token={token}
          report={selected}
          detail={detail}
          loading={detailLoading}
          error={detailError}
          onClose={() => { setSelected(null); setDetail(null); setDetailError(""); }}
        />
      )}
    </div>
  );
}
