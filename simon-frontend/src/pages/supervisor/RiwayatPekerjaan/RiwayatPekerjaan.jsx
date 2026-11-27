import { useEffect, useState } from "react";
import {
  Archive,
  Ban,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  RotateCcw,
  Search,
} from "lucide-react";
import {
  formatCount,
  formatDate,
  statusLabel,
} from "../../../utils/supervisorFormatters";
import { fetchSupervisorHistory } from "../../../services/supervisorHistoryApi";
import "./RiwayatPekerjaan.css";

const PAGE_SIZE = 10;

const initialData = {
  tasks: [],
  stats: null,
  staffOptions: [],
  pagination: null,
};

function percentage(value) {
  return Math.min(100, Math.max(0, Number(value || 0)));
}

export default function RiwayatPekerjaan({ token, onOpenTask }) {
  const [data, setData] = useState(initialData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [evaluationStatus, setEvaluationStatus] = useState("");
  const [staffId, setStaffId] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const result = await fetchSupervisorHistory(
          token,
          {
            page,
            pageSize: PAGE_SIZE,
            search,
            status,
            evaluationStatus,
            staffId,
            dateFrom,
            dateTo,
          },
          controller.signal
        );
        setData(result);
      } catch (requestError) {
        if (requestError.name !== "AbortError") {
          setError(
            requestError instanceof TypeError
              ? "Tidak dapat terhubung ke backend."
              : requestError.message || "Gagal memuat riwayat pekerjaan."
          );
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, search ? 250 : 0);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [token, page, search, status, evaluationStatus, staffId, dateFrom, dateTo, reloadKey]);

  const tasks = data.tasks || [];
  const stats = data.stats;
  const pagination = data.pagination || { page: 1, total: 0, totalPages: 1 };
  const hasFilters = Boolean(search || status || evaluationStatus || staffId || dateFrom || dateTo);

  function resetFilters() {
    setSearch("");
    setStatus("");
    setEvaluationStatus("");
    setStaffId("");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  }

  function updateFilter(setter, value) {
    setter(value);
    setPage(1);
  }

  return (
    <div className="supervisor-module-view supervisor-module-history">
      <section className="history-stat-grid" aria-label="Ringkasan riwayat pekerjaan">
        <HistoryStat label="Total Riwayat Pekerjaan" value={stats?.total} loading={loading && !stats} Icon={Archive} tone="blue" />
        <HistoryStat label="Pekerjaan Selesai" value={stats?.selesai} loading={loading && !stats} Icon={CheckCircle2} tone="green" />
        <HistoryStat label="Pekerjaan Dibatalkan" value={stats?.dibatalkan} loading={loading && !stats} Icon={Ban} tone="gray" />
        <HistoryStat label="Sudah Dievaluasi" value={stats?.sudah_dievaluasi} loading={loading && !stats} Icon={ClipboardCheck} tone="violet" />
      </section>

      <section className="planner-panel sd-panel history-panel">
        <div className="planner-panel-heading sd-panel-heading history-panel-heading">
          <div>
            <h2>Arsip Pekerjaan</h2>
            <p>Telusuri pekerjaan selesai, menunggu evaluasi, atau dibatalkan dalam pengawasan Anda.</p>
          </div>
          <Archive size={19} aria-hidden="true" />
        </div>

        <div className="history-filters">
          <label className="history-search">
            <Search size={16} aria-hidden="true" />
            <input
              value={search}
              onChange={(event) => updateFilter(setSearch, event.target.value)}
              placeholder="Cari nama, kode pekerjaan, atau Staff..."
              aria-label="Cari nama, kode pekerjaan, atau Staff"
              maxLength={100}
            />
          </label>
          <label className="history-filter-field">
            <span>Status Pekerjaan</span>
            <select value={status} onChange={(event) => updateFilter(setStatus, event.target.value)}>
              <option value="">Semua Status</option>
              <option value="selesai">Selesai</option>
              <option value="menunggu_evaluasi">Menunggu Evaluasi</option>
              <option value="dibatalkan">Dibatalkan</option>
            </select>
          </label>
          <label className="history-filter-field">
            <span>Status Evaluasi</span>
            <select
              value={evaluationStatus}
              onChange={(event) => updateFilter(setEvaluationStatus, event.target.value)}
            >
              <option value="">Semua Status Evaluasi</option>
              <option value="belum_dievaluasi">Belum Dievaluasi</option>
              <option value="sudah_dievaluasi">Sudah Dievaluasi</option>
            </select>
          </label>
          <label className="history-filter-field">
            <span>PIC Staff</span>
            <select value={staffId} onChange={(event) => updateFilter(setStaffId, event.target.value)}>
              <option value="">Semua Staff</option>
              {(data.staffOptions || []).map((staff) => (
                <option key={staff.id} value={staff.id}>{staff.nama}</option>
              ))}
            </select>
          </label>
          <div className="history-date-range">
            <label className="history-filter-field">
              <span>Dari tanggal selesai / verifikasi</span>
              <input type="date" value={dateFrom} max={dateTo || undefined} onChange={(event) => updateFilter(setDateFrom, event.target.value)} />
            </label>
            <label className="history-filter-field">
              <span>Sampai tanggal selesai / verifikasi</span>
              <input type="date" value={dateTo} min={dateFrom || undefined} onChange={(event) => updateFilter(setDateTo, event.target.value)} />
            </label>
          </div>
          <button type="button" className="history-reset-button" onClick={resetFilters} disabled={!hasFilters}>
            <RotateCcw size={14} /> Reset Filter
          </button>
        </div>

        {error ? (
          <div className="history-state history-state-error" role="alert">
            <p>{error}</p>
            <button type="button" onClick={() => setReloadKey((current) => current + 1)}>Coba lagi</button>
          </div>
        ) : loading && tasks.length === 0 ? (
          <div className="history-state">Memuat arsip pekerjaan...</div>
        ) : tasks.length === 0 ? (
          <div className="history-empty-state">
            <span><Archive size={23} /></span>
            <h3>{hasFilters ? "Tidak ada hasil yang sesuai" : "Belum ada riwayat pekerjaan"}</h3>
            <p>
              {hasFilters
                ? "Coba ubah kata pencarian atau filter untuk menemukan pekerjaan."
                : "Pekerjaan yang selesai, menunggu evaluasi, atau dibatalkan dalam pengawasan Anda akan tampil di sini."}
            </p>
            {hasFilters && <button type="button" onClick={resetFilters}>Reset Filter</button>}
          </div>
        ) : (
          <>
            <div className="history-table-wrap" aria-busy={loading}>
              <table className="history-table">
                <thead>
                  <tr>
                    <th>No.</th>
                    <th>Kode Pekerjaan</th>
                    <th>Nama Pekerjaan</th>
                    <th>PIC Staff</th>
                    <th>Tanggal Mulai</th>
                    <th>Deadline</th>
                    <th>Tanggal Selesai / Dibatalkan</th>
                    <th>Progres Terverifikasi</th>
                    <th>Status Pekerjaan</th>
                    <th>Status Evaluasi</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {tasks.map((task, index) => {
                    const progress = percentage(task.progres_akhir);
                    return (
                      <tr key={task.id}>
                        <td>{formatCount((pagination.page - 1) * PAGE_SIZE + index + 1)}</td>
                        <td className="history-code">{task.kode || "-"}</td>
                        <td className="history-task-title">{task.nama_pekerjaan}</td>
                        <td>{task.staff_nama || "Staff tidak tersedia"}</td>
                        <td>{formatDate(task.tgl_mulai)}</td>
                        <td>{formatDate(task.deadline)}</td>
                        <td><span className="history-date"><CalendarDays size={13} />{formatDate(task.tanggal_akhir)}</span></td>
                        <td>
                          <div className="history-progress">
                            <span className="history-progress-track" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
                              <i style={{ width: `${progress}%` }} />
                            </span>
                            <strong>{formatCount(progress)}%</strong>
                          </div>
                        </td>
                        <td><span className={`history-status history-status-${task.status}`}>{statusLabel(task.status)}</span></td>
                        <td>
                          <span className={`history-evaluation history-evaluation-${task.status_evaluasi}`}>
                            {task.status_evaluasi === "sudah_dievaluasi" ? "Sudah dievaluasi" : "Belum dievaluasi"}
                          </span>
                        </td>
                        <td>
                          <button type="button" className="history-detail-button" onClick={() => onOpenTask?.(task)}>
                            Detail
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="history-pagination">
              <span>
                Menampilkan {formatCount((pagination.page - 1) * PAGE_SIZE + 1)}–
                {formatCount(Math.min(pagination.page * PAGE_SIZE, pagination.total))} dari {formatCount(pagination.total)}
              </span>
              <div>
                <button
                  type="button"
                  aria-label="Halaman sebelumnya"
                  onClick={() => setPage(pagination.page - 1)}
                  disabled={pagination.page <= 1 || loading}
                >
                  <ChevronLeft size={16} />
                </button>
                <span>Halaman {formatCount(pagination.page)} dari {formatCount(pagination.totalPages)}</span>
                <button
                  type="button"
                  aria-label="Halaman selanjutnya"
                  onClick={() => setPage(pagination.page + 1)}
                  disabled={pagination.page >= pagination.totalPages || loading}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function HistoryStat({ label, value, loading, Icon, tone }) {
  return (
    <article className="history-stat-card">
      <span className={`history-stat-icon history-stat-icon-${tone}`}><Icon size={18} /></span>
      <div>
        <strong>{loading ? "—" : formatCount(value)}</strong>
        <span>{label}</span>
      </div>
    </article>
  );
}
