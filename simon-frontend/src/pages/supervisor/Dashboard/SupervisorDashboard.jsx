import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock3,
  History,
  LayoutDashboard,
  Menu,
  Search,
  Send,
  Users,
  X,
} from "lucide-react";
import SupervisorDashboardPage from "./SupervisorDashboardPage";
import RencanaMasuk from "../RencanaMasuk/RencanaMasuk";
import PekerjaanTim from "../PekerjaanTim/PekerjaanTim";
import PekerjaanTimDetail from "../PekerjaanTim/PekerjaanTimDetail";
import AnggotaStaff from "../AnggotaStaff/AnggotaStaff";
import AnggotaStaffDetail from "../AnggotaStaff/AnggotaStaffDetail";
import ProgresStaff from "../ProgresStaff/ProgresStaff";
import ProgresStaffDetail from "../ProgresStaff/ProgresStaffDetail";
import RiwayatPekerjaan from "../RiwayatPekerjaan/RiwayatPekerjaan";
import UnifiedSidebar from "../../../components/layouts/UnifiedSidebar";
import {
  formatCount,
  formatDate,
  initials,
  statusLabel,
} from "../../../utils/supervisorFormatters";
import { fetchSupervisorTaskDetail } from "../../../services/supervisorHistoryApi";
import "./SupervisorDashboard.css";
import "../../planner/Dashboard/PlannerDashboard.css";
import useConfirm from "../../../hooks/useConfirm";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001/api";

const config = {
  title: "Supervisor",
  endpoint: "supervisor",
  stats: [
    { key: "total_pekerjaan", label: "TOTAL PEKERJAAN", hint: "Semua pekerjaan dalam pengawasan", Icon: BriefcaseBusiness, tone: "blue" },
    { key: "pekerjaan_belum_dimulai", label: "BELUM DIMULAI", hint: "Status pekerjaan: belum dimulai", Icon: Clock3, tone: "blue" },
    { key: "pekerjaan_berjalan", label: "SEDANG BERJALAN", hint: "Status pekerjaan: berjalan", Icon: Activity, tone: "teal" },
    { key: "menunggu_verifikasi", label: "MENUNGGU VERIFIKASI", hint: "Laporan progres Staff yang menunggu", Icon: CheckCircle2, tone: "violet" },
    { key: "rencana_menunggu_review", label: "RENCANA MASUK", hint: "Rencana dengan status menunggu review", Icon: ClipboardList, tone: "violet" },
    { key: "jumlah_staff", label: "ANGGOTA STAFF AKTIF", hint: "Staff aktif dalam tim Anda", Icon: Users, tone: "blue" },
    { key: "pekerjaan_terlambat", label: "PEKERJAAN TERLAMBAT", hint: "Belum selesai dan melewati deadline", Icon: AlertTriangle, tone: "orange" },
  ],
};

const emptyDashboard = {
  summary: {},
  tasks: [],
  queue: [],
  evaluations: [],
  team: [],
  updates: [],
  notifications: [],
  plans: [],
  revisionPlans: [],
  readyPlans: [],
  priorities: [],
  planStats: null,
  planFilterOptions: { priorities: [], types: [], functions: [] },
};

const menuItems = [
  { key: "dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { key: "incoming-plans", label: "Rencana Masuk", Icon: ClipboardList },
  { key: "tasks", label: "Pekerjaan Tim", Icon: BriefcaseBusiness },
  { key: "team", label: "Anggota Staff", Icon: Users },
  { key: "updates", label: "Progres Staff", Icon: Activity },
  { key: "history", label: "Riwayat Pekerjaan", Icon: History },
];

const pageDetails = {
  dashboard: ["Dashboard Supervisor", "Ringkasan pekerjaan dan aktivitas tim Anda"],
  "incoming-plans": ["Rencana Masuk", "Tinjau rencana Planner dan buat pekerjaan operasional dari rencana yang disetujui"],
  tasks: ["Pekerjaan Tim", "Pantau pekerjaan yang berada dalam pengawasan Anda"],
  team: ["Anggota Staff", "Lihat Staff aktif yang terhubung dengan akun Supervisor Anda"],
  updates: ["Progres Staff", "Tinjau laporan progres, minta perbaikan, atau verifikasi penyelesaian"],
  history: ["Riwayat Pekerjaan", "Lihat arsip pekerjaan yang telah selesai atau dibatalkan dalam pengawasan Anda."],
};

const todayLabel = new Date().toLocaleDateString("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

async function fetchDashboard(token) {
  const response = await fetch(`${API_URL}/supervisor/dashboard`, {
    headers: { Authorization: `Bearer ${token || ""}` },
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Gagal memuat dashboard supervisor.");
  }
  return {
    ...emptyDashboard,
    ...data,
    summary: data.summary || {},
    team: data.team || [],
    updates: data.updates || [],
    plans: data.plans || [],
    revisionPlans: data.revisionPlans || [],
    readyPlans: data.readyPlans || [],
    tasks: data.tasks || [],
    notifications: data.notifications || [],
    priorities: data.priorities || [],
    planStats: data.planStats || null,
    planFilterOptions: data.planFilterOptions || emptyDashboard.planFilterOptions,
  };
}

function planReviewStatus(status) {
  return status === "berjalan" ? "disetujui" : status;
}

export default function SupervisorDashboard({ session, onLogout }) {
  const confirm = useConfirm();
  const [dashboard, setDashboard] = useState(emptyDashboard);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("dashboard");
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [selectedProgress, setSelectedProgress] = useState(null);
  const [progressData, setProgressData] = useState({
    updates: [],
    stats: null,
    staffOptions: [],
    pagination: null,
  });
  const [progressLoading, setProgressLoading] = useState(false);
  const [progressError, setProgressError] = useState("");
  const [progressDetail, setProgressDetail] = useState(null);
  const [progressDetailLoading, setProgressDetailLoading] = useState(false);
  const [progressReviewSaving, setProgressReviewSaving] = useState(false);
  const progressFiltersRef = useRef({ tab: "waiting", page: 1, pageSize: 10 });
  const progressLoadSequenceRef = useRef(0);
  const progressDetailSequenceRef = useRef(0);
  const [progressDetailError, setProgressDetailError] = useState("");
  const [downloadingAttachment, setDownloadingAttachment] = useState("");
  const [planHistory, setPlanHistory] = useState([]);
  const [planHistoryLoading, setPlanHistoryLoading] = useState(false);
  const [planJobs, setPlanJobs] = useState([]);
  const [planActionError, setPlanActionError] = useState("");
  const [planActionMessage, setPlanActionMessage] = useState("");
  const [planActionSaving, setPlanActionSaving] = useState(false);
  const [revisionNote, setRevisionNote] = useState("");
  const [taskPlan, setTaskPlan] = useState(null);
  const [taskPlanJobs, setTaskPlanJobs] = useState([]);
  const [taskForm, setTaskForm] = useState({});
  const [taskRequestKey, setTaskRequestKey] = useState("");
  const [taskSaving, setTaskSaving] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);
  const [taskDetail, setTaskDetail] = useState(null);
  const [taskDetailLoading, setTaskDetailLoading] = useState(false);
  const [taskDetailError, setTaskDetailError] = useState("");
  const [taskArchiveMode, setTaskArchiveMode] = useState(false);
  const [downloadingTaskAttachment, setDownloadingTaskAttachment] = useState("");
  const [selectedStaff, setSelectedStaff] = useState(null);
  const [taskAssignedStaff, setTaskAssignedStaff] = useState(null);
  const [staffDetailRefresh, setStaffDetailRefresh] = useState(0);
  const userName = session?.user?.nama || config.title;
  const summary = dashboard.summary;

  const loadProgress = useCallback(async (filters) => {
    progressFiltersRef.current = filters;
    const requestId = ++progressLoadSequenceRef.current;
    const searchParams = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== "" && value !== null && value !== undefined) {
        searchParams.set(key, String(value));
      }
    });
    setProgressLoading(true);
    setProgressError("");
    try {
      const response = await fetch(`${API_URL}/supervisor/progress?${searchParams.toString()}`, {
        headers: { Authorization: `Bearer ${session?.token || ""}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Gagal memuat laporan progres.");
      if (requestId === progressLoadSequenceRef.current) setProgressData(data);
    } catch (requestError) {
      if (requestId === progressLoadSequenceRef.current) {
        setProgressError(
          requestError instanceof TypeError
            ? "Tidak dapat terhubung ke backend."
            : requestError.message || "Gagal memuat laporan progres."
        );
      }
    } finally {
      if (requestId === progressLoadSequenceRef.current) setProgressLoading(false);
    }
  }, [session]);

  async function loadDashboard() {
    setLoading(true);
    setError("");
    try {
      setDashboard(await fetchDashboard(session?.token));
    } catch (requestError) {
      setError(
        requestError instanceof TypeError
          ? "Tidak dapat terhubung ke backend. Pastikan server berjalan."
          : requestError.message || "Gagal memuat dashboard supervisor."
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
            : requestError.message || "Gagal memuat dashboard supervisor."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [session?.token]);

  const runningTasks = useMemo(
    () => dashboard.tasks.filter((task) => task.status === "berjalan").slice(0, 5),
    [dashboard.tasks]
  );

  const dashboardSummary = useMemo(() => ({
    ...summary,
    pekerjaan_belum_dimulai: summary.pekerjaan_belum_dimulai ??
      dashboard.tasks.filter((task) => task.status === "belum_dimulai").length,
    pekerjaan_berjalan: summary.pekerjaan_berjalan ??
      dashboard.tasks.filter((task) => ["berjalan", "tertunda"].includes(task.status)).length,
  }), [dashboard.tasks, summary]);

  const staffProgress = useMemo(() => dashboard.team.map((member) => {
    const assignedTasks = dashboard.tasks.filter(
      (task) => String(task.staff_id) === String(member.id)
    );
    const pendingReports = dashboard.updates.filter(
      (update) => String(update.staff_id) === String(member.id)
    ).length;
    return {
      ...member,
      pekerjaan_berjalan: assignedTasks.filter((task) => task.status === "berjalan").length,
      menunggu_verifikasi: pendingReports,
    };
  }), [dashboard.team, dashboard.tasks, dashboard.updates]);

  const pendingPlans = useMemo(() => dashboard.plans.slice(0, 5), [dashboard.plans]);
  const unreadNotifications = dashboard.notifications.filter((item) => !item.dibaca_at).length;

  function goToSection(section) {
    setActiveSection(section);
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function openIncomingPlan(plan) {
    setSelectedPlan(plan);
    setRevisionNote("");
    setPlanActionError("");
    setPlanHistory([]);
    setPlanJobs([]);
    setPlanHistoryLoading(true);
    try {
      const response = await fetch(`${API_URL}/supervisor/plans/${plan.id}/detail`, {
        headers: { Authorization: `Bearer ${session?.token || ""}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Gagal memuat detail rencana.");
      setSelectedPlan((current) =>
        current?.id === plan.id ? { ...current, ...data.plan } : current
      );
      setPlanHistory(data.history || []);
      setPlanJobs(data.jobs || []);
    } catch (requestError) {
      setPlanActionError(
        requestError instanceof TypeError
          ? "Tidak dapat terhubung ke backend."
          : requestError.message || "Gagal memuat detail rencana."
      );
    } finally {
      setPlanHistoryLoading(false);
    }
  }

  async function loadProgressDetail(progressId) {
    const requestId = ++progressDetailSequenceRef.current;
    setProgressDetailLoading(true);
    setProgressDetailError("");
    try {
      const response = await fetch(`${API_URL}/supervisor/progress/${progressId}/detail`, {
        headers: { Authorization: `Bearer ${session?.token || ""}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Gagal memuat detail laporan progres.");
      if (requestId === progressDetailSequenceRef.current) setProgressDetail(data);
      return data;
    } catch (requestError) {
      if (requestId === progressDetailSequenceRef.current) {
        setProgressDetailError(
          requestError instanceof TypeError
            ? "Tidak dapat terhubung ke backend."
            : requestError.message || "Gagal memuat detail laporan progres."
        );
      }
      return null;
    } finally {
      if (requestId === progressDetailSequenceRef.current) setProgressDetailLoading(false);
    }
  }

  async function openProgressDetail(update) {
    setSelectedProgress(update);
    setProgressDetail(null);
    setProgressDetailError("");
    await loadProgressDetail(update.id);
  }

  async function reviewProgress(progressId, decision, note) {
    setProgressReviewSaving(true);
    setProgressDetailError("");
    try {
      const response = await fetch(`${API_URL}/supervisor/progress/${progressId}/review`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session?.token || ""}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ decision, note }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Gagal menyimpan pemeriksaan progres.");
      setProgressDetail((current) => current ? {
        ...current,
        progress: {
          ...current.progress,
          status_verifikasi: data.status_verifikasi,
          status_pekerjaan: data.status_pekerjaan,
          progres_terverifikasi: data.progres_terverifikasi,
          catatan_verifikasi: decision === "return" ? note : null,
          diverifikasi_oleh: session?.user?.nama || current.progress.diverifikasi_oleh,
        },
      } : current);
      await Promise.all([
        loadProgress(progressFiltersRef.current),
        loadDashboard(),
      ]);
      await loadProgressDetail(progressId);
      return data;
    } catch (requestError) {
      setProgressDetailError(
        requestError instanceof TypeError
          ? "Tidak dapat terhubung ke backend."
          : requestError.message || "Gagal menyimpan pemeriksaan progres."
      );
      return null;
    } finally {
      setProgressReviewSaving(false);
    }
  }

  async function openTaskDetail(task, archiveMode = false) {
    setSelectedTask(task);
    setTaskDetail(null);
    setTaskDetailError("");
    setTaskDetailLoading(true);
    setTaskArchiveMode(archiveMode);
    try {
      setTaskDetail(await fetchSupervisorTaskDetail(session?.token, task.id));
    } catch (requestError) {
      setTaskDetailError(
        requestError instanceof TypeError
          ? "Tidak dapat terhubung ke backend."
          : requestError.message || "Gagal memuat detail pekerjaan."
      );
    } finally {
      setTaskDetailLoading(false);
    }
  }

  async function downloadTaskAttachment(attachment) {
    setTaskDetailError("");
    setDownloadingTaskAttachment(String(attachment.id));
    try {
      const response = await fetch(
        `${API_URL}/supervisor/task-attachments/${attachment.id}`,
        { headers: { Authorization: `Bearer ${session?.token || ""}` } }
      );
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || "Gagal mengunduh lampiran.");
      }

      const fileUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = fileUrl;
      link.download = attachment.nama_file;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
    } catch (requestError) {
      setTaskDetailError(
        requestError instanceof TypeError
          ? "Tidak dapat terhubung ke backend."
          : requestError.message || "Gagal mengunduh lampiran."
      );
    } finally {
      setDownloadingTaskAttachment("");
    }
  }

  async function downloadProgressAttachment(attachment) {
    setProgressDetailError("");
    setDownloadingAttachment(String(attachment.id));
    try {
      const response = await fetch(
        `${API_URL}/supervisor/progress-attachments/${attachment.id}`,
        { headers: { Authorization: `Bearer ${session?.token || ""}` } }
      );
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.message || "Gagal mengunduh lampiran.");
      }

      const fileUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = fileUrl;
      link.download = attachment.nama_file;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
    } catch (requestError) {
      setProgressDetailError(
        requestError instanceof TypeError
          ? "Tidak dapat terhubung ke backend."
          : requestError.message || "Gagal mengunduh lampiran."
      );
    } finally {
      setDownloadingAttachment("");
    }
  }

  async function reviewPlan(action) {
    if (!selectedPlan) return;
    let reason = "";
    if (action === "approve") {
      const accepted = await confirm({
        variant: "approve",
        title: "Setujui Rencana",
        description: "Setujui rencana ini dan lanjutkan ke alur penugasan pekerjaan?",
        confirmText: "Ya, Setujui",
        cancelText: "Batal",
      });
      if (!accepted) return;
    } else {
      const revisionReason = await confirm({
        variant: "warning",
        title: "Minta Revisi Rencana",
        description: "Rencana akan dikembalikan kepada Planner. Catatan revisi wajib diisi.",
        confirmText: "Kirim Permintaan",
        cancelText: "Batal",
        requireReason: true,
        reasonLabel: "Catatan revisi",
        reasonPlaceholder: "Tuliskan bagian yang perlu diperbaiki...",
      });
      if (!revisionReason) return;
      reason = String(revisionReason);
    }
    setPlanActionError("");
    setPlanActionMessage("");
    setPlanActionSaving(true);
    try {
      const revisionReason = action === "revision" ? reason : "";
      const response = await fetch(`${API_URL}/supervisor/plans/${selectedPlan.id}/review`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session?.token || ""}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action, catatan: revisionReason || revisionNote }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Gagal memeriksa rencana.");
      setSelectedPlan(null);
      setPlanActionMessage(data.message || "Pemeriksaan rencana berhasil disimpan.");
      await loadDashboard();
    } catch (requestError) {
      setPlanActionError(
        requestError instanceof TypeError
          ? "Tidak dapat terhubung ke backend. Pastikan server berjalan."
          : requestError.message || "Gagal memeriksa rencana."
      );
    } finally {
      setPlanActionSaving(false);
    }
  }

  function openTaskForm(plan, assignedStaff = null) {
    setPlanActionError("");
    setTaskPlanJobs(selectedPlan?.id === plan.id ? planJobs : []);
    setSelectedPlan(null);
    setTaskPlan(plan);
    setTaskAssignedStaff(assignedStaff);
    setTaskRequestKey(window.crypto.randomUUID());
    setTaskForm({
      penanggung_jawab_id: assignedStaff ? String(assignedStaff.id) : "",
      nama_pekerjaan: plan.judul,
      deskripsi: plan.ruang_lingkup || "",
      target: plan.target || "",
      prioritas_id: String(plan.prioritas_id || ""),
      tgl_mulai: String(plan.tgl_rencana_mulai || "").slice(0, 10),
      deadline: String(plan.tgl_rencana_selesai || "").slice(0, 10),
    });
  }

  async function createStaffTask(event) {
    event.preventDefault();
    if (!taskPlan) return;
    const taskName = String(taskForm.nama_pekerjaan || "").trim().toLocaleLowerCase("id-ID");
    const duplicateTask = taskPlanJobs.some((job) =>
      String(job.nama_pekerjaan || "").trim().toLocaleLowerCase("id-ID") === taskName
    );
    if (duplicateTask) {
      const accepted = await confirm({
        variant: "warning",
        title: "Pekerjaan Duplikat",
        description: "Pekerjaan dengan judul yang sama sudah ada pada rencana ini. Tetap buat pekerjaan baru?",
        confirmText: "Ya, Buat Pekerjaan",
        cancelText: "Batal",
      });
      if (!accepted) return;
    }
    const accepted = await confirm({
      variant: "send",
      title: "Kirim Pekerjaan",
      description: "Buat pekerjaan operasional dan tugaskan kepada Staff yang dipilih?",
      confirmText: "Kirim Pekerjaan",
      cancelText: "Batal",
      loadingText: "Mengirim...",
    });
    if (!accepted) return;
    setPlanActionError("");
    setTaskSaving(true);
    try {
      const response = await fetch(`${API_URL}/supervisor/plans/${taskPlan.id}/tasks`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session?.token || ""}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ...taskForm, idempotency_key: taskRequestKey }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Gagal membuat pekerjaan.");
      setTaskPlan(null);
      if (taskAssignedStaff) {
        setStaffDetailRefresh((current) => current + 1);
        setTaskAssignedStaff(null);
      }
      setPlanActionMessage(data.message || "Pekerjaan berhasil dibuat.");
      await loadDashboard();
    } catch (requestError) {
      setPlanActionError(
        requestError instanceof TypeError
          ? "Tidak dapat terhubung ke backend. Pastikan server berjalan."
          : requestError.message || "Gagal membuat pekerjaan."
      );
    } finally {
      setTaskSaving(false);
    }
  }

  async function markSupervisorNotificationRead(notification) {
    if (notification.dibaca_at) return;
    try {
      const response = await fetch(`${API_URL}/supervisor/notifications/${notification.id}/read`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session?.token || ""}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Gagal memperbarui notifikasi.");
      setDashboard((current) => ({
        ...current,
        notifications: current.notifications.map((item) =>
          item.id === notification.id
            ? { ...item, dibaca_at: new Date().toISOString() }
            : item
        ),
      }));
    } catch (requestError) {
      setPlanActionError(
        requestError instanceof TypeError
          ? "Tidak dapat terhubung ke backend."
          : requestError.message || "Gagal memperbarui notifikasi."
      );
    }
  }

  const pageContent = activeSection === "incoming-plans" ? (
    <RencanaMasuk
      loading={loading}
      plans={dashboard.plans}
      revisionPlans={dashboard.revisionPlans}
      readyPlans={dashboard.readyPlans}
      planStats={dashboard.planStats}
      planFilterOptions={dashboard.planFilterOptions}
      error={error}
      onOpenPlan={openIncomingPlan}
      onCreateTask={openTaskForm}
    />
  ) : activeSection === "tasks" ? (
    <PekerjaanTim
      loading={loading}
      error={error}
      tasks={dashboard.tasks}
      summary={summary}
      priorities={dashboard.priorities}
      onOpenTask={openTaskDetail}
    />
  ) : activeSection === "team" ? (
    <AnggotaStaff
      team={dashboard.team}
      loading={loading}
      onOpenStaff={setSelectedStaff}
    />
  ) : activeSection === "updates" ? (
    <ProgresStaff
      data={progressData}
      loading={progressLoading}
      error={progressError}
      onLoad={loadProgress}
      onView={openProgressDetail}
    />
  ) : activeSection === "history" ? (
    <RiwayatPekerjaan
      token={session?.token}
      onOpenTask={(task) => openTaskDetail(task, true)}
    />
  ) : (
    <SupervisorDashboardPage
      config={config}
      loading={loading}
      summary={dashboardSummary}
      userName={userName}
      runningTasks={runningTasks}
      pendingPlans={pendingPlans}
      staffProgress={staffProgress}
      notifications={dashboard.notifications}
      onNavigate={goToSection}
      onReadNotification={markSupervisorNotificationRead}
      onOpenPlan={openIncomingPlan}
    />
  );
  const [pageTitle, pageDescription] = pageDetails[activeSection] || pageDetails.dashboard;

  return (
    <div className="planner-dashboard supervisor-dashboard">
      <UnifiedSidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        roleLabel="Supervisor"
        userName={userName}
        onLogout={onLogout}
        menuItems={menuItems.map(({ key, label, Icon }) => ({
          key,
          label,
          Icon,
          active: activeSection === key,
          count: key === "incoming-plans"
            ? Number(summary.rencana_menunggu_review)
            : key === "team"
              ? dashboard.team.length
              : key === "updates"
                ? Number(summary.menunggu_verifikasi)
                : 0,
          onClick: () => goToSection(key),
        }))}
      />
      {planActionError && (
        <div className="planner-error sd-error" role="alert">
          <div><strong>Proses Supervisor gagal</strong><span>{planActionError}</span></div>
          <button type="button" onClick={() => setPlanActionError("")}>Tutup</button>
        </div>
      )}
      {planActionMessage && (
        <div className="planner-notice sd-success" role="status">
          <CheckCircle2 size={16} />
          <span>{planActionMessage}</span>
          <button type="button" onClick={() => setPlanActionMessage("")} aria-label="Tutup notifikasi">
            <X size={14} />
          </button>
        </div>
      )}

      <main className="planner-main">
        <header className="planner-topbar">
          <div className="planner-top-left supervisor-top-left">
            <button
              className="planner-icon-button planner-mobile-menu"
              type="button"
              aria-label="Buka navigasi"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={19} />
            </button>
            {!["incoming-plans", "tasks", "history"].includes(activeSection) && (
              <label className="planner-global-search">
                <Search size={17} />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={`Cari di ${pageTitle.toLowerCase()}...`}
                  aria-label={`Cari ${pageTitle}`}
                />
                {query && (
                  <button type="button" onClick={() => setQuery("")} aria-label="Hapus pencarian">
                    <X size={14} />
                  </button>
                )}
              </label>
            )}
          </div>
          <div className="planner-top-actions">
            <span className="planner-date"><CalendarDays size={16} /> {todayLabel}</span>
            <button
              className="planner-icon-button planner-notification"
              type="button"
              title={`${unreadNotifications} notifikasi belum dibaca`}
              onClick={() => goToSection("dashboard")}
            >
              <Bell size={18} />
              {unreadNotifications > 0 && (
                <i>{unreadNotifications > 9 ? "9+" : unreadNotifications}</i>
              )}
            </button>
            <div className="planner-top-user">
              <div className="planner-avatar">{initials(userName)}</div>
              <div><strong>{userName}</strong><span>{config.title.toUpperCase()}</span></div>
            </div>
          </div>
        </header>

        <div className="planner-content supervisor-content">
          {activeSection !== "updates" && (
            <div className="planner-page-title">
              <h1>{pageTitle}</h1>
              <p>{pageDescription}</p>
            </div>
          )}
          {error && (
            <div className="planner-error" role="alert">
              <div><strong>Data belum dapat dimuat</strong><span>{error}</span></div>
              <button type="button" onClick={loadDashboard}>Coba lagi</button>
            </div>
          )}
          {pageContent}
          <footer className="planner-footer">
            SIMON · Sistem Informasi Monitoring <span>•</span> {pageTitle}
          </footer>
        </div>
      </main>

      {selectedPlan && (
        <div className="supervisor-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !planActionSaving) setSelectedPlan(null);
        }}>
          <section className="supervisor-workflow-modal" role="dialog" aria-modal="true" aria-labelledby="supervisor-plan-title">
            <div className="supervisor-modal-heading">
              <div>
                <span>{selectedPlan.rencana || "Rencana pekerjaan"}</span>
                <h2 id="supervisor-plan-title">{selectedPlan.judul}</h2>
                <p>Diajukan oleh {selectedPlan.planner_nama || selectedPlan.pengelola_nama || "-"} · {selectedPlan.divisi_nama || "Divisi belum ditentukan"}</p>
              </div>
              <span className={`sd-status sd-status-${planReviewStatus(selectedPlan.status)}`}>{statusLabel(planReviewStatus(selectedPlan.status))}</span>
              <button type="button" className="sd-icon-button" onClick={() => setSelectedPlan(null)} aria-label="Tutup detail rencana">
                <X size={17} />
              </button>
            </div>
            <dl className="supervisor-plan-details">
              <div><dt>Rencana</dt><dd>{selectedPlan.rencana || selectedPlan.tipe_rencana || "Rencana pekerjaan"}</dd></div>
              <div><dt>Judul</dt><dd>{selectedPlan.judul}</dd></div>
              <div><dt>Prioritas</dt><dd>{selectedPlan.prioritas}</dd></div>
              <div><dt>Jenis</dt><dd>{selectedPlan.jenis_pekerjaan || "Belum ditentukan"}</dd></div>
              <div><dt>Fungsi</dt><dd>{selectedPlan.fungsi || "Belum ditentukan"}</dd></div>
              <div><dt>Divisi</dt><dd>{selectedPlan.divisi_nama || "Belum ditentukan"}</dd></div>
              <div><dt>Planner penanggung jawab</dt><dd>{selectedPlan.planner_nama || selectedPlan.pengelola_nama || "-"}</dd></div>
              <div><dt>PIC awal</dt><dd>{selectedPlan.pic_awal_nama || "Belum ditentukan"}</dd></div>
              <div><dt>Tanggal rencana mulai</dt><dd>{formatDate(selectedPlan.tgl_rencana_mulai)}</dd></div>
              <div><dt>Tanggal rencana selesai</dt><dd>{formatDate(selectedPlan.tgl_rencana_selesai)}</dd></div>
              <div><dt>Durasi hari kalender</dt><dd>{formatCount(selectedPlan.durasi_hari)} hari</dd></div>
              <div><dt>Tanggal dikirim</dt><dd>{formatDate(selectedPlan.tgl_dikirim)}</dd></div>
              <div><dt>Status pelaksanaan</dt><dd>{selectedPlan.status_pelaksanaan ? ({
                belum_dibuatkan: "Belum Dibuatkan Pekerjaan",
                sudah_dibuatkan: "Sudah Dibuatkan Pekerjaan",
                sedang_berjalan: "Sedang Berjalan",
                selesai: "Selesai",
              }[selectedPlan.status_pelaksanaan]) : `${formatCount(selectedPlan.jumlah_pekerjaan)} pekerjaan operasional`}</dd></div>
            </dl>
            <div className="supervisor-plan-notes">
              <article><h3>Dasar permintaan</h3><p>{selectedPlan.dasar_permintaan || "Belum diisi."}</p></article>
            </div>
            <section className="supervisor-plan-history supervisor-plan-jobs">
              <h3>Pekerjaan Operasional ({formatCount(planJobs.length)})</h3>
              {planHistoryLoading ? <p>Memuat pekerjaan terkait...</p>
                : planJobs.length === 0 ? <p>Belum ada pekerjaan operasional dari rencana ini.</p>
                  : (
                    <ul>
                      {planJobs.map((job) => (
                        <li key={job.id}>
                          <strong>{job.nama_pekerjaan}</strong>
                          <small>{job.kode} · {job.staff_nama || "Staff belum ditentukan"} · {statusLabel(job.status)}</small>
                          <small>{formatDate(job.tgl_mulai)} – {formatDate(job.deadline)}</small>
                        </li>
                      ))}
                    </ul>
                  )}
            </section>
            <section className="supervisor-plan-history">
              <h3>Riwayat Status</h3>
              {planHistoryLoading ? <p>Memuat riwayat...</p>
                : planHistory.length === 0 ? <p>Belum ada riwayat status.</p>
                  : (
                    <ol>
                      {planHistory.map((entry) => (
                        <li key={entry.id}>
                          <strong>{entry.status_lama ? `${statusLabel(entry.status_lama)} → ` : ""}{statusLabel(entry.status_baru)}</strong>
                          <small>{entry.diubah_oleh || "Pengguna"} · {formatDate(entry.created_at)}</small>
                          {entry.catatan && <p>{entry.catatan}</p>}
                        </li>
                      ))}
                    </ol>
                  )}
            </section>
            {selectedPlan.status === "menunggu_review" && (
              <label className="supervisor-revision-field">
                <span>Catatan revisi <b>(wajib jika meminta revisi)</b></span>
                <textarea
                  value={revisionNote}
                  onChange={(event) => setRevisionNote(event.target.value)}
                  maxLength={5000}
                  placeholder="Tuliskan bagian rencana yang perlu diperbaiki..."
                />
              </label>
            )}
            {planActionError && <p className="supervisor-modal-error" role="alert">{planActionError}</p>}
            <div className="supervisor-modal-actions">
              <button type="button" onClick={() => setSelectedPlan(null)} disabled={planActionSaving}>Tutup</button>
              {selectedPlan.status === "menunggu_review" && (
                <>
                  <button type="button" onClick={() => reviewPlan("revision")} disabled={planActionSaving}>
                    Minta Revisi
                  </button>
                  <button type="button" className="sd-primary" onClick={() => reviewPlan("approve")} disabled={planActionSaving}>
                    <CheckCircle2 size={15} /> {planActionSaving ? "Menyimpan..." : "Setujui Rencana"}
                  </button>
                </>
              )}
              {["disetujui", "berjalan"].includes(selectedPlan.status) && (
                <button type="button" className="sd-primary" onClick={() => openTaskForm(selectedPlan)}>
                  <BriefcaseBusiness size={15} /> {planJobs.length > 0 ? "Tambah Pekerjaan" : "Buat Pekerjaan"}
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {selectedStaff && (
        <AnggotaStaffDetail
          staff={selectedStaff}
          token={session?.token}
          readyPlans={dashboard.readyPlans}
          refreshToken={staffDetailRefresh}
          onAssign={openTaskForm}
          onOpenTask={openTaskDetail}
          onClose={() => setSelectedStaff(null)}
        />
      )}

      {selectedTask && (
        <PekerjaanTimDetail
          task={taskDetail?.task || selectedTask}
          progressHistory={taskDetail?.progressHistory || []}
          statusHistory={taskDetail?.statusHistory || []}
          evaluations={taskDetail?.evaluations || []}
          archiveMode={taskArchiveMode}
          loading={taskDetailLoading}
          error={taskDetailError}
          downloadingAttachment={downloadingTaskAttachment}
          onDownloadAttachment={downloadTaskAttachment}
          onClose={() => {
            if (!downloadingTaskAttachment) {
              setSelectedTask(null);
              setTaskDetail(null);
              setTaskDetailError("");
              setTaskArchiveMode(false);
            }
          }}
        />
      )}

      {selectedProgress && (
        <ProgresStaffDetail
          key={selectedProgress.id}
          report={selectedProgress}
          detail={progressDetail}
          loading={progressDetailLoading}
          error={progressDetailError}
          saving={progressReviewSaving}
          downloadingAttachment={downloadingAttachment}
          onReview={reviewProgress}
          onDownloadAttachment={downloadProgressAttachment}
          onClose={() => {
            if (!progressReviewSaving && !downloadingAttachment) {
              setSelectedProgress(null);
              setProgressDetail(null);
              setProgressDetailError("");
            }
          }}
        />
      )}

      {taskPlan && (
        <div className="supervisor-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !taskSaving) setTaskPlan(null);
        }}>
          <form className="supervisor-workflow-modal" onSubmit={createStaffTask}>
            <div className="supervisor-modal-heading">
              <div>
                <span>{taskPlan.rencana || "Rencana pekerjaan"}</span>
                <h2>Buat Pekerjaan dari Rencana</h2>
                <p>{taskPlan.judul} · Jenis: {taskPlan.jenis_pekerjaan}</p>
              </div>
              <button type="button" className="sd-icon-button" onClick={() => setTaskPlan(null)} aria-label="Tutup form pekerjaan">
                <X size={17} />
              </button>
            </div>
            <div className="supervisor-task-form">
              <label>
                <span>Staff penanggung jawab *</span>
                {taskAssignedStaff ? (
                  <input value={`${taskAssignedStaff.nama} (@${taskAssignedStaff.username})`} readOnly aria-readonly="true" />
                ) : (
                  <select
                    value={taskForm.penanggung_jawab_id || ""}
                    onChange={(event) => setTaskForm((current) => ({ ...current, penanggung_jawab_id: event.target.value }))}
                    required
                  >
                    <option value="">Pilih Staff</option>
                    {dashboard.team.map((staff) => (
                      <option key={staff.id} value={staff.id}>{staff.nama} (@{staff.username})</option>
                    ))}
                  </select>
                )}
              </label>
              <label>
                <span>Judul pekerjaan *</span>
                <input
                  value={taskForm.nama_pekerjaan || ""}
                  onChange={(event) => setTaskForm((current) => ({ ...current, nama_pekerjaan: event.target.value }))}
                  maxLength={500}
                  required
                />
              </label>
              <label>
                <span>Prioritas *</span>
                <select
                  value={taskForm.prioritas_id || ""}
                  onChange={(event) => setTaskForm((current) => ({ ...current, prioritas_id: event.target.value }))}
                  required
                >
                  <option value="">Pilih prioritas</option>
                  {dashboard.priorities.map((priority) => (
                    <option key={priority.id} value={priority.id}>{priority.nama}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Tanggal mulai *</span>
                <input type="date" value={taskForm.tgl_mulai || ""} onChange={(event) => setTaskForm((current) => ({ ...current, tgl_mulai: event.target.value }))} required />
              </label>
              <label>
                <span>Tanggal selesai *</span>
                <input type="date" value={taskForm.deadline || ""} onChange={(event) => setTaskForm((current) => ({ ...current, deadline: event.target.value }))} required />
              </label>
              <label className="sd-wide">
                <span>Deskripsi pekerjaan</span>
                <textarea value={taskForm.deskripsi || ""} onChange={(event) => setTaskForm((current) => ({ ...current, deskripsi: event.target.value }))} maxLength={5000} />
              </label>
              <label className="sd-wide">
                <span>Target pekerjaan</span>
                <textarea value={taskForm.target || ""} onChange={(event) => setTaskForm((current) => ({ ...current, target: event.target.value }))} maxLength={5000} />
              </label>
            </div>
            {planActionError && <p className="supervisor-modal-error" role="alert">{planActionError}</p>}
            <div className="supervisor-modal-actions">
              <button type="button" onClick={() => setTaskPlan(null)} disabled={taskSaving}>Batal</button>
              <button type="submit" className="sd-primary" disabled={taskSaving || dashboard.team.length === 0}>
                <Send size={15} /> {taskSaving ? "Membuat pekerjaan..." : "Buat Pekerjaan"}
              </button>
            </div>
            {dashboard.team.length === 0 && <p className="supervisor-modal-error">Belum ada Staff aktif yang berada dalam tim Anda.</p>}
          </form>
        </div>
      )}
    </div>
  );
}
