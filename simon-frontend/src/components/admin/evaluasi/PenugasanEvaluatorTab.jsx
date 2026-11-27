import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  RefreshCw,
  Search,
  UserRoundCog,
} from "lucide-react";
import { fetchAdminEvaluationAssignments } from "../../../services/adminEvaluationApi";
import {
  assignmentStatusLabel,
  formatAdminEvaluationDateTime,
} from "../../../utils/adminEvaluationFormatters";
import PenugasanEvaluatorModal from "./PenugasanEvaluatorModal";
import DetailPekerjaanEvaluasi from "./DetailPekerjaanEvaluasi";
import "./admin-evaluasi-common.css";
import "./PenugasanEvaluatorTab.css";

const EMPTY_RESULT = {
  rows: [],
  total: 0,
  pagination: { page: 1, pageSize: 10, totalPages: 1 },
  filters: { evaluators: [], statuses: [] },
};

const INITIAL_FILTERS = {
  search: "",
  status: "all",
  evaluatorId: "",
  dateFrom: "",
  dateTo: "",
};

const PAGE_SIZES = [10, 25, 50];

export default function PenugasanEvaluatorTab({ token }) {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [result, setResult] = useState(EMPTY_RESULT);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedTask, setSelectedTask] = useState(null);
  const [taskToAssign, setTaskToAssign] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const data = await fetchAdminEvaluationAssignments(token, {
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
            : requestError.message || "Gagal memuat penugasan Evaluator.");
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
    <section className="admin-evaluation-panel" aria-labelledby="admin-evaluation-assignment-heading">
      <header className="admin-evaluation-panel-heading">
        <div>
          <h3 id="admin-evaluation-assignment-heading">Penugasan Evaluator</h3>
          <p>Pekerjaan terverifikasi Supervisor yang siap ditugaskan kepada satu Evaluator.</p>
        </div>
        <span className="admin-evaluation-total">{result.total} pekerjaan</span>
      </header>

      <div className="admin-evaluation-filters">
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
          <span>Status penugasan</span>
          <select value={filters.status} onChange={(event) => updateFilter("status", event.target.value)}>
            <option value="all">Semua status</option>
            <option value="belum_ditugaskan">Belum Ditugaskan</option>
            <option value="ditugaskan">Ditugaskan</option>
          </select>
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
          <span>Tanggal verifikasi dari</span>
          <input type="date" value={filters.dateFrom} onChange={(event) => updateFilter("dateFrom", event.target.value)} />
        </label>
        <label className="admin-evaluation-field">
          <span>Tanggal verifikasi sampai</span>
          <input type="date" value={filters.dateTo} onChange={(event) => updateFilter("dateTo", event.target.value)} />
        </label>
        <div className="admin-evaluation-filter-actions">
          <button type="button" className="admin-evaluation-button" onClick={resetFilters}>Reset Filter</button>
          <button type="button" className="admin-evaluation-button" onClick={reload} aria-label="Muat ulang penugasan">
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
        <table className="admin-evaluation-table admin-evaluation-assignment-table">
          <thead>
            <tr>
              <th>No.</th>
              <th>Kode Pekerjaan</th>
              <th>Nama Pekerjaan</th>
              <th>Nama Staff</th>
              <th>Nama Supervisor</th>
              <th>Tanggal Verifikasi</th>
              <th>Evaluator</th>
              <th>Status Penugasan</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td className="admin-evaluation-table-state" colSpan="9">Memuat daftar pekerjaan...</td></tr>
            ) : rows.length === 0 ? (
              <tr><td className="admin-evaluation-table-state" colSpan="9">
                {error ? "Data tidak dapat ditampilkan." : "Tidak ada pekerjaan terverifikasi yang sesuai filter."}
              </td></tr>
            ) : rows.map((row, index) => (
              <tr key={row.id}>
                <td>{(pagination.page - 1) * pageSize + index + 1}</td>
                <td><span className="admin-evaluation-code">{row.kode || "-"}</span></td>
                <td><span className="admin-evaluation-work-name">{row.nama_pekerjaan || "-"}</span></td>
                <td>{row.staff_nama || "-"}</td>
                <td>{row.supervisor_nama || "-"}</td>
                <td>{formatAdminEvaluationDateTime(row.tanggal_verifikasi)}</td>
                <td>{row.evaluator_nama || <span className="admin-evaluation-muted">Belum dipilih</span>}</td>
                <td>
                  <span className={`admin-evaluation-status ${row.status_penugasan === "ditugaskan" ? "is-assigned" : "is-unassigned"}`}>
                    {assignmentStatusLabel(row.status_penugasan)}
                  </span>
                </td>
                <td>
                  <div className="admin-evaluation-row-actions">
                    <button
                      type="button"
                      className="admin-evaluation-button"
                      onClick={() => setSelectedTask(row)}
                      title="Lihat detail pekerjaan"
                    >
                      <Eye size={14} />
                      Detail
                    </button>
                    <button
                      type="button"
                      className="admin-evaluation-button is-primary"
                      onClick={() => setTaskToAssign(row)}
                      title={row.evaluator_id ? "Ganti Evaluator" : "Tugaskan Evaluator"}
                    >
                      <UserRoundCog size={14} />
                      {row.evaluator_id ? "Ubah" : "Tugaskan"}
                    </button>
                  </div>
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

      {taskToAssign && (
        <PenugasanEvaluatorModal
          token={token}
          task={taskToAssign}
          evaluators={result.filters?.evaluators || []}
          onClose={() => setTaskToAssign(null)}
          onAssigned={() => {
            setTaskToAssign(null);
            reload();
          }}
        />
      )}
      {selectedTask && (
        <DetailPekerjaanEvaluasi
          token={token}
          task={selectedTask}
          onClose={() => setSelectedTask(null)}
        />
      )}
    </section>
  );
}
