import { useEffect, useState } from "react";
import {
  AlertCircle,
  BriefcaseBusiness,
  ChevronLeft,
  ChevronRight,
  Clock3,
  RefreshCw,
  Search,
} from "lucide-react";
import { fetchEvaluatorQueue } from "../../../services/evaluator/evaluatorApi";
import { formatEvaluatorCount, formatEvaluatorDate } from "../../../utils/evaluator/evaluatorFormatters";
import "./AntreanEvaluasi.css";

const PAGE_SIZES = [10, 25, 50];

export default function AntreanEvaluasi({ token, onStartEvaluation }) {
  const [searchInput, setSearchInput] = useState("");
  const [filters, setFilters] = useState({
    page: 1,
    pageSize: PAGE_SIZES[0],
    search: "",
    status: "all",
  });
  const [queue, setQueue] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    pageSize: PAGE_SIZES[0],
    total: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFilters((current) => ({
        ...current,
        page: 1,
        search: searchInput.trim(),
      }));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let active = true;
    fetchEvaluatorQueue(token, filters)
      .then((data) => {
        if (!active) return;
        setQueue(Array.isArray(data.queue) ? data.queue : []);
        setPagination(data.pagination || {
          page: filters.page,
          pageSize: filters.pageSize,
          total: 0,
          totalPages: 0,
        });
      })
      .catch((requestError) => {
        if (!active) return;
        setQueue([]);
        setPagination({
          page: filters.page,
          pageSize: filters.pageSize,
          total: 0,
          totalPages: 0,
        });
        setError(requestError instanceof TypeError
          ? "Tidak dapat terhubung ke backend. Pastikan server berjalan."
          : requestError.message || "Gagal memuat antrean evaluasi.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, filters, refreshKey]);

  function updateFilter(name, value) {
    setLoading(true);
    setError("");
    setFilters((current) => ({
      ...current,
      [name]: value,
      page: name === "page" ? value : 1,
    }));
  }

  function reloadQueue() {
    setLoading(true);
    setError("");
    setRefreshKey((value) => value + 1);
  }

  const hasFilters = Boolean(filters.search) || filters.status !== "all";

  return (
    <section className="evaluator-queue-panel" aria-labelledby="evaluator-queue-heading">
      <header className="evaluator-queue-heading">
        <div>
          <h2 id="evaluator-queue-heading">Daftar Antrean</h2>
          <p>
            {loading
              ? "Memuat pekerjaan..."
              : `${formatEvaluatorCount(pagination.total)} pekerjaan ditemukan`}
          </p>
        </div>
        <button
          type="button"
          className="evaluator-queue-refresh"
          onClick={reloadQueue}
          disabled={loading}
        >
          <RefreshCw size={15} className={loading ? "is-spinning" : ""} />
          <span>Muat Ulang</span>
        </button>
      </header>

      <div className="evaluator-queue-toolbar">
        <label className="evaluator-queue-search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => {
              setLoading(true);
              setError("");
              setSearchInput(event.target.value);
            }}
            placeholder="Cari kode pekerjaan, nama pekerjaan, atau Staff..."
            aria-label="Cari kode pekerjaan, nama pekerjaan, atau Staff"
          />
        </label>
        <label className="evaluator-queue-filter">
          <span>Status</span>
          <select
            value={filters.status}
            onChange={(event) => updateFilter("status", event.target.value)}
            aria-label="Filter status evaluasi"
          >
            <option value="all">Semua Status</option>
            <option value="waiting">Menunggu Evaluasi</option>
          </select>
        </label>
      </div>

      {error && (
        <div className="evaluator-queue-error" role="alert">
          <AlertCircle size={17} />
          <span>{error}</span>
          <button type="button" onClick={reloadQueue}>
            Coba lagi
          </button>
        </div>
      )}

      {loading ? (
        <div className="evaluator-queue-state" role="status">
          <RefreshCw size={20} className="is-spinning" />
          <span>Memuat antrean evaluasi...</span>
        </div>
      ) : queue.length === 0 ? (
        <div className="evaluator-queue-state">
          <span className="evaluator-queue-empty-icon"><BriefcaseBusiness size={22} /></span>
          <strong>
            {hasFilters
              ? "Tidak ada pekerjaan yang sesuai."
              : "Belum ada pekerjaan yang ditugaskan kepada Anda."}
          </strong>
          <span>
            {hasFilters
              ? "Ubah kata pencarian atau filter status untuk melihat pekerjaan lain."
              : "Pekerjaan akan tampil setelah verifikasi akhir Supervisor dan penugasan kepada akun Anda."}
          </span>
        </div>
      ) : (
        <>
          <div className="evaluator-queue-table-wrap">
            <table className="evaluator-queue-table">
              <thead>
                <tr>
                  <th scope="col">No</th>
                  <th scope="col">Kode Pekerjaan</th>
                  <th scope="col">Nama Pekerjaan</th>
                  <th scope="col">Penanggung Jawab</th>
                  <th scope="col">Tanggal Masuk</th>
                  <th scope="col" title="Tenggat khusus evaluasi belum tersedia pada data pekerjaan.">Deadline Evaluasi</th>
                  <th scope="col">Status</th>
                  <th scope="col">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {queue.map((task, index) => (
                  <tr key={task.id}>
                    <td className="evaluator-queue-number">
                      {(pagination.page - 1) * pagination.pageSize + index + 1}
                    </td>
                    <td><span className="evaluator-queue-code">{task.kode}</span></td>
                    <td className="evaluator-queue-task-name">{task.nama_pekerjaan}</td>
                    <td>{task.staff_nama || "-"}</td>
                    <td>{formatEvaluatorDate(task.tanggal_masuk)}</td>
                    <td>{task.deadline_evaluasi ? formatEvaluatorDate(task.deadline_evaluasi) : "-"}</td>
                    <td>
                      <span className="evaluator-queue-status is-waiting">
                        <Clock3 size={13} />
                        Menunggu Evaluasi
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="evaluator-queue-action"
                        onClick={() => onStartEvaluation(task.id)}
                      >
                        Mulai Evaluasi
                        <ChevronRight size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <footer className="evaluator-queue-pagination">
            <label>
              <span>Baris per halaman</span>
              <select
                value={pagination.pageSize}
                onChange={(event) => updateFilter("pageSize", Number(event.target.value))}
                aria-label="Jumlah baris per halaman"
              >
                {PAGE_SIZES.map((size) => <option value={size} key={size}>{size}</option>)}
              </select>
            </label>
            <div className="evaluator-queue-page-controls">
              <span>
                Halaman {pagination.page} dari {Math.max(pagination.totalPages, 1)}
              </span>
              <button
                type="button"
                onClick={() => updateFilter("page", pagination.page - 1)}
                disabled={pagination.page <= 1}
                aria-label="Halaman sebelumnya"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={() => updateFilter("page", pagination.page + 1)}
                disabled={pagination.page >= pagination.totalPages}
                aria-label="Halaman berikutnya"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </footer>
        </>
      )}
    </section>
  );
}
