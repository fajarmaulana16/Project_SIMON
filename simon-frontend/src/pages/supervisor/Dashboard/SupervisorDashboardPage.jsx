import {
  AlertTriangle,
  Bell,
  BriefcaseBusiness,
  CheckCircle2,
  ChartColumn,
  ChevronRight,
} from "lucide-react";
import {
  formatCount,
  formatDate,
  statusLabel,
} from "../../../utils/supervisorFormatters";
import "./SupervisorDashboardPage.css";

export default function SupervisorDashboardPage({
  config,
  loading,
  summary,
  userName,
  runningTasks,
  pendingPlans,
  staffProgress,
  notifications,
  onNavigate,
  onReadNotification,
  onOpenPlan,
}) {
  return (
    <div className="planner-module-view supervisor-module-view supervisor-module-dashboard">
      <section className="planner-hero supervisor-welcome-banner">
        <div className="planner-hero-copy">
          <span className="planner-eyebrow">RUANG KERJA {config.title.toUpperCase()}</span>
          <h2>Halo, {userName}. Pantau pekerjaan tim Anda.</h2>
          <p>Tinjau progres, rencana masuk, dan tenggat pekerjaan dalam satu tampilan.</p>
          <button type="button" onClick={() => onNavigate("tasks")}>
            Lihat Pekerjaan Tim <ChevronRight size={15} />
          </button>
          <button type="button" onClick={() => onNavigate("incoming-plans")}>
            Tinjau Rencana Masuk <ChevronRight size={15} />
          </button>
        </div>
        <div className="planner-hero-art" aria-hidden="true">
          <div className="planner-art-circle"><BriefcaseBusiness size={30} /></div>
          <div className="planner-art-card">
            <span><ChartColumn size={14} /> Total pekerjaan</span>
            <strong>{loading ? "—" : formatCount(summary.total_pekerjaan)}</strong>
          </div>
        </div>
      </section>

      <section className="planner-stats supervisor-stats" aria-label="Statistik pekerjaan Supervisor">
        {config.stats.map(({ key, label, hint, Icon, tone }) => (
          <article className="planner-stat-card" key={key}>
            <div className={`planner-stat-icon stat-${tone}`}><Icon size={20} /></div>
            <p className="planner-stat-label">{label}</p>
            <strong>{loading ? "—" : formatCount(summary[key])}</strong>
            <span>{hint}</span>
          </article>
        ))}
      </section>

      <section className="planner-panel supervisor-dashboard-panel">
        <div className="planner-panel-heading">
          <div>
            <h2>Pekerjaan Tim yang Sedang Berjalan</h2>
            <p>Ringkasan pekerjaan aktif dalam pengawasan Anda</p>
          </div>
          <button type="button" className="planner-text-link" onClick={() => onNavigate("tasks")}>
            Semua pekerjaan <ChevronRight size={14} />
          </button>
        </div>
        {loading ? <div className="planner-empty">Memuat pekerjaan tim...</div>
          : runningTasks.length === 0 ? <div className="planner-empty">Belum ada pekerjaan berstatus berjalan.</div>
            : (
              <div className="planner-data-table-wrap">
                <table className="planner-data-table supervisor-summary-table">
                  <thead>
                    <tr>
                      <th>Pekerjaan</th>
                      <th>Staff</th>
                      <th>Tanggal Mulai</th>
                      <th>Deadline</th>
                      <th>Progres</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {runningTasks.map((task) => {
                      const progress = Math.min(100, Math.max(
                        0,
                        Number(task.progres_terbaru ?? task.progres_terverifikasi ?? 0)
                      ));
                      return (
                        <tr key={task.id}>
                          <td><strong>{task.nama_pekerjaan}</strong><small>{task.kode}</small></td>
                          <td>{task.staff_nama || "-"}</td>
                          <td>{formatDate(task.tgl_mulai)}</td>
                          <td>{formatDate(task.deadline)}</td>
                          <td>
                            <span className="supervisor-table-progress">
                              <b>{progress}%</b>
                              <i><span style={{ width: `${progress}%` }} /></i>
                            </span>
                          </td>
                          <td><span className={`planner-status status-${task.status}`}>{statusLabel(task.status)}</span></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
      </section>

      <section className="planner-panel supervisor-dashboard-panel">
        <div className="planner-panel-heading">
          <div>
            <h2>Rencana Masuk</h2>
            <p>Rencana yang menunggu pemeriksaan Supervisor</p>
          </div>
          <button type="button" className="planner-text-link" onClick={() => onNavigate("incoming-plans")}>
            Semua rencana <ChevronRight size={14} />
          </button>
        </div>
        {loading ? <div className="planner-empty">Memuat rencana masuk...</div>
          : pendingPlans.length === 0 ? <div className="planner-empty">Tidak ada rencana yang menunggu review.</div>
            : (
              <div className="planner-data-table-wrap">
                <table className="planner-data-table supervisor-summary-table">
                  <thead>
                    <tr>
                      <th>Judul Rencana</th>
                      <th>Planner</th>
                      <th>Divisi</th>
                      <th>Tanggal Pengajuan</th>
                      <th>Status</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendingPlans.map((plan) => (
                      <tr key={plan.id}>
                        <td><strong>{plan.judul}</strong><small>{plan.rencana || plan.jenis_pekerjaan}</small></td>
                        <td>{plan.planner_nama || "-"}</td>
                        <td>{plan.divisi_nama || "-"}</td>
                        <td>{formatDate(plan.tgl_dikirim)}</td>
                        <td><span className={`planner-status status-${plan.status}`}>{statusLabel(plan.status)}</span></td>
                        <td>
                          <button type="button" className="planner-text-link" onClick={() => onOpenPlan(plan)}>
                            Detail &amp; tinjau <ChevronRight size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
      </section>

      <section className="planner-panel supervisor-dashboard-panel">
        <div className="planner-panel-heading">
          <div>
            <h2>Ringkasan Progres Staff</h2>
            <p>Aktivitas pekerjaan dan laporan progres yang menunggu verifikasi</p>
          </div>
          <button type="button" className="planner-text-link" onClick={() => onNavigate("updates")}>
            Buka progres Staff <ChevronRight size={14} />
          </button>
        </div>
        {loading ? <div className="planner-empty">Memuat ringkasan Staff...</div>
          : staffProgress.length === 0 ? <div className="planner-empty">Belum ada Staff aktif yang terhubung ke akun Anda.</div>
            : (
              <div className="planner-data-table-wrap">
                <table className="planner-data-table supervisor-summary-table">
                  <thead>
                    <tr>
                      <th>Nama Staff</th>
                      <th>Pekerjaan Aktif</th>
                      <th>Sedang Berjalan</th>
                      <th>Menunggu Verifikasi</th>
                      <th>Terlambat</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {staffProgress.map((member) => (
                      <tr key={member.id}>
                        <td><strong>{member.nama}</strong><small>{member.divisi || "Divisi belum ditentukan"}</small></td>
                        <td>{formatCount(member.pekerjaan_aktif)}</td>
                        <td>{formatCount(member.pekerjaan_berjalan)}</td>
                        <td>{formatCount(member.menunggu_verifikasi)}</td>
                        <td>{formatCount(member.pekerjaan_terlambat)}</td>
                        <td>
                          <button type="button" className="planner-text-link" onClick={() => onNavigate("updates")}>
                            Lihat progres <ChevronRight size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
      </section>

      <section className="planner-panel supervisor-dashboard-panel">
        <div className="planner-panel-heading">
          <div><h2>Notifikasi Terbaru</h2><p>Informasi terkait pekerjaan dan rencana Anda</p></div>
          <Bell size={18} />
        </div>
        {loading ? <div className="planner-empty">Memuat notifikasi...</div>
          : notifications.length === 0 ? <div className="planner-empty">Belum ada notifikasi.</div>
            : (
              <div className="supervisor-notification-list">
                {notifications.map((item) => (
                  <article className="supervisor-notification-row" key={item.id}>
                    <div className="supervisor-notification-icon">
                      {item.tipe === "perlu_verifikasi" ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                    </div>
                    <div>
                      <strong>{item.pesan}</strong>
                      {item.nama_pekerjaan && <span>{item.kode_pekerjaan ? `${item.kode_pekerjaan} · ` : ""}{item.nama_pekerjaan}</span>}
                      {item.judul_rencana && <span>Rencana: {item.judul_rencana}</span>}
                      <small>{formatDate(item.created_at)}</small>
                    </div>
                    {!item.dibaca_at && (
                      <button type="button" className="planner-text-link" onClick={() => onReadNotification(item)}>
                        Tandai dibaca
                      </button>
                    )}
                  </article>
                ))}
              </div>
            )}
      </section>
    </div>
  );
}
