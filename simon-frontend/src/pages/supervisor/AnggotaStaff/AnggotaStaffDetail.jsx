import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  Clock3,
  X,
} from "lucide-react";
import {
  formatCount,
  formatDate,
  statusLabel,
  verificationLabel,
} from "../../../utils/supervisorFormatters";
import "./AnggotaStaffDetail.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001/api";
const EMPTY_LIST = [];

function isActiveTask(task) {
  return !["selesai", "dibatalkan"].includes(task.status);
}

function getStatistics(tasks) {
  const activeTasks = tasks.filter(isActiveTask);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const overdueTasks = activeTasks.filter((task) => {
    if (!task.deadline) return false;
    const deadline = new Date(`${String(task.deadline).slice(0, 10)}T00:00:00`);
    return !Number.isNaN(deadline.getTime()) && deadline < today;
  });
  const averageProgress = tasks.length
    ? Math.round(tasks.reduce(
      (total, task) => total + Number(task.progres_terverifikasi || 0),
      0
    ) / tasks.length)
    : 0;
  return {
    total: tasks.length,
    active: activeTasks.length,
    overdue: overdueTasks.length,
    averageProgress,
  };
}

function statusClass(status) {
  return String(status || "unknown").replace(/[^a-z0-9_-]/gi, "");
}

export default function AnggotaStaffDetail({
  staff,
  token,
  readyPlans,
  refreshToken,
  onAssign,
  onOpenTask,
  onClose,
}) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [section, setSection] = useState("summary");
  const [statusFilter, setStatusFilter] = useState("");
  const [planId, setPlanId] = useState("");
  const [showPlanPicker, setShowPlanPicker] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    async function loadDetail() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`${API_URL}/supervisor/staff/${staff.id}/detail`, {
          headers: { Authorization: `Bearer ${token || ""}` },
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Gagal memuat detail anggota Staff.");
        if (active) setDetail(data);
      } catch (requestError) {
        if (active) {
          setError(
            requestError instanceof TypeError
              ? "Tidak dapat terhubung ke backend."
              : requestError.message || "Gagal memuat detail anggota Staff."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    loadDetail();
    return () => {
      active = false;
    };
  }, [staff.id, token, refreshToken, retry]);

  const tasks = detail?.tasks || EMPTY_LIST;
  const history = detail?.progressHistory || EMPTY_LIST;
  const statistics = useMemo(() => getStatistics(tasks), [tasks]);
  const filteredTasks = useMemo(
    () => tasks.filter((task) => !statusFilter || task.status === statusFilter),
    [tasks, statusFilter]
  );
  const selectedPlan = readyPlans.find((plan) => String(plan.id) === planId);
  const displayStaff = detail?.staff || staff;
  const plansAvailable = readyPlans.length > 0;
  const canAssign = Number(displayStaff.aktif) === 1;

  function assignSelectedPlan() {
    if (!selectedPlan || !canAssign) return;
    setShowPlanPicker(false);
    onAssign?.(selectedPlan, displayStaff);
  }

  return (
    <div className="supervisor-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section
        className="supervisor-workflow-modal team-detail-modal team-detail-modal-expanded"
        role="dialog"
        aria-modal="true"
        aria-labelledby="team-detail-title"
      >
        <div className="supervisor-modal-heading team-detail-heading">
          <div>
            <span>Detail Anggota Staff</span>
            <h2 id="team-detail-title">{displayStaff.nama}</h2>
            <p>@{displayStaff.username || "-"} · {displayStaff.divisi || "Divisi belum ditentukan"}</p>
          </div>
          <span className={`team-status ${Number(displayStaff.aktif) === 1 ? "active" : "inactive"}`}>
            <i />{Number(displayStaff.aktif) === 1 ? "Aktif" : "Nonaktif"}
          </span>
          <button type="button" className="sd-icon-button" onClick={onClose} aria-label="Tutup detail Staff">
            <X size={17} />
          </button>
        </div>

        <div className="team-detail-toolbar">
          {showPlanPicker ? (
            <div className="team-plan-picker">
              <label>
                <span>Rencana disetujui</span>
                <select
                  value={planId}
                  onChange={(event) => setPlanId(event.target.value)}
                  disabled={!plansAvailable}
                >
                  <option value="">Pilih rencana</option>
                  {readyPlans.map((plan) => (
                    <option key={plan.id} value={plan.id}>
                      {plan.rencana || plan.judul}
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" className="team-action-primary" onClick={assignSelectedPlan} disabled={!selectedPlan || !canAssign}>
                Lanjutkan
              </button>
              <button type="button" className="team-action-secondary" onClick={() => setShowPlanPicker(false)}>
                Batal
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="team-action-primary"
              onClick={() => {
                setPlanId("");
                setShowPlanPicker(true);
              }}
              disabled={!canAssign || !plansAvailable}
              title={!canAssign ? "Penugasan hanya tersedia untuk Staff aktif." : !plansAvailable ? "Belum ada rencana yang disetujui." : ""}
            >
              <BriefcaseBusiness size={15} /> Tugaskan Pekerjaan
            </button>
          )}
        </div>

        {!canAssign && <p className="team-detail-notice">Staff nonaktif tidak dapat menerima penugasan baru.</p>}
        {canAssign && !plansAvailable && <p className="team-detail-notice">Belum ada rencana disetujui yang dapat dijadikan dasar pekerjaan.</p>}

        <div className="team-detail-content">
          {loading ? (
            <div className="team-detail-state">Memuat pekerjaan dan riwayat progres Staff...</div>
          ) : error ? (
            <div className="team-detail-state team-detail-state-error" role="alert">
              <p>{error}</p>
              <button type="button" className="team-action-secondary" onClick={() => setRetry((current) => current + 1)}>
                Coba lagi
              </button>
            </div>
          ) : section === "summary" ? (
            <>
              <section className="team-detail-stats" aria-label="Statistik pekerjaan Staff">
                <article><span><BriefcaseBusiness size={16} />Total Pekerjaan</span><strong>{formatCount(statistics.total)}</strong></article>
                <article><span><Activity size={16} />Pekerjaan Aktif</span><strong>{formatCount(statistics.active)}</strong></article>
                <article><span><AlertTriangle size={16} />Pekerjaan Terlambat</span><strong>{formatCount(statistics.overdue)}</strong></article>
                <article><span><CheckCircle2 size={16} />Progres Rata-rata</span><strong>{formatCount(statistics.averageProgress)}%</strong></article>
              </section>
              <section className="team-detail-section">
                <div className="team-detail-section-heading">
                  <div><h3>Pekerjaan yang Ditangani</h3><p>Daftar pekerjaan yang ditugaskan kepada Staff ini.</p></div>
                  <button type="button" className="team-link-button" onClick={() => setSection("tasks")}>Lihat semua</button>
                </div>
                <TaskTable tasks={tasks.slice(0, 5)} onOpenTask={onOpenTask} />
              </section>
              <section className="team-detail-section">
                <div className="team-detail-section-heading">
                  <div><h3>Riwayat Progres Terbaru</h3><p>Laporan progres terbaru dari pekerjaan Staff.</p></div>
                  <button type="button" className="team-link-button" onClick={() => setSection("history")}>Lihat riwayat</button>
                </div>
                <ProgressHistory history={history.slice(0, 3)} onOpenTask={onOpenTask} />
              </section>
            </>
          ) : section === "tasks" ? (
            <section className="team-detail-section">
              <div className="team-detail-section-heading">
                <div><h3>Pekerjaan yang Ditangani</h3><p>{formatCount(filteredTasks.length)} pekerjaan ditampilkan.</p></div>
                <div className="team-detail-section-actions">
                  <label className="team-task-filter">
                    <span>Status</span>
                    <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                      <option value="">Semua Status</option>
                      {[...new Set(tasks.map((task) => task.status).filter(Boolean))].map((status) => (
                        <option key={status} value={status}>{statusLabel(status)}</option>
                      ))}
                    </select>
                  </label>
                  <button type="button" className="team-link-button" onClick={() => setSection("summary")}>Kembali ke ringkasan</button>
                </div>
              </div>
              <TaskTable tasks={filteredTasks} onOpenTask={onOpenTask} />
            </section>
          ) : (
            <section className="team-detail-section">
              <div className="team-detail-section-heading">
                <div><h3>Riwayat Progres</h3><p>Menampilkan seluruh {formatCount(history.length)} laporan progres Staff.</p></div>
                <button type="button" className="team-link-button" onClick={() => setSection("summary")}>Kembali ke ringkasan</button>
              </div>
              <ProgressHistory history={history} onOpenTask={onOpenTask} />
            </section>
          )}
        </div>
      </section>
    </div>
  );
}

function TaskTable({ tasks, onOpenTask }) {
  if (!tasks.length) {
    return <div className="team-detail-empty">Belum ada pekerjaan yang ditugaskan kepada Staff ini.</div>;
  }
  return (
    <div className="team-detail-table-wrap">
      <table className="team-detail-table">
        <thead>
          <tr><th>No.</th><th>Nama Pekerjaan</th><th>Prioritas</th><th>Tanggal Mulai</th><th>Deadline</th><th>Progres</th><th>Status</th><th>Aksi</th></tr>
        </thead>
        <tbody>
          {tasks.map((task, index) => {
            const progress = Math.min(
              100,
              Math.max(0, Number(task.progres_terbaru ?? task.progres_terakhir ?? 0))
            );
            return (
              <tr key={task.id}>
                <td>{formatCount(index + 1)}</td>
                <td><div className="team-task-name"><strong>{task.nama_pekerjaan}</strong><small>{task.kode || "Kode belum tersedia"}</small></div></td>
                <td>{task.prioritas || "-"}</td>
                <td>{formatDate(task.tgl_mulai)}</td>
                <td>{formatDate(task.deadline)}</td>
                <td>
                  <div className="team-task-progress">
                    <div className="team-task-progress-track" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${progress}%` }} /></div>
                    <strong>{formatCount(progress)}%</strong>
                  </div>
                  {task.status_verifikasi_terbaru && (
                    <small className="team-task-verification">{verificationLabel(task.status_verifikasi_terbaru)}</small>
                  )}
                </td>
                <td><span className={`team-task-status ${statusClass(task.status)}`}>{statusLabel(task.status)}</span></td>
                <td><button type="button" className="team-link-button" onClick={() => onOpenTask?.(task)}>Detail</button></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ProgressHistory({ history, onOpenTask }) {
  if (!history.length) {
    return <div className="team-detail-empty">Belum ada laporan progres dari Staff ini.</div>;
  }
  return (
    <div className="team-progress-history">
      {history.map((item) => (
        <article key={item.id}>
          <div className="team-history-icon"><CalendarDays size={16} /></div>
          <div className="team-history-body">
            <div className="team-history-heading">
              <strong>{item.nama_pekerjaan || "Pekerjaan"}</strong>
              <span>{formatDate(item.tanggal_update || item.created_at)}</span>
            </div>
            <p>{item.catatan || "Staff tidak menyertakan deskripsi aktivitas."}</p>
            <div className="team-history-meta">
              <span className="team-history-progress">{formatCount(item.nilai_progres)}% progres dilaporkan</span>
              <span className={`team-verification-status ${statusClass(item.status_verifikasi)}`}>
                {item.status_verifikasi === "menunggu" && <Clock3 size={12} />}
                {verificationLabel(item.status_verifikasi)}
              </span>
              {item.diverifikasi_oleh && <span>Oleh {item.diverifikasi_oleh}</span>}
              <button type="button" className="team-link-button" onClick={() => onOpenTask?.({ id: item.pekerjaan_id, nama_pekerjaan: item.nama_pekerjaan, kode: item.kode_pekerjaan })}>
                Detail pekerjaan
              </button>
            </div>
            {item.catatan_verifikasi && <small className="team-history-review-note">Catatan Supervisor: {item.catatan_verifikasi}</small>}
          </div>
        </article>
      ))}
    </div>
  );
}
