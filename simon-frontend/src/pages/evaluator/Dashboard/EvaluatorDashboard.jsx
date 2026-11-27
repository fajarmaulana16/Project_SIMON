import { useEffect, useState } from "react";
import {
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  LayoutDashboard,
  Menu,
  Search,
  Star,
  X,
} from "lucide-react";
import "../../../components/common/Dashboard.css";
import UnifiedSidebar from "../../../components/layouts/UnifiedSidebar";
import { fetchEvaluatorDashboard } from "../../../services/evaluator/evaluatorApi";
import EvaluatorDashboardPage from "./EvaluatorDashboardPage";
import AntreanEvaluasi from "../AntreanEvaluasi/AntreanEvaluasi";
import RiwayatEvaluasi from "../RiwayatEvaluasi/RiwayatEvaluasi";
import DetailEvaluasi from "../DetailEvaluasi/DetailEvaluasi";

export default function EvaluatorDashboard({ session, onLogout }) {
  const [dashboard, setDashboard] = useState({
    summary: {},
    queue: [],
    evaluations: [],
    notifications: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("dashboard");
  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [query, setQuery] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [todayLabel] = useState(() => new Date().toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }));
  const userName = session?.user?.nama || "Evaluator";

  useEffect(() => {
    let active = true;
    fetchEvaluatorDashboard(session?.token)
      .then((data) => {
        if (active) setDashboard(data);
      })
      .catch((requestError) => {
        if (active) setError(requestError instanceof TypeError
          ? "Tidak dapat terhubung ke backend. Pastikan server berjalan."
          : requestError.message || "Gagal memuat dashboard Evaluator.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [session?.token, refreshKey]);

  function reloadDashboard() {
    setLoading(true);
    setError("");
    setRefreshKey((value) => value + 1);
  }

  function goToSection(section) {
    setActiveSection(section);
    setSidebarOpen(false);
  }

  const pageTitle = activeSection === "tasks"
    ? "Antrean Evaluasi"
    : activeSection === "task-detail"
      ? "Detail Evaluasi"
      : activeSection === "evaluations"
        ? "Riwayat Evaluasi"
        : "Dashboard Evaluator";
  const pageDescription = activeSection === "tasks"
    ? "Daftar pekerjaan yang sudah diverifikasi dan ditugaskan kepada Anda"
    : activeSection === "task-detail"
      ? "Tinjau pekerjaan dan lakukan penilaian berdasarkan kriteria yang tersedia"
      : activeSection === "evaluations"
        ? "Riwayat evaluasi yang telah diselesaikan"
        : "Ringkasan pekerjaan dan aktivitas evaluasi Anda";
  const showGlobalSearch = activeSection === "dashboard";

  function startEvaluation(taskId) {
    setSelectedTaskId(taskId);
    goToSection("task-detail");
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
          { key: "tasks", label: "Antrean Evaluasi", Icon: BriefcaseBusiness, active: activeSection === "tasks" || activeSection === "task-detail", onClick: () => goToSection("tasks") },
          { key: "evaluations", label: "Riwayat Evaluasi", Icon: Star, active: activeSection === "evaluations", count: dashboard.evaluations.length, onClick: () => goToSection("evaluations") },
        ]}
      />
      <main className="staff-main">
        <header className="staff-topbar">
          <div className="staff-top-left">
            <button type="button" className="staff-icon-button staff-mobile-menu" onClick={() => setSidebarOpen(true)} aria-label="Buka navigasi">
              <Menu size={19} />
            </button>
            {showGlobalSearch && (
              <label className="staff-search">
                <Search size={17} />
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Cari di ${pageTitle.toLowerCase()}...`} aria-label={`Cari ${pageTitle}`} />
                {query && <button type="button" onClick={() => setQuery("")} aria-label="Hapus pencarian"><X size={15} /></button>}
              </label>
            )}
          </div>
          <div className="staff-top-actions">
            <span className="staff-date"><CalendarDays size={16} /> {todayLabel}</span>
            <button type="button" className="staff-icon-button" title="Notifikasi" onClick={() => goToSection("dashboard")} aria-label="Notifikasi">
              <Bell size={18} />
            </button>
            <div className="staff-top-user">
              <div className="staff-avatar">{String(userName).trim().charAt(0).toUpperCase()}</div>
              <div><strong>{userName}</strong><span>EVALUATOR</span></div>
            </div>
          </div>
        </header>
        <div className="staff-content">
          <div className="staff-page-title">
            <h1>{pageTitle}</h1>
            <p>{pageDescription}</p>
          </div>
          {activeSection === "dashboard" ? (
            <EvaluatorDashboardPage
              session={session}
              dashboard={dashboard}
              loading={loading}
              error={error}
              onReload={reloadDashboard}
              onQueue={() => goToSection("tasks")}
              onHistory={() => goToSection("evaluations")}
            />
          ) : activeSection === "tasks" ? (
              <AntreanEvaluasi
                token={session?.token}
                onStartEvaluation={startEvaluation}
              />
            ) : activeSection === "task-detail" ? (
              <DetailEvaluasi
                token={session?.token}
                taskId={selectedTaskId}
                onBack={() => goToSection("tasks")}
                onSubmitted={() => {
                  reloadDashboard();
                  goToSection("tasks");
                }}
              />
            ) : (
              <RiwayatEvaluasi
                token={session?.token}
              />
          )}
          <footer className="staff-footer">
            SIMON · Sistem Informasi Monitoring <span>•</span> {pageTitle}
          </footer>
        </div>
      </main>
    </div>
  );
}
