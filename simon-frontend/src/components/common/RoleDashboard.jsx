import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  ChartColumn,
  ChevronRight,
  Clock3,
  FileText,
  LayoutDashboard,
  Menu,
  Search,
  Star,
  X,
} from "lucide-react";
import "./Dashboard.css";
import UnifiedSidebar from "../layouts/UnifiedSidebar";

const API_URL =
  import.meta.env.VITE_API_URL || "http://localhost:3001/api";

const stats = [
  { key: "menunggu_evaluasi", label: "ANTREAN EVALUASI", hint: "Siap untuk dievaluasi", Icon: Clock3, tone: "orange" },
  { key: "total_evaluasi", label: "EVALUASI SELESAI", hint: "Evaluasi yang Anda catat", Icon: CheckCircle2, tone: "teal" },
  { key: "rata_skor", label: "RATA-RATA SKOR", hint: "Dari seluruh evaluasi Anda", Icon: Star, tone: "violet", decimal: true },
  { key: "evaluasi_terlambat", label: "LEWAT TENGGAT", hint: "Antrean evaluasi melewati tenggat", Icon: AlertTriangle, tone: "blue" },
];

const emptyDashboard = {
  summary: {},
  queue: [],
  evaluations: [],
  notifications: [],
};

const todayLabel = new Date().toLocaleDateString("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

async function fetchDashboard(token) {
  const response = await fetch(`${API_URL}/evaluator/dashboard`, {
    headers: { Authorization: `Bearer ${token || ""}` },
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Gagal memuat dashboard evaluator.");
  }
  return {
    ...emptyDashboard,
    ...data,
    summary: data.summary || {},
    queue: data.queue || [],
    evaluations: data.evaluations || [],
    notifications: data.notifications || [],
  };
}

function formatCount(value, decimal = false) {
  return Number(value || 0).toLocaleString("id-ID", {
    minimumFractionDigits: decimal ? 2 : 0,
    maximumFractionDigits: decimal ? 2 : 0,
  });
}

function formatDate(value) {
  if (!value) return "-";
  const date = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00`)
    : new Date(value);
  return Number.isNaN(date.getTime())
    ? "-"
    : date.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
}

function statusLabel(status) {
  return {
    belum_dimulai: "Belum dimulai",
    berjalan: "Berjalan",
    tertunda: "Tertunda",
    menunggu_evaluasi: "Menunggu evaluasi",
    selesai: "Selesai",
    dibatalkan: "Dibatalkan",
  }[status] || status || "Belum ditentukan";
}

function initials(name) {
  return String(name || "SIMON")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();
}

function matchesQuery(item, query) {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return true;
  return Object.values(item).some((value) =>
    String(value ?? "").toLowerCase().includes(normalizedQuery)
  );
}

export function DashboardForRole({ session, onLogout }) {
  const [dashboard, setDashboard] = useState(emptyDashboard);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("dashboard");
  const userName = session?.user?.nama || "Evaluator";
  const summary = dashboard.summary;

  async function loadDashboard() {
    setLoading(true);
    setError("");
    try {
      setDashboard(await fetchDashboard(session?.token));
    } catch (requestError) {
      setError(
        requestError instanceof TypeError
          ? "Tidak dapat terhubung ke backend. Pastikan server berjalan."
          : requestError.message || "Gagal memuat dashboard evaluator."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetchDashboard(session?.token)
      .then((data) => {
        if (active) setDashboard(data);
      })
      .catch((requestError) => {
        if (!active) return;
        setError(
          requestError instanceof TypeError
            ? "Tidak dapat terhubung ke backend. Pastikan server berjalan."
            : requestError.message || "Gagal memuat dashboard evaluator."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [session?.token]);

  const filteredTasks = useMemo(
    () => dashboard.queue.filter((task) => matchesQuery(task, query)),
    [dashboard.queue, query]
  );
  const filteredEvaluations = useMemo(
    () => dashboard.evaluations.filter((evaluation) => matchesQuery(evaluation, query)),
    [dashboard.evaluations, query]
  );

  function goToSection(section) {
    setActiveSection(section);
    setSidebarOpen(false);
    document.getElementById(section)?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  return (
    <div className="staff-dashboard role-dashboard">
      <UnifiedSidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        roleLabel="Evaluator"
        userName={userName}
        onLogout={onLogout}
        menuItems={[
          { key: "dashboard", label: "Dashboard Evaluator", Icon: LayoutDashboard, active: activeSection === "dashboard", onClick: () => goToSection("dashboard") },
          { key: "tasks", label: "Antrean Evaluasi", Icon: BriefcaseBusiness, active: activeSection === "tasks", onClick: () => goToSection("tasks") },
          { key: "evaluations", label: "Riwayat Evaluasi", Icon: Star, active: activeSection === "evaluations", count: dashboard.evaluations.length, onClick: () => goToSection("evaluations") },
        ]}
      />

      <main className="staff-main" id="dashboard">
        <header className="staff-topbar">
          <div className="staff-top-left">
            <button
              className="staff-icon-button staff-mobile-menu"
              type="button"
              aria-label="Buka navigasi"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={19} />
            </button>
            <label className="staff-search">
              <Search size={17} />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari pekerjaan atau kode..."
                aria-label="Cari dashboard"
              />
              {query && (
                <button type="button" onClick={() => setQuery("")} aria-label="Hapus pencarian">
                  <X size={15} />
                </button>
              )}
            </label>
          </div>
          <div className="staff-top-actions">
            <span className="staff-date"><CalendarDays size={16} /> {todayLabel}</span>
            <button
              className="staff-icon-button"
              type="button"
              title="Lihat notifikasi"
              onClick={() => goToSection("notifications")}
              aria-label="Lihat notifikasi"
            >
              <Bell size={18} />
            </button>
            <div className="staff-top-user">
              <div className="staff-avatar">{initials(userName)}</div>
              <div><strong>{userName}</strong><span>EVALUATOR</span></div>
            </div>
          </div>
        </header>

        <div className="staff-content">
          <div className="staff-page-title">
            <h1>Dashboard Evaluator</h1>
            <p>Ringkasan pekerjaan dan aktivitas SIMON sesuai peran Anda</p>
          </div>

          {error && (
            <div className="staff-error" role="alert">
              <div><strong>Dashboard belum dapat dimuat</strong><span>{error}</span></div>
              <button type="button" onClick={loadDashboard}>Coba lagi</button>
            </div>
          )}

          <section className="staff-hero">
            <div className="staff-hero-copy">
              <span className="staff-eyebrow">RUANG KERJA EVALUATOR</span>
              <h2>Halo, {userName}. Siap melakukan evaluasi?</h2>
              <p>Tinjau antrean pekerjaan dan pantau hasil evaluasi yang telah Anda catat.</p>
              <button type="button" onClick={() => goToSection("tasks")}>
                Lihat antrean evaluasi <ChevronRight size={16} />
              </button>
            </div>
            <div className="staff-hero-art" aria-hidden="true">
              <div className="staff-art-circle"><Star size={34} /></div>
              <div className="staff-art-card">
                <span><ChartColumn size={14} /> Antrean evaluasi</span>
                <strong>{loading ? "—" : formatCount(summary.menunggu_evaluasi)}</strong>
              </div>
            </div>
          </section>

          <section className="staff-stats">
            {stats.map(({ key, label, hint, Icon, tone, decimal }) => (
              <article className="staff-stat" key={key}>
                <div className={`staff-stat-icon staff-tone-${tone}`}><Icon size={20} /></div>
                <span className="staff-stat-label">{label}</span>
                <strong>{loading ? "—" : formatCount(summary[key], decimal)}</strong>
                <small>{hint}</small>
              </article>
            ))}
          </section>

          <div className="staff-panels">
            <section className="staff-panel staff-task-panel" id="tasks">
              <div className="staff-panel-heading">
                <div>
                  <h2>Antrean Evaluasi</h2>
                  <p>Pekerjaan siap evaluasi berdasarkan status pekerjaan</p>
                </div>
                <span>{formatCount(summary.menunggu_evaluasi)} pekerjaan</span>
              </div>
              <div className="staff-task-toolbar">
                <div className="staff-filter-tabs" role="group" aria-label="Filter pekerjaan">
                  <button type="button" className="active">Semua antrean</button>
                </div>
              </div>
              <div className="staff-task-list">
                {loading ? (
                  <div className="staff-empty">Memuat pekerjaan...</div>
                ) : filteredTasks.length === 0 ? (
                  <div className="staff-empty">
                    {dashboard.queue.length === 0
                      ? "Belum ada pekerjaan yang menunggu evaluasi."
                      : "Tidak ada pekerjaan yang cocok dengan pencarian."}
                  </div>
                ) : filteredTasks.map((task) => {
                  const progress = Math.min(100, Math.max(
                    0,
                    Number(task.progres_terbaru ?? task.progres_terakhir ?? task.progres_terverifikasi ?? 0)
                  ));
                  return (
                    <article className="staff-task-row" key={task.id}>
                      <div className="staff-task-mark"><FileText size={17} /></div>
                      <div className="staff-task-info">
                        <div className="staff-task-meta">
                          <span>{task.kode}</span>
                          {task.jenis_pekerjaan && <span>{task.jenis_pekerjaan}</span>}
                          {task.prioritas && <span>{task.prioritas}</span>}
                        </div>
                        <h3>{task.nama_pekerjaan}</h3>
                        <p>{task.staff_nama ? `Staff: ${task.staff_nama}` : "Staff belum tersedia"}</p>
                        <div className="staff-task-deadline">
                          <CalendarDays size={13} />
                          Tenggat {formatDate(task.deadline)}
                          {task.divisi && <span> · {task.divisi}</span>}
                        </div>
                      </div>
                      <div className="staff-task-progress">
                        <div className="staff-progress-numbers">
                          <strong>{progress}%</strong>
                          <span>{statusLabel(task.status)}</span>
                        </div>
                        <div
                          className="staff-progress-track"
                          role="progressbar"
                          aria-valuenow={progress}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label={`Progres ${task.nama_pekerjaan}`}
                        >
                          <div style={{ width: `${progress}%` }} />
                        </div>
                        <small>Terverifikasi {Number(task.progres_terverifikasi) || 0}%</small>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            <section className="staff-panel staff-activity-panel" id="evaluations">
              <div className="staff-panel-heading">
                <div><h2>Riwayat Evaluasi</h2><p>Evaluasi yang telah Anda catat</p></div>
                <Star size={18} />
              </div>
              <div className="staff-evaluation-list">
                {loading ? (
                  <div className="staff-empty">Memuat riwayat evaluasi...</div>
                ) : filteredEvaluations.length === 0 ? (
                  <div className="staff-empty">
                    {dashboard.evaluations.length === 0
                      ? "Belum ada evaluasi yang tercatat atas nama Anda."
                      : "Tidak ada hasil evaluasi yang cocok dengan pencarian."}
                  </div>
                ) : filteredEvaluations.map((evaluation) => (
                  <article className="staff-evaluation-row" key={evaluation.id}>
                    <div className="staff-evaluation-score">
                      <strong>{formatCount(evaluation.skor_akhir, true)}</strong>
                      <span>SKOR</span>
                    </div>
                    <div className="staff-evaluation-copy">
                      <div className="staff-task-meta">
                        <span>{evaluation.kode_pekerjaan}</span>
                      </div>
                      <h3>{evaluation.nama_pekerjaan}</h3>
                      <p>{evaluation.staff_nama || "Staff belum tersedia"}</p>
                      <small>
                        Evaluasi ke-{evaluation.evaluasi_ke} · {formatDate(evaluation.tgl_evaluasi)}
                        {Number(evaluation.jumlah_kriteria) > 0
                          ? ` · ${evaluation.jumlah_kriteria} kriteria`
                          : ""}
                      </small>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            <section className="staff-panel staff-activity-panel role-notifications-panel" id="notifications">
              <div className="staff-panel-heading">
                <div><h2>Notifikasi Terbaru</h2><p>Informasi terkait pekerjaan Anda</p></div>
                <Bell size={18} />
              </div>
              <div className="staff-notification-list">
                {loading ? (
                  <div className="staff-empty">Memuat notifikasi...</div>
                ) : dashboard.notifications.length === 0 ? (
                  <div className="staff-empty">Belum ada notifikasi.</div>
                ) : dashboard.notifications.map((item) => (
                  <article className="staff-notification" key={item.id}>
                    <div className={`staff-notification-icon ${item.dibaca_at ? "" : "unread"}`}>
                      {item.tipe === "lewat_deadline" || item.tipe === "mendekati_deadline"
                        ? <AlertTriangle size={16} />
                        : item.tipe === "perlu_verifikasi"
                          ? <CheckCircle2 size={16} />
                          : <Bell size={16} />}
                    </div>
                    <div className="staff-notification-copy">
                      <strong>{item.pesan}</strong>
                      {item.nama_pekerjaan && (
                        <span>
                          {item.kode_pekerjaan ? `${item.kode_pekerjaan} · ` : ""}
                          {item.nama_pekerjaan}
                        </span>
                      )}
                      {item.judul_rencana && <span>Rencana: {item.judul_rencana}</span>}
                      <small>{formatDate(item.created_at)}</small>
                    </div>
                    {!item.dibaca_at && <i aria-label="Belum dibaca" />}
                  </article>
                ))}
              </div>
            </section>
          </div>

          <footer className="staff-footer">
            SIMON · Sistem Informasi Monitoring <span>•</span> Dashboard Evaluator
          </footer>
        </div>
      </main>
    </div>
  );
}
