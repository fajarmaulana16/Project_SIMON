import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  RefreshCw,
  Search,
} from "lucide-react";
import { fetchAdminEvaluationResults } from "../../../services/adminEvaluationApi";
import {
  formatAdminEvaluationDate,
  formatAdminEvaluationScore,
} from "../../../utils/adminEvaluationFormatters";
import DetailHasilEvaluasi from "./DetailHasilEvaluasi";
import "./admin-evaluasi-common.css";
import "./HasilEvaluasiTab.css";

const EMPTY_RESULT = {
  rows: [],
  total: 0,
  pagination: { page: 1, pageSize: 10, totalPages: 1 },
  filters: { evaluators: [] },
};

const INITIAL_FILTERS = {
  search: "",
  evaluatorId: "",
  dateFrom: "",
  dateTo: "",
  recommendation: "all",
};

const PAGE_SIZES = [10, 25, 50];

export default function HasilEvaluasiTab({ token }) {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [result, setResult] = useState(EMPTY_RESULT);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedEvaluation, setSelectedEvaluation] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const data = await fetchAdminEvaluationResults(token, {
          ...filters,
          page,
          pageSize,
        }, controller.signal);
        if (!controller.signal.aborted) {
          setResult(data);
          setError("");
        }
      } catch (requestError) {
        if (!controller.signal.aborted) {
          setResult(EMPTY_RESULT);
          setError(requestError instanceof TypeError
            ? "Tidak dapat terhubung ke backend. Pastikan server berjalan."
            : requestError.message || "Gagal memuat hasil evaluasi.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, filters.search ? 250 : 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [filters, page, pageSize, refreshKey, token]);

  function updateFilter(name, value) {
    setLoading(true);
    setError("");
    setPage(1);
    setFilters((current) => ({ ...current, [name]: value }));
  }

  function resetFilters() {
    setLoading(true);
    setError("");
    setPage(1);
    setFilters(INITIAL_FILTERS);
  }

  function updatePage(nextPage) {
    setLoading(true);
    setError("");
    setPage(nextPage);
  }

  function updatePageSize(event) {
    setLoading(true);
    setError("");
    setPage(1);
    setPageSize(Number(event.target.value));
  }

  function reload() {
    setLoading(true);
    setError("");
    setRefreshKey((current) => current + 1);
  }

  const pagination = result.pagination || EMPTY_RESULT.pagination;
  const rows = result.rows || [];
  const firstItem = result.total ? ((pagination.page - 1) * pageSize) + 1 : 0;
  const lastItem = Math.min(pagination.page * pageSize, result.total || 0);

  return (
    <section className="admin-evaluation-panel" aria-labelledby="admin-evaluation-results-heading">
      <header className="admin-evaluation-panel-heading">
        <div>
          <h3 id="admin-evaluation-results-heading">Hasil Evaluasi</h3>
          <p>Pantau nilai dan rekomendasi dari evaluasi yang telah diselesaikan Evaluator.</p>
        </div>
        <span className="admin-evaluation-total">{result.total} hasil</span>
      </header>

      <div className="admin-evaluation-filters admin-evaluation-results-filters">
        <label className="admin-evaluation-field admin-evaluation-search">
          <span>Cari pekerjaan</span>
          <span className="admin-evaluation-search-control">
            <Search size={15} />
            <input
              type="search"
              value={filters.search}
              onChange={(event) => updateFilter("search", event.target.value)}
              placeholder="Nama atau kode pekerjaan"
            />
          </span>
        </label>
        <label className="admin-evaluation-field">
          <span>Evaluator</span>
          <select value={filters.evaluatorId} onChange={(event) => updateFilter("evaluatorId", event.target.value)}>
            <option value="">Semua Evaluator</option>
            {(result.filters?.evaluators || []).map((evaluator) => (
              <option value={evaluator.id} key={evaluator.id}>{evaluator.nama}</option>
            ))}
          </select>
        </label>
        <label className="admin-evaluation-field">
          <span>Tanggal evaluasi dari</span>
          <input type="date" value={filters.dateFrom} onChange={(event) => updateFilter("dateFrom", event.target.value)} />
        </label>
        <label className="admin-evaluation-field">
          <span>Tanggal evaluasi sampai</span>
          <input type="date" value={filters.dateTo} onChange={(event) => updateFilter("dateTo", event.target.value)} />
        </label>
        <label className="admin-evaluation-field">
          <span>Rekomendasi</span>
          <select value={filters.recommendation} onChange={(event) => updateFilter("recommendation", event.target.value)}>
            <option value="all">Semua</option>
            <option value="with">Dengan rekomendasi</option>
            <option value="without">Tanpa rekomendasi</option>
          </select>
        </label>
        <div className="admin-evaluation-filter-actions">
          <button type="button" className="admin-evaluation-button" onClick={resetFilters}>Reset Filter</button>
          <button type="button" className="admin-evaluation-button" onClick={reload} aria-label="Muat ulang hasil evaluasi">
            <RefreshCw size={14} className={loading ? "is-spinning" : ""} />
            Muat Ulang
          </button>
        </div>
      </div>

      {error && (
        <div className="admin-evaluation-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={reload}>Coba lagi</button>
        </div>
      )}

      <div className="admin-evaluation-table-wrap">
        <table className="admin-evaluation-table admin-evaluation-results-table">
          <thead>
            <tr>
              <th>No.</th>
              <th>Kode Pekerjaan</th>
              <th>Nama Pekerjaan</th>
              <th>Nama Staff</th>
              <th>Nama Evaluator</th>
              <th>Tanggal Evaluasi</th>
              <th>Nilai Akhir</th>
              <th>Rekomendasi</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td className="admin-evaluation-table-state" colSpan="9">Memuat hasil evaluasi...</td></tr>
            ) : rows.length === 0 ? (
              <tr><td className="admin-evaluation-table-state" colSpan="9">
                {error ? "Data tidak dapat ditampilkan." : "Belum ada hasil evaluasi yang sesuai filter."}
              </td></tr>
            ) : rows.map((row, index) => (
              <tr key={row.id}>
                <td>{(pagination.page - 1) * pageSize + index + 1}</td>
                <td><span className="admin-evaluation-code">{row.kode_pekerjaan || "-"}</span></td>
                <td><span className="admin-evaluation-work-name">{row.nama_pekerjaan || "-"}</span></td>
                <td>{row.staff_nama || "-"}</td>
                <td>{row.evaluator_nama || "-"}</td>
                <td>{formatAdminEvaluationDate(row.tgl_evaluasi)}</td>
                <td><span className="admin-evaluation-score">{formatAdminEvaluationScore(row.skor_akhir)}</span></td>
                <td><span className="admin-evaluation-recommendation">{row.rekomendasi?.trim() || "—"}</span></td>
                <td>
                  <button
                    type="button"
                    className="admin-evaluation-button"
                    onClick={() => setSelectedEvaluation(row)}
                  >
                    <Eye size={14} />
                    Detail
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <footer className="admin-evaluation-pagination">
        <div className="admin-evaluation-pagination-meta">
          <span>Menampilkan <strong>{firstItem}–{lastItem}</strong> dari <strong>{result.total || 0}</strong> data</span>
          <label>
            <span>Baris</span>
            <select value={pageSize} onChange={updatePageSize}>
              {PAGE_SIZES.map((size) => <option value={size} key={size}>{size}</option>)}
            </select>
          </label>
        </div>
        <div className="admin-evaluation-page-controls">
          <button type="button" disabled={loading || pagination.page <= 1} onClick={() => updatePage(pagination.page - 1)} aria-label="Halaman sebelumnya">
            <ChevronLeft size={16} />
          </button>
          <span>Halaman {pagination.page} dari {pagination.totalPages}</span>
          <button type="button" disabled={loading || pagination.page >= pagination.totalPages} onClick={() => updatePage(pagination.page + 1)} aria-label="Halaman berikutnya">
            <ChevronRight size={16} />
          </button>
        </div>
      </footer>

      {selectedEvaluation && (
        <DetailHasilEvaluasi
          token={token}
          evaluation={selectedEvaluation}
          onClose={() => setSelectedEvaluation(null)}
        />
      )}
    </section>
  );
}
