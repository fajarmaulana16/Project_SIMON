import { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BriefcaseBusiness,
  CalendarDays,
  Clock3,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { formatStaffCount, formatStaffDate, staffStatusLabel, staffVerificationLabel, staffCanSubmit, staffIsOverdue } from "../../../utils/staff/staffFormatters";
import "./PekerjaanSaya.css";

export default function PekerjaanSaya({ dashboard, loading, error, onReload, onUpdate, onHistory }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(9);
  const [selectedTask, setSelectedTask] = useState(null);
  const tasks = useMemo(() => dashboard.tasks || [], [dashboard.tasks]);
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return tasks.filter((task) => {
      const matchesSearch = [task.kode, task.nama_pekerjaan]
        .some((value) => String(value || "").toLowerCase().includes(term));
      const matchesStatus =
        status === "all" ||
        (status === "active" && !["selesai", "dibatalkan"].includes(task.status)) ||
        (status === "overdue" && staffIsOverdue(task)) ||
        (status === "waiting" && task.status_verifikasi_terbaru === "menunggu") ||
        task.status === status;
      return matchesSearch && matchesStatus;
    }).sort((a, b) => String(a.deadline || "9999").localeCompare(String(b.deadline || "9999")));
  }, [tasks, search, status]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const visibleTasks = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const activeCount = tasks.filter((task) => !["selesai", "dibatalkan"].includes(task.status)).length;
  const waitingCount = tasks.filter((task) => task.status_verifikasi_terbaru === "menunggu").length;
  const returnedCount = tasks.filter((task) => task.status_verifikasi_terbaru === "dikembalikan").length;
  const overdueCount = tasks.filter((task) => staffIsOverdue(task)).length;

  function resetFilters() {
    setSearch("");
    setStatus("all");
    setPage(1);
  }

  function openTaskDetail(task) {
    setSelectedTask(task);
  }

  return (
    <section className="staff-module-page staff-tasks-page">
      {error && <div className="staff-module-error" role="alert">{error}</div>}

      <div className="staff-task-summary-grid">
        <article>
          <span className="staff-task-summary-icon is-blue"><BriefcaseBusiness size={18} /></span>
          <div><span>Pekerjaan Aktif</span><strong>{loading ? "—" : formatStaffCount(activeCount)}</strong></div>
        </article>
        <article>
          <span className="staff-task-summary-icon is-amber"><Clock3 size={18} /></span>
          <div><span>Menunggu Verifikasi</span><strong>{loading ? "—" : formatStaffCount(waitingCount)}</strong></div>
        </article>
        <article>
          <span className="staff-task-summary-icon is-red"><AlertTriangle size={18} /></span>
          <div><span>Perlu Perbaikan</span><strong>{loading ? "—" : formatStaffCount(returnedCount)}</strong></div>
        </article>
        <article>
          <span className="staff-task-summary-icon is-slate"><CalendarDays size={18} /></span>
          <div><span>Terlambat</span><strong>{loading ? "—" : formatStaffCount(overdueCount)}</strong></div>
        </article>
      </div>

      <section className="staff-tasks-panel">
        <header className="staff-tasks-panel-heading">
          <div>
            <span>Daftar Pekerjaan</span>
            <h2>Pekerjaan yang Ditugaskan</h2>
            <p>{formatStaffCount(filtered.length)} pekerjaan sesuai filter.</p>
          </div>
          <button type="button" className="staff-task-refresh" onClick={onReload} disabled={loading}>
            <RefreshCw size={15} className={loading ? "is-spinning" : ""} /> Muat Ulang
          </button>
        </header>

        <div className="staff-tasks-toolbar">
          <label className="staff-tasks-search">
            <Search size={16} />
            <input
              value={search}
              onChange={(event) => { setSearch(event.target.value); setPage(1); }}
              placeholder="Cari nama atau kode..."
            />
          </label>
          <label>
            <span>Status Pekerjaan</span>
            <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
              <option value="all">Semua Status</option>
              <option value="active">Aktif</option>
              <option value="belum_dimulai">Belum Dimulai</option>
              <option value="berjalan">Sedang Berjalan</option>
              <option value="overdue">Terlambat</option>
              <option value="waiting">Menunggu Verifikasi</option>
              <option value="menunggu_evaluasi">Menunggu Evaluasi</option>
              <option value="selesai">Selesai</option>
              <option value="dibatalkan">Dibatalkan</option>
            </select>
          </label>
          <button type="button" className="staff-task-reset" onClick={resetFilters} disabled={!search && status === "all"}>
            <X size={14} /> Reset Filter
          </button>
        </div>

        {loading ? (
          <div className="staff-module-loading">Memuat pekerjaan...</div>
        ) : filtered.length === 0 ? (
          <div className="staff-tasks-empty">
            <BriefcaseBusiness size={22} />
            <strong>{tasks.length ? "Tidak ada pekerjaan yang cocok" : "Belum ada pekerjaan yang ditugaskan"}</strong>
            <span>{tasks.length ? "Ubah kata kunci atau reset filter." : "Pekerjaan baru dari Supervisor akan tampil di sini."}</span>
          </div>
        ) : (
          <>
            <div className="staff-task-card-grid">
              {visibleTasks.map((task) => {
                const verified = Math.min(100, Math.max(0, Number(task.progres_terverifikasi) || 0));
                const reported = Math.min(100, Math.max(0, Number(task.progres_terakhir) || verified));
                const overdue = staffIsOverdue(task);
                const verification = task.status_verifikasi_terbaru;
                return (
                  <article className="staff-task-card" key={task.id}>
                    <header>
                      <div>
                        <small>{task.kode}</small>
                      </div>
                      {overdue && <span className="staff-task-overdue">Terlambat</span>}
                    </header>
                    <h3>{task.nama_pekerjaan}</h3>
                    <div className="staff-task-meta-row">
                      <span><CalendarDays size={14} /> Deadline</span>
                      <strong>{formatStaffDate(task.deadline)}</strong>
                    </div>
                    <div className="staff-task-progress-block">
                      <div>
                        <span>Progres terverifikasi</span>
                        <strong>{verified}%</strong>
                      </div>
                      <div className="staff-task-progress-track"><span style={{ width: `${verified}%` }} /></div>
                      <small>Laporan terbaru: {reported}%</small>
                    </div>
                    <div className="staff-task-status-row">
                      <span className={`staff-task-status is-${task.status}`}>{staffStatusLabel(task.status)}</span>
                      {verification && (
                        <span className={`staff-task-verification is-${verification}`}>{staffVerificationLabel(verification)}</span>
                      )}
                    </div>
                    <footer>
                      <button type="button" className="staff-task-detail" onClick={() => openTaskDetail(task)}>
                        Detail
                      </button>
                      <button type="button" className="staff-task-update" onClick={() => onUpdate(task.id)} disabled={!staffCanSubmit(task)}>
                        <Activity size={14} /> Update Progres
                      </button>
                    </footer>
                  </article>
                );
              })}
            </div>
            <footer className="staff-task-pagination">
              <label>
                <span>Baris</span>
                <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}>
                  {[9, 18, 27].map((size) => <option key={size} value={size}>{size}</option>)}
                </select>
              </label>
              <span>Halaman {currentPage} dari {totalPages} · {formatStaffCount(filtered.length)} pekerjaan</span>
              <div>
                <button type="button" disabled={currentPage <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>Sebelumnya</button>
                <button type="button" disabled={currentPage >= totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))}>Berikutnya</button>
              </div>
            </footer>
          </>
        )}
      </section>

      {selectedTask && (
        <div className="staff-task-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelectedTask(null);
        }}>
          <section className="staff-task-detail-modal" role="dialog" aria-modal="true">
            <header>
              <div>
                <span>{selectedTask.kode}</span>
                <h2>{selectedTask.nama_pekerjaan}</h2>
                <p>{selectedTask.kode}</p>
              </div>
              <button type="button" onClick={() => setSelectedTask(null)} aria-label="Tutup detail"><X size={17} /></button>
            </header>
            <dl>
              <div><dt>Deadline</dt><dd>{formatStaffDate(selectedTask.deadline)}</dd></div>
              <div><dt>Supervisor</dt><dd>{selectedTask.supervisor_nama || "-"}</dd></div>
              <div><dt>Prioritas</dt><dd>{selectedTask.prioritas || "-"}</dd></div>
              <div><dt>Divisi</dt><dd>{selectedTask.divisi || "-"}</dd></div>
              <div><dt>Status pekerjaan</dt><dd>{staffStatusLabel(selectedTask.status)}</dd></div>
              <div><dt>Status laporan</dt><dd>{staffVerificationLabel(selectedTask.status_verifikasi_terbaru)}</dd></div>
              <div><dt>Progres terverifikasi</dt><dd>{Number(selectedTask.progres_terverifikasi) || 0}%</dd></div>
              <div><dt>Progres laporan</dt><dd>{Number(selectedTask.progres_terakhir) || 0}%</dd></div>
            </dl>
            {selectedTask.deskripsi && (
              <div className="staff-task-detail-description">
                <span>Deskripsi Pekerjaan</span>
                <p>{selectedTask.deskripsi}</p>
              </div>
            )}
            <footer>
              <button type="button" onClick={() => setSelectedTask(null)}>Tutup</button>
              <button type="button" onClick={() => { setSelectedTask(null); onUpdate(selectedTask.id); }} disabled={!staffCanSubmit(selectedTask)}>
                <Activity size={14} /> Update Progres
              </button>
            </footer>
          </section>
        </div>
      )}
      {onHistory && <button type="button" className="staff-task-history-link" onClick={onHistory}>Lihat riwayat progres</button>}
    </section>
  );
}
