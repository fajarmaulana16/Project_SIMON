import {
  AlertTriangle,
  BriefcaseBusiness,
  ChartColumn,
  CheckCircle2,
  ChevronRight,
  Clock3,
  RefreshCw,
} from "lucide-react";
import {
  formatStaffCount,
  formatStaffDate,
  staffStatusLabel,
  staffIsOverdue,
  staffVerificationLabel,
  staffCanSubmit,
} from "../../../utils/staff/staffFormatters";
import "./DashboardStaff.css";

export default function DashboardStaff({
  session,
  dashboard,
  loading,
  error,
  onTasks,
  onUpdate,
  onNotifications,
  onHistory,
}) {
  const tasks = dashboard.tasks || [];
  const summary = dashboard.summary || {};
  const userName = session?.user?.nama || "Staff";
  const activeTasks = tasks.filter((task) => !["selesai", "dibatalkan"].includes(task.status));
  const runningTasks = activeTasks.filter((task) => task.status === "berjalan").length;
  const waitingTasks = activeTasks.filter((task) => task.status_verifikasi_terbaru === "menunggu").length;
  const returnedTasks = activeTasks.filter((task) => task.status_verifikasi_terbaru === "dikembalikan").length;
  const cards = [
    ["Aktif", activeTasks.length, BriefcaseBusiness],
    ["Sedang Berjalan", runningTasks, RefreshCw],
    ["Menunggu Verifikasi", waitingTasks, Clock3],
    ["Perlu Perbaikan", returnedTasks, AlertTriangle],
  ];
  const returnedTask = activeTasks.find((task) => task.status_verifikasi_terbaru === "dikembalikan");
  const priorityTasks = [...activeTasks]
    .filter(staffCanSubmit)
    .sort((a, b) => {
      const overdueDiff = Number(staffIsOverdue(b)) - Number(staffIsOverdue(a));
      if (overdueDiff) return overdueDiff;
      return String(a.deadline || "9999").localeCompare(String(b.deadline || "9999"));
    })
    .slice(0, 4);

  return (
    <section className="staff-module-page staff-dashboard-page">
      {error && <div className="staff-module-error" role="alert">{error}</div>}

      <section className="staff-hero staff-dashboard-hero">
        <div className="staff-hero-copy">
          <span className="staff-eyebrow">RUANG KERJA STAFF</span>
          <h2>Halo, {userName}. Fokuskan pekerjaan Anda hari ini.</h2>
          <p>Pantau pekerjaan, perbarui progres, dan selesaikan tugas sesuai tenggat waktu.</p>
          <button type="button" onClick={onTasks}>
            Lihat Pekerjaan Saya <ChevronRight size={16} />
          </button>
        </div>
        <div className="staff-hero-art" aria-hidden="true">
          <div className="staff-art-circle"><BriefcaseBusiness size={30} /></div>
          <div className="staff-art-card">
            <span><ChartColumn size={14} /> Pekerjaan aktif</span>
            <strong>{loading ? "—" : formatStaffCount(activeTasks.length)}</strong>
          </div>
        </div>
      </section>

      <div className="staff-module-stats">
        {cards.map(([label, count, Icon]) => (
          <article className="staff-module-stat" key={label}>
            <span className="staff-module-stat-icon"><Icon size={19} /></span>
            <div><span>{label}</span><strong>{loading ? "—" : formatStaffCount(count)}</strong></div>
          </article>
        ))}
      </div>

      <section className="staff-dashboard-priorities">
        <header className="staff-module-panel-heading">
          <div><h2>Pekerjaan Perlu Perhatian</h2><p>Diurutkan berdasarkan keterlambatan dan tenggat terdekat.</p></div>
          <button type="button" className="staff-module-link" onClick={onTasks}>Lihat Semua Pekerjaan <ChevronRight size={14} /></button>
        </header>
        {loading ? (
          <div className="staff-module-loading">Memuat pekerjaan...</div>
        ) : priorityTasks.length === 0 ? (
          <div className="staff-module-empty">Tidak ada pekerjaan aktif yang memerlukan tindakan saat ini.</div>
        ) : (
          <div className="staff-dashboard-priority-list">
            {priorityTasks.map((task) => {
              const progress = Math.min(100, Math.max(0, Number(task.progres_terverifikasi) || 0));
              const overdue = staffIsOverdue(task);
              return (
                <article key={task.id}>
                  <div>
                    <small>{task.kode || "Kode belum tersedia"}</small>
                    <h3>{task.nama_pekerjaan}</h3>
                    <span>{overdue ? "Terlambat" : `Deadline ${formatStaffDate(task.deadline)}`} · {staffStatusLabel(task.status)}</span>
                  </div>
                  <div className="staff-dashboard-progress">
                    <strong>{progress}%</strong>
                    <div className="staff-module-progress-track"><span style={{ width: `${progress}%` }} /></div>
                    <small>{staffVerificationLabel(task.status_verifikasi_terbaru)}</small>
                  </div>
                  <button type="button" className="staff-module-button" onClick={() => onUpdate(task.id)} disabled={!staffCanSubmit(task)}>
                    Update Progres
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <div className="staff-dashboard-bottom">
        <section className="staff-module-card" role="button" tabIndex={0} onClick={onHistory}>
          <span className="staff-dashboard-follow-icon is-warning"><AlertTriangle size={18} /></span>
          <div><small>PERLU DIPERBAIKI</small><strong>{formatStaffCount(returnedTasks)} laporan dikembalikan</strong></div>
          <ChevronRight size={17} />
        </section>
        <section className="staff-module-card" role="button" tabIndex={0} onClick={onHistory}>
          <span className="staff-dashboard-follow-icon"><Clock3 size={18} /></span>
          <div><small>MENUNGGU SUPERVISOR</small><strong>{formatStaffCount(waitingTasks)} laporan menunggu</strong></div>
          <ChevronRight size={17} />
        </section>
        <section className="staff-module-card" role="button" tabIndex={0} onClick={onNotifications}>
          <span className="staff-dashboard-follow-icon is-success"><CheckCircle2 size={18} /></span>
          <div><small>NOTIFIKASI TERBARU</small><strong>{formatStaffCount(dashboard.notifications?.length || 0)} pemberitahuan</strong></div>
          <ChevronRight size={17} />
        </section>
      </div>

      {returnedTask && (
        <section className="staff-dashboard-activity">
          <h2>Aktivitas yang Memerlukan Tindak Lanjut</h2>
          <article>
            <AlertTriangle size={16} />
            <div><strong>{returnedTask.nama_pekerjaan}</strong><span>Laporan perlu diperbaiki oleh Supervisor.</span></div>
            <button type="button" className="staff-module-link" onClick={() => onUpdate(returnedTask.id)}>Perbaiki</button>
          </article>
        </section>
      )}
      <div className="staff-dashboard-weekly">
        <span>Minggu ini</span>
        <strong>{formatStaffCount(summary.progres_disetujui_minggu_ini)} disetujui</strong>
        <small>dari {formatStaffCount(summary.progres_minggu_ini)} laporan dikirim</small>
      </div>
    </section>
  );
}
