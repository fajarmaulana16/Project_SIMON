import { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Eye,
  RefreshCw,
  RotateCcw,
  Search,
} from "lucide-react";
import { fetchAdminStatusHistory } from "../services/riwayatStatusApi";
import { formatIndonesianDateTime } from "../utils/lampiranFormatters";
import { statusLabel, statusTone } from "../utils/statusFormatters";
import RiwayatStatusDetailModal from "./RiwayatStatusDetailModal";
import "./RiwayatStatusTab.css";

const EMPTY_RESULT = {
  rows: [],
  total: 0,
  pagination: { page: 1, pageSize: 10, totalPages: 1 },
  filters: { actors: [], statuses: [] },
};

const INITIAL_FILTERS = {
  search: "",
  status: "",
  userId: "",
  dateFrom: "",
  dateTo: "",
};

function StatusChange({ oldStatus, newStatus }) {
  return (
    <span className="audit-status-change">
      {oldStatus
        ? <span className={`audit-status-badge is-${statusTone(oldStatus)}`}>{statusLabel(oldStatus)}</span>
        : <span className="audit-status-initial">Status awal</span>}
      <ArrowRight size={15} aria-hidden="true" />
      <span className={`audit-status-badge is-${statusTone(newStatus)}`}>{statusLabel(newStatus)}</span>
    </span>
  );
}

export default function RiwayatStatusTab({ token }) {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [result, setResult] = useState(EMPTY_RESULT);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const data = await fetchAdminStatusHistory(token, {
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

  const pagination = result.pagination || EMPTY_RESULT.pagination;
  const totalPages = Math.max(1, Number(pagination.totalPages) || 1);
  const firstItem = result.total ? ((pagination.page - 1) * pagination.pageSize) + 1 : 0;
  const lastItem = Math.min(pagination.page * pagination.pageSize, result.total);

  return (
    <section className="audit-panel" aria-label="Riwayat perubahan status pekerjaan">
      <header className="audit-panel-heading">
        <div>
          <h3>Riwayat Status Pekerjaan</h3>
          <p>Catatan perubahan yang tersimpan pada log pekerjaan, ditampilkan tanpa dapat diubah.</p>
        </div>
        <span className="audit-result-count">{result.total.toLocaleString("id-ID")} data</span>
      </header>

      <div className="audit-filters audit-history-filters">
        <label className="audit-field audit-search">
          <span>Cari pekerjaan</span>
          <span className="audit-input-with-icon">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={filters.search}
              onChange={(event) => updateFilter("search", event.target.value)}
              placeholder="Nama atau kode pekerjaan"
            />
          </span>
        </label>
        <label className="audit-field">
          <span>Status Baru</span>
          <select value={filters.status} onChange={(event) => updateFilter("status", event.target.value)}>
            <option value="">Semua status</option>
            {result.filters.statuses.map((status) => (
              <option key={status} value={status}>{statusLabel(status)}</option>
            ))}
          </select>
        </label>
        <label className="audit-field">
          <span>Dilakukan Oleh</span>
          <select value={filters.userId} onChange={(event) => updateFilter("userId", event.target.value)}>
            <option value="">Semua pelaku</option>
            {result.filters.actors.map((actor) => (
              <option key={actor.id} value={actor.id}>
                {actor.nama}{actor.role ? ` · ${actor.role}` : ""}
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
        <table className="audit-table audit-history-table">
          <thead>
            <tr>
              <th>No.</th>
              <th>Pekerjaan</th>
              <th>Perubahan Status</th>
              <th>Alasan Perubahan</th>
              <th>Dilakukan Oleh</th>
              <th>Tanggal Perubahan</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {loading && !result.rows.length && (
              <tr><td colSpan="7" className="audit-table-message">Memuat riwayat status…</td></tr>
            )}
            {!loading && !error && !result.rows.length && (
              <tr><td colSpan="7" className="audit-table-message">Tidak ada riwayat yang sesuai dengan filter.</td></tr>
            )}
            {result.rows.map((item, index) => (
              <tr key={item.id}>
                <td>{firstItem + index}</td>
                <td>
                  <div className="audit-job-cell">
                    <strong>{item.nama_pekerjaan || "-"}</strong>
                    <small>{item.pekerjaan_kode || "-"}</small>
                  </div>
                </td>
                <td><StatusChange oldStatus={item.status_lama} newStatus={item.status_baru} /></td>
                <td className="audit-reason-cell">{item.alasan || "—"}</td>
                <td>
                  <div className="audit-user-cell">
                    <strong>{item.pelaku_nama || "Pengguna tidak tersedia"}</strong>
                    {item.pelaku_role && <small>{item.pelaku_role}</small>}
                  </div>
                </td>
                <td>{formatIndonesianDateTime(item.created_at)}</td>
                <td>
                  <button
                    type="button"
                    className="audit-row-button"
                    onClick={() => setSelected(item)}
                    aria-label={`Lihat detail perubahan status ${item.pekerjaan_kode || ""}`}
                  >
                    <Eye size={15} /> Lihat Detail
                  </button>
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
        <RiwayatStatusDetailModal
          token={token}
          item={selected}
          onClose={() => setSelected(null)}
        />
      )}
    </section>
  );
}
