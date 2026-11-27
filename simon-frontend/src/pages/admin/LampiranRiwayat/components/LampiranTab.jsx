import { useEffect, useState } from "react";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  File,
  FileImage,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  RotateCcw,
  Search,
} from "lucide-react";
import { fetchAdminAttachments, fetchAdminAttachmentFile } from "../services/lampiranApi";
import {
  attachmentCategory,
  downloadBlob,
  fileExtension,
  formatFileSize,
  formatIndonesianDateTime,
} from "../utils/lampiranFormatters";
import LampiranDetailModal from "./LampiranDetailModal";
import "./LampiranTab.css";

const EMPTY_RESULT = {
  rows: [],
  total: 0,
  pagination: { page: 1, pageSize: 10, totalPages: 1 },
  filters: { jobs: [], uploaders: [], fileTypes: [] },
};

const INITIAL_FILTERS = {
  search: "",
  fileType: "",
  taskId: "",
  userId: "",
  dateFrom: "",
  dateTo: "",
};

function AttachmentIcon({ attachment }) {
  const category = attachmentCategory(attachment);
  const Icon = {
    pdf: FileText,
    excel: FileSpreadsheet,
    word: FileText,
    image: FileImage,
    other: File,
  }[category];
  return <span className={`audit-file-icon is-${category}`}><Icon size={18} /></span>;
}

export default function LampiranTab({ token }) {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [result, setResult] = useState(EMPTY_RESULT);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [selected, setSelected] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const data = await fetchAdminAttachments(token, {
          ...filters,
          page,
          pageSize,
        }, controller.signal);
        if (!controller.signal.aborted) setResult(data);
      } catch (requestError) {
        if (!controller.signal.aborted) {
          setResult(EMPTY_RESULT);
          setError(requestError.message);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, filters.search ? 250 : 0);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [filters, page, pageSize, refreshKey, token]);

  function updateFilter(name, value) {
    setPage(1);
    setFilters((current) => ({ ...current, [name]: value }));
  }

  function resetFilters() {
    setFilters(INITIAL_FILTERS);
    setPage(1);
  }

  async function handleDownload(attachment) {
    setDownloadingId(attachment.id);
    setError("");
    try {
      const file = await fetchAdminAttachmentFile(token, attachment.id);
      downloadBlob(file, attachment.nama_file);
    } catch (downloadError) {
      setError(downloadError.message);
    } finally {
      setDownloadingId(null);
    }
  }

  const pagination = result.pagination || EMPTY_RESULT.pagination;
  const totalPages = Math.max(1, Number(pagination.totalPages) || 1);
  const firstItem = result.total ? ((pagination.page - 1) * pagination.pageSize) + 1 : 0;
  const lastItem = Math.min(pagination.page * pagination.pageSize, result.total);

  return (
    <section className="audit-panel" aria-label="Daftar lampiran pekerjaan">
      <header className="audit-panel-heading">
        <div>
          <h3>Dokumen Lampiran</h3>
          <p>Dokumen yang terhubung langsung dengan pekerjaan dan laporan progres.</p>
        </div>
        <span className="audit-result-count">{result.total.toLocaleString("id-ID")} data</span>
      </header>

      <div className="audit-filters">
        <label className="audit-field audit-search">
          <span>Cari lampiran</span>
          <span className="audit-input-with-icon">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={filters.search}
              onChange={(event) => updateFilter("search", event.target.value)}
              placeholder="Nama file, pekerjaan, atau kode"
            />
          </span>
        </label>
        <label className="audit-field">
          <span>Jenis File</span>
          <select value={filters.fileType} onChange={(event) => updateFilter("fileType", event.target.value)}>
            <option value="">Semua jenis</option>
            {result.filters.fileTypes.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
        <label className="audit-field">
          <span>Pekerjaan</span>
          <select value={filters.taskId} onChange={(event) => updateFilter("taskId", event.target.value)}>
            <option value="">Semua pekerjaan</option>
            {result.filters.jobs.map((job) => (
              <option key={job.id} value={job.id}>{job.kode} · {job.nama_pekerjaan}</option>
            ))}
          </select>
        </label>
        <label className="audit-field">
          <span>Diunggah Oleh</span>
          <select value={filters.userId} onChange={(event) => updateFilter("userId", event.target.value)}>
            <option value="">Semua pengguna</option>
            {result.filters.uploaders.map((user) => (
              <option key={user.id} value={user.id}>
                {user.nama}{user.role ? ` · ${user.role}` : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="audit-field">
          <span>Dari Tanggal</span>
          <input type="date" value={filters.dateFrom} onChange={(event) => updateFilter("dateFrom", event.target.value)} />
        </label>
        <label className="audit-field">
          <span>Sampai Tanggal</span>
          <input type="date" value={filters.dateTo} onChange={(event) => updateFilter("dateTo", event.target.value)} />
        </label>
        <div className="audit-filter-actions">
          <button type="button" className="audit-secondary-button" onClick={resetFilters}>
            <RotateCcw size={15} /> Reset Filter
          </button>
          <button
            type="button"
            className="audit-secondary-button"
            onClick={() => setRefreshKey((current) => current + 1)}
            disabled={loading}
          >
            <RefreshCw size={15} className={loading ? "is-spinning" : ""} /> Muat Ulang
          </button>
        </div>
      </div>

      {error && <p className="audit-list-error"><AlertCircle size={16} />{error}</p>}

      <div className="audit-table-wrap">
        <table className="audit-table audit-attachments-table">
          <thead>
            <tr>
              <th>No.</th>
              <th>Nama File</th>
              <th>Pekerjaan</th>
              <th>Diunggah Oleh</th>
              <th>Tanggal Upload</th>
              <th>Ukuran File</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {loading && !result.rows.length && (
              <tr><td colSpan="7" className="audit-table-message">Memuat daftar lampiran…</td></tr>
            )}
            {!loading && !error && !result.rows.length && (
              <tr><td colSpan="7" className="audit-table-message">Tidak ada lampiran yang sesuai dengan filter.</td></tr>
            )}
            {result.rows.map((attachment, index) => (
              <tr key={attachment.id}>
                <td>{firstItem + index}</td>
                <td>
                  <div className="audit-file-name">
                    <AttachmentIcon attachment={attachment} />
                    <span>
                      <strong title={attachment.nama_file}>{attachment.nama_file}</strong>
                      <small>{fileExtension(attachment.nama_file)}</small>
                    </span>
                  </div>
                </td>
                <td>
                  <div className="audit-job-cell">
                    <strong>{attachment.nama_pekerjaan || "-"}</strong>
                    <small>{attachment.pekerjaan_kode || "-"}</small>
                  </div>
                </td>
                <td>
                  <div className="audit-user-cell">
                    <strong>{attachment.pengunggah_nama || "Pengguna tidak tersedia"}</strong>
                    {attachment.pengunggah_role && <small>{attachment.pengunggah_role}</small>}
                  </div>
                </td>
                <td>{formatIndonesianDateTime(attachment.created_at)}</td>
                <td>{formatFileSize(attachment.ukuran_byte)}</td>
                <td>
                  <div className="audit-row-actions">
                    <button
                      type="button"
                      className="audit-row-button"
                      onClick={() => setSelected(attachment)}
                      aria-label={`Lihat ${attachment.nama_file}`}
                    >
                      <Eye size={15} /> Lihat
                    </button>
                    <button
                      type="button"
                      className="audit-row-button"
                      onClick={() => handleDownload(attachment)}
                      disabled={downloadingId === attachment.id}
                      aria-label={`Unduh ${attachment.nama_file}`}
                    >
                      <Download size={15} />
                      {downloadingId === attachment.id ? "…" : "Unduh"}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <footer className="audit-pagination">
        <div className="audit-pagination-meta">
          <span>
            Menampilkan <strong>{firstItem}–{lastItem}</strong> dari{" "}
            <strong>{result.total.toLocaleString("id-ID")}</strong> data ditemukan
          </span>
          <label>
            <span>Baris per halaman</span>
            <select
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value));
                setPage(1);
              }}
            >
              {[10, 25, 50].map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
        </div>
        <div className="audit-page-controls">
          <span>Halaman {pagination.page || page} dari {totalPages}</span>
          <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={loading || page <= 1} aria-label="Halaman sebelumnya">
            <ChevronLeft size={17} />
          </button>
          <button type="button" onClick={() => setPage((current) => Math.min(totalPages, current + 1))} disabled={loading || page >= totalPages} aria-label="Halaman berikutnya">
            <ChevronRight size={17} />
          </button>
        </div>
      </footer>

      {selected && (
        <LampiranDetailModal
          token={token}
          attachment={selected}
          onClose={() => setSelected(null)}
        />
      )}
    </section>
  );
}
