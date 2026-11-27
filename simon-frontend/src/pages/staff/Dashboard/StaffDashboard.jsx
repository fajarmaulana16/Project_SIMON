import { useEffect, useState } from "react";
import {
  Activity,
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  History,
  LayoutDashboard,
  Menu,
  Search,
  X,
} from "lucide-react";
import "../../../components/common/Dashboard.css";
import "./StaffModules.css";
import UnifiedSidebar from "../../../components/layouts/UnifiedSidebar";
import { fetchStaffDashboard } from "../../../services/staff/staffApi";
import DashboardStaff from "../DashboardStaff/DashboardStaff";
import PekerjaanSaya from "../PekerjaanSaya/PekerjaanSaya";
import UpdateProgres from "../UpdateProgres/UpdateProgres";
import NotifikasiStaff from "../NotifikasiStaff/NotifikasiStaff";
import RiwayatProgres from "../RiwayatProgres/RiwayatProgres";

export default function StaffDashboard({ session, onLogout }) {
  const [activeSection, setActiveSection] = useState("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dashboard, setDashboard] = useState({
    summary: {},
    tasks: [],
    notifications: [],
    progressHistory: [],
    stages: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [progressTaskId, setProgressTaskId] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [query, setQuery] = useState("");
  const [todayLabel] = useState(() => new Date().toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }));
  const userName = session?.user?.nama || "Staff";
  const pageDetails = {
    dashboard: ["Dashboard Staff", "Ringkasan operasional dan aktivitas terbaru SIMON"],
    tasks: ["Pekerjaan Saya", "Daftar pekerjaan yang ditugaskan kepada Anda"],
    "update-progress": ["Update Progres", "Laporkan perkembangan pekerjaan untuk verifikasi Supervisor"],
    notifications: ["Notifikasi", "Informasi dan tindak lanjut terkait pekerjaan Anda"],
    "progress-history": ["Riwayat Progres", "Riwayat laporan progres dan hasil verifikasi"],
  };
  const [pageTitle, pageDescription] = pageDetails[activeSection];

  useEffect(() => {
    let active = true;
    fetchStaffDashboard(session?.token)
      .then((data) => {
        if (!active) return;
        setDashboard({
          summary: data.summary || {},
          tasks: data.tasks || [],
          notifications: data.notifications || [],
          progressHistory: data.progressHistory || [],
          stages: data.stages || [],
        });
      })
      .catch((requestError) => {
        if (!active) return;
        setError(requestError instanceof TypeError
          ? "Tidak dapat terhubung ke backend. Pastikan server berjalan."
          : requestError.message || "Gagal memuat dashboard Staff.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [session?.token, refreshKey]);

  function goToSection(section, taskId = null) {
    setActiveSection(section);
    setSidebarOpen(false);
    if (taskId) setProgressTaskId(taskId);
  }

  function openProgressHistory() {
    goToSection("progress-history");
  }

  function reloadDashboard() {
    setLoading(true);
    setError("");
    setRefreshKey((value) => value + 1);
  }

  const unreadCount = dashboard.notifications.filter((item) => !item.dibaca_at).length;
  const activeTaskCount = dashboard.tasks.filter((task) =>
    !["selesai", "dibatalkan"].includes(task.status)
  ).length;

  const pageContent = activeSection === "tasks" ? (
    <PekerjaanSaya
      token={session?.token}
      dashboard={dashboard}
      loading={loading}
      error={error}
      onReload={reloadDashboard}
      onUpdate={(taskId) => goToSection("update-progress", taskId)}
      onHistory={() => openProgressHistory()}
    />
  ) : activeSection === "update-progress" ? (
    <UpdateProgres
      key={progressTaskId || "none"}
      token={session?.token}
      dashboard={dashboard}
      loading={loading}
      error={error}
      taskId={progressTaskId}
      userId={session?.user?.id || session?.user?.email}
      userName={userName}
      onReload={reloadDashboard}
      onBack={() => goToSection("tasks")}
      onHistory={openProgressHistory}
      onSubmitted={openProgressHistory}
    />
  ) : activeSection === "notifications" ? (
    <NotifikasiStaff
      notifications={dashboard.notifications}
      loading={loading}
      error={error}
      onReload={reloadDashboard}
    />
  ) : activeSection === "progress-history" ? (
    <RiwayatProgres
      token={session?.token}
      onReload={reloadDashboard}
    />
  ) : (
    <DashboardStaff
      session={session}
      dashboard={dashboard}
      loading={loading}
      error={error}
      onTasks={() => goToSection("tasks")}
      onUpdate={(taskId) => goToSection("update-progress", taskId)}
      onNotifications={() => goToSection("notifications")}
      onHistory={() => openProgressHistory()}
    />
  );

  return (
    <div className="staff-dashboard">
      <UnifiedSidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        roleLabel="Staff"
        userName={userName}
        onLogout={onLogout}
        menuItems={[
          { key: "dashboard", label: "Dashboard Staff", Icon: LayoutDashboard, active: activeSection === "dashboard", onClick: () => goToSection("dashboard") },
          { key: "tasks", label: "Pekerjaan Saya", Icon: BriefcaseBusiness, active: activeSection === "tasks", count: activeTaskCount, onClick: () => goToSection("tasks") },
          { key: "update-progress", label: "Update Progres", Icon: Activity, active: activeSection === "update-progress", onClick: () => goToSection("update-progress", dashboard.tasks.find((task) => task.status_verifikasi_terbaru !== "menunggu" && !["menunggu_evaluasi", "selesai", "dibatalkan"].includes(task.status))?.id || null) },
          { key: "notifications", label: "Notifikasi", Icon: Bell, active: activeSection === "notifications", count: unreadCount, onClick: () => goToSection("notifications") },
          { key: "progress-history", label: "Riwayat Progres", Icon: History, active: activeSection === "progress-history", onClick: () => goToSection("progress-history") },
        ]}
      />
      <main className="staff-main">
        <header className="staff-topbar">
          <div className="staff-top-left">
            <button type="button" className="staff-icon-button staff-mobile-menu" onClick={() => setSidebarOpen(true)} aria-label="Buka navigasi">
              <Menu size={19} />
            </button>
            <label className="staff-search">
              <Search size={17} />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={`Cari di ${pageTitle.toLowerCase()}...`}
                aria-label={`Cari ${pageTitle}`}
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
            <button type="button" className="staff-icon-button" title="Lihat notifikasi" onClick={() => goToSection("notifications")} aria-label="Lihat notifikasi">
              <Bell size={18} />
            </button>
            <div className="staff-top-user">
              <div className="staff-avatar">{String(userName).trim().charAt(0).toUpperCase()}</div>
              <div><strong>{userName}</strong><span>STAFF</span></div>
            </div>
          </div>
        </header>
        <div className="staff-content staff-modular-content">
          <div className="staff-page-title">
            <h1>{pageTitle}</h1>
            <p>{pageDescription}</p>
          </div>
          {pageContent}
          <footer className="staff-footer">
            SIMON · Sistem Informasi Monitoring <span>•</span> {pageTitle}
          </footer>
        </div>
      </main>
    </div>
  );
}
