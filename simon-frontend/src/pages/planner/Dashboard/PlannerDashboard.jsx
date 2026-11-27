import { useEffect, useMemo, useState } from "react";
import {
  Bell,
  CalendarDays,
  ClipboardList,
  ClipboardCheck,
  FileText,
  History,
  LayoutDashboard,
  Menu,
  Pencil,
  Send,
  Trash2,
  X,
  UserRound,
} from "lucide-react";
import {
  cancelPlannerPlan,
  deletePlannerResource,
  emptyPlannerDashboard,
  fetchPlannerDashboard,
  fetchPlannerPlanDetail,
  markPlannerNotificationRead,
  savePlannerResource,
  submitPlannerPlan,
} from "../../../services/plannerApi";
import {
  calendarDayDuration,
  enumLabel,
  formatCount,
  formatDate,
  initials,
  parseDateOnly,
  statusLabel,
} from "../../../utils/plannerFormatters";
import "./PlannerDashboard.css";
import PlannerDashboardPage from "./PlannerDashboardPage";
import RencanaPekerjaan from "../RencanaPekerjaan/RencanaPekerjaan";
import JadwalRencana from "../MonitoringRencana/JadwalRencana";
import MonitoringRencana from "../MonitoringRencana/MonitoringRencana";
import BuatRencana from "../BuatRencana/BuatRencana";
import EvaluasiRekomendasi from "../EvaluasiRekomendasi/EvaluasiRekomendasi";
import Laporan from "../Laporan/Laporan";
import Profil from "../Profil/Profil";
import { PlannerWorkspaceProvider } from "../components/PlannerWorkspaceContext.jsx";
import UnifiedSidebar from "../../../components/layouts/UnifiedSidebar";
import useConfirm from "../../../hooks/useConfirm";

const PLAN_PAGE_SIZE = 6;
const DEFAULT_PLAN_FILTERS = {
  workType: "all",
  priority: "all",
  function: "all",
  status: "all",
  year: "all",
};

const planFields = [
  { name: "rencana", label: "Rencana", type: "text", required: true, maxLength: 255 },
  { name: "prioritas_id", label: "Prioritas", type: "prioritas", required: true },
  { name: "jenis_id", label: "Jenis", type: "jenisPekerjaan", required: true },
  { name: "fungsi_id", label: "Fungsi", type: "fungsi" },
  { name: "judul", label: "Judul", type: "text", required: true, maxLength: 500, wide: true },
  { name: "dasar_permintaan", label: "Dasar Permintaan", type: "textarea", maxLength: 5000, wide: true },
  { name: "tgl_rencana_mulai", label: "Tanggal Rencana Mulai", type: "date", required: true },
  { name: "tgl_rencana_selesai", label: "Tanggal Rencana Selesai", type: "date", required: true },
  { name: "durasi_hari", label: "Durasi (Hari Kalender)", type: "number", required: true, min: 1, max: 65535 },
  { name: "pic_awal_id", label: "PIC Awal", type: "staff" },
];

const planPayloadFields = [
  ...planFields,
  { name: "rencana_asal_id", type: "origin" },
  { name: "tipe_rencana", type: "select", options: ["plan", "extra", "special"] },
  { name: "jangka", type: "select", options: ["jangka_pendek", "bulanan", "tahunan"] },
  { name: "ruang_lingkup", type: "textarea" },
  { name: "target", type: "textarea" },
  { name: "media_permintaan", type: "select", options: ["email", "surat", "whatsapp", "lisan", "rapat", "hardcopy", "lainnya"] },
];

const planFieldGroups = [
  {
    title: "Informasi Perencanaan",
    fields: ["rencana", "prioritas_id", "jenis_id", "fungsi_id", "judul", "dasar_permintaan"],
  },
  {
    title: "Jadwal Perencanaan",
    fields: ["tgl_rencana_mulai", "tgl_rencana_selesai", "durasi_hari"],
  },
  {
    title: "Penanggung Jawab",
    fields: ["pic_awal_id"],
  },
];

const todayLabel = new Date().toLocaleDateString("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

function RelatedPlanWork({ jobs, loading, error }) {
  return (
    <section className="planner-plan-history">
      <h3>Pekerjaan Operasional Terkait</h3>
      {loading ? (
        <p>Memuat pekerjaan terkait...</p>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : jobs.length === 0 ? (
        <p>Belum ada pekerjaan operasional yang dibuat dari rencana ini.</p>
      ) : (
        <div className="planner-related-work-list">
          {jobs.map((job) => (
            <article key={job.id}>
              <div className="planner-related-work-heading">
                <strong>{job.nama_pekerjaan}</strong>
                <span className={`planner-status status-${job.status}`}>{statusLabel(job.status)}</span>
              </div>
              <span className="planner-related-work-code">{job.kode} · PIC: {job.staff_nama || "Belum ditentukan"}</span>
              <div className="planner-related-work-meta">
                <span>Deadline {formatDate(job.deadline)}</span>
                <span>Progres terverifikasi {Number(job.progres_terverifikasi || 0)}%</span>
                <span>Verifikasi progres {job.status_verifikasi_terbaru ? statusLabel(job.status_verifikasi_terbaru) : "Belum ada progres"}</span>
              </div>
              {job.catatan_verifikasi_terbaru && (
                <p className="planner-related-work-note">{job.catatan_verifikasi_terbaru}</p>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function formValues(fields, item = null) {
  return Object.fromEntries(fields.map((field) => {
    const value = item?.[field.name];
    if (field.type === "date") {
      return [field.name, value ? String(value).slice(0, 10) : ""];
    }
    if (field.name === "durasi_hari" && item) {
      return [
        field.name,
        calendarDayDuration(item.tgl_rencana_mulai, item.tgl_rencana_selesai),
      ];
    }
    if (value === undefined && field.name === "tipe_rencana") return [field.name, "plan"];
    if (value === undefined && field.name === "jangka") return [field.name, "tahunan"];
    if (value === undefined && field.name === "status") {
      return [field.name, field.options?.[0] || ""];
    }
    return [field.name, value === null || value === undefined ? "" : String(value)];
  }));
}

export default function PlannerDashboard({ session, onLogout }) {
  const confirm = useConfirm();
  const [dashboard, setDashboard] = useState(emptyPlannerDashboard);
  const [planQuery, setPlanQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeSection, setActiveSection] = useState("dashboard");
  const [planMenuOpen, setPlanMenuOpen] = useState(true);
  const [planFilters, setPlanFilters] = useState({ ...DEFAULT_PLAN_FILTERS });
  const [planFilterDraft, setPlanFilterDraft] = useState({ ...DEFAULT_PLAN_FILTERS });
  const [planPage, setPlanPage] = useState(1);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [readOnlyPlanDetail, setReadOnlyPlanDetail] = useState(false);
  const [historyDetailOpen, setHistoryDetailOpen] = useState(false);
  const [planHistory, setPlanHistory] = useState([]);
  const [planRelatedWork, setPlanRelatedWork] = useState([]);
  const [historyFilters, setHistoryFilters] = useState({
    query: "",
    status: "all",
    year: "all",
    dateFrom: "",
    dateTo: "",
  });
  const [historyPage, setHistoryPage] = useState(1);
  const [planHistoryLoading, setPlanHistoryLoading] = useState(false);
  const [planHistoryError, setPlanHistoryError] = useState("");
  const [submittingPlanId, setSubmittingPlanId] = useState("");
  const [cancelPlan, setCancelPlan] = useState(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancellingPlanId, setCancellingPlanId] = useState("");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [editor, setEditor] = useState(null);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState("");
  const [notice, setNotice] = useState("");
  const [today] = useState(() => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    return date;
  });
  const userName = session?.user?.nama || "Planner";
  const selectedPlanEnd = selectedPlan
    ? parseDateOnly(selectedPlan.tgl_rencana_selesai)
    : null;
  const selectedPlanJobCount = Number(selectedPlan?.jumlah_pekerjaan) || 0;
  const selectedPlanCompletedJobCount =
    Number(selectedPlan?.jumlah_pekerjaan_selesai_terverifikasi) || 0;
  const selectedPlanComplete = ["disetujui", "berjalan", "selesai"].includes(selectedPlan?.status)
    && selectedPlanJobCount > 0
    && selectedPlanCompletedJobCount === selectedPlanJobCount;
  const selectedPlanOverdue = Boolean(
    readOnlyPlanDetail
    && selectedPlan
    && selectedPlan.status !== "dibatalkan"
    && !selectedPlanComplete
    && selectedPlanEnd
    && selectedPlanEnd < today
  );
  const activePageTitle = {
    plans: planFilters.status === "history" ? "Riwayat Rencana" : "Rencana Pekerjaan",
    createPlan: "Tambah Rencana Pekerjaan",
    timeline: "Jadwal Perencanaan",
    monitoring: "Monitoring Rencana",
    evaluation: "Evaluasi & Rekomendasi",
    reports: "Laporan Perencanaan",
    profile: "Profil",
  }[activeSection];
  async function loadDashboard() {
    setLoading(true);
    setError("");

    try {
      setDashboard(await fetchPlannerDashboard(session?.token));
    } catch (requestError) {
      setError(
        requestError instanceof TypeError
          ? "Tidak dapat terhubung ke backend. Pastikan server berjalan."
          : requestError.message || "Gagal memuat dashboard planner."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetchPlannerDashboard(session?.token)
      .then((data) => {
        if (active) setDashboard(data);
      })
      .catch((requestError) => {
        if (!active) return;
        setError(
          requestError instanceof TypeError
            ? "Tidak dapat terhubung ke backend. Pastikan server berjalan."
            : requestError.message || "Gagal memuat dashboard planner."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [session?.token]);

  useEffect(() => {
    if (activeSection === "dashboard" || activeSection === "plans") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    document.getElementById(activeSection)?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }, [activeSection]);

  const planYearOptions = useMemo(() => [...new Set(dashboard.plans.map((plan) =>
    String(plan.tahun_rencana || "")
  ).filter((year) => /^\d{4}$/.test(year)))].sort((first, second) => Number(second) - Number(first)), [dashboard.plans]);
  const filteredPlans = useMemo(() => {
    const normalizedQuery = planQuery.trim().toLowerCase();
    return dashboard.plans.filter((plan) =>
      (planFilters.status === "all"
        || (planFilters.status === "history" && ["selesai", "dibatalkan"].includes(plan.status))
        || plan.status === planFilters.status)
      && (planFilters.workType === "all" || String(plan.jenis_id) === planFilters.workType)
      && (planFilters.priority === "all" || String(plan.prioritas_id) === planFilters.priority)
      && (planFilters.function === "all" || String(plan.fungsi_id || "") === planFilters.function)
      && (planFilters.year === "all" || String(plan.tahun_rencana || "") === planFilters.year)
      && (!normalizedQuery || [
        plan.rencana,
        plan.judul,
        plan.id,
        plan.nomor_rencana,
        plan.pic_awal_nama,
        plan.jenis_pekerjaan,
        plan.fungsi,
        plan.status,
      ].some((value) => String(value || "").toLowerCase().includes(normalizedQuery)))
    );
  }, [dashboard.plans, planFilters, planQuery]);
  const historyYearOptions = planYearOptions;
  const filteredHistoryPlans = useMemo(() => {
    const query = historyFilters.query.trim().toLowerCase();
    return dashboard.plans
      .filter((plan) => {
        const createdDate = String(plan.created_at || "").slice(0, 10);
        const planningYear = String(plan.tahun_rencana || "");
        const matchesQuery = !query || [
          plan.judul,
          plan.nomor_rencana,
        ].some((value) => String(value || "").toLowerCase().includes(query));
        return matchesQuery
          && (historyFilters.status === "all" || plan.status === historyFilters.status)
          && (historyFilters.year === "all" || planningYear === historyFilters.year)
          && (!historyFilters.dateFrom || createdDate >= historyFilters.dateFrom)
          && (!historyFilters.dateTo || createdDate <= historyFilters.dateTo);
      })
      .sort((first, second) =>
        String(second.created_at || "").localeCompare(String(first.created_at || ""))
      );
  }, [dashboard.plans, historyFilters]);
  const historyStatusCounts = useMemo(() => ({
    total: dashboard.plans.length,
    approved: dashboard.plans.filter((plan) => plan.status === "disetujui").length,
    pending: dashboard.plans.filter((plan) => plan.status === "menunggu_review").length,
    revision: dashboard.plans.filter((plan) => plan.status === "revisi").length,
    cancelled: dashboard.plans.filter((plan) => plan.status === "dibatalkan").length,
  }), [dashboard.plans]);
  const planStatusCounts = useMemo(() => [
    { key: "draft", label: "Draft", color: "#3b82f6" },
    { key: "menunggu_review", label: "Menunggu Review", color: "#e5a528" },
    { key: "revisi", label: "Revisi", color: "#e97955" },
    { key: "disetujui", label: "Disetujui", color: "#30a879" },
    { key: "berjalan", label: "Berjalan", color: "#f59e0b" },
    { key: "selesai", label: "Selesai", color: "#8b70d8" },
    { key: "dibatalkan", label: "Dibatalkan", color: "#ef4444" },
  ].map((status) => ({
    ...status,
    count: dashboard.plans.filter((plan) => plan.status === status.key).length,
  })), [dashboard.plans]);
  const planStatusTotal = planStatusCounts.reduce((total, status) => total + status.count, 0);
  let donutProgress = 0;
  const donutStops = planStatusCounts.map((status) => {
    const start = donutProgress;
    donutProgress += planStatusTotal ? (status.count / planStatusTotal) * 100 : 0;
    return `${status.color} ${start}% ${donutProgress}%`;
  });
  const planStatusDonut = planStatusTotal
    ? `conic-gradient(${donutStops.join(", ")})`
    : "conic-gradient(#e8edf4 0% 100%)";
  const maxPlanStatusCount = Math.max(1, ...planStatusCounts.map((status) => status.count));
  const recentPlans = dashboard.plans.slice(0, 5);
  const unreadNotifications = dashboard.notifications.filter((item) => !item.dibaca_at).length;

  const planPageCount = Math.max(1, Math.ceil(filteredPlans.length / PLAN_PAGE_SIZE));
  const currentPlanPage = Math.min(planPage, planPageCount);
  const planPageWindowStart = Math.max(1, Math.min(currentPlanPage - 1, planPageCount - 2));
  const planPageNumbers = Array.from(
    { length: Math.min(3, planPageCount) },
    (_, index) => planPageWindowStart + index
  );
  const paginatedPlans = filteredPlans.slice(
    (currentPlanPage - 1) * PLAN_PAGE_SIZE,
    currentPlanPage * PLAN_PAGE_SIZE
  );
  const planRangeStart = filteredPlans.length
    ? (currentPlanPage - 1) * PLAN_PAGE_SIZE + 1
    : 0;
  const planRangeEnd = Math.min(currentPlanPage * PLAN_PAGE_SIZE, filteredPlans.length);
  const historyPageCount = Math.max(1, Math.ceil(filteredHistoryPlans.length / PLAN_PAGE_SIZE));
  const currentHistoryPage = Math.min(historyPage, historyPageCount);
  const paginatedHistoryPlans = filteredHistoryPlans.slice(
    (currentHistoryPage - 1) * PLAN_PAGE_SIZE,
    currentHistoryPage * PLAN_PAGE_SIZE
  );
  const historyRangeStart = filteredHistoryPlans.length
    ? (currentHistoryPage - 1) * PLAN_PAGE_SIZE + 1
    : 0;
  const historyRangeEnd = Math.min(currentHistoryPage * PLAN_PAGE_SIZE, filteredHistoryPlans.length);
  const selectedPlanPic = selectedPlan
    ? dashboard.options.staff.find(
        (staff) => String(staff.id) === String(selectedPlan.pic_awal_id)
      )
    : null;
  const latestRevisionNote = planHistory.find((item) => item.status_baru === "revisi");
  const monitoredPlans = useMemo(() => {
    const upcomingLimit = new Date(today);
    upcomingLimit.setDate(upcomingLimit.getDate() + 14);

    return dashboard.plans.map((plan) => {
      const start = parseDateOnly(plan.tgl_rencana_mulai);
      const end = parseDateOnly(plan.tgl_rencana_selesai);
      const jobCount = Number(plan.jumlah_pekerjaan) || 0;
      const completedJobCount = Number(plan.jumlah_pekerjaan_selesai_terverifikasi) || 0;
      const completed = ["disetujui", "berjalan", "selesai"].includes(plan.status)
        && jobCount > 0
        && completedJobCount === jobCount;
      const overdue = Boolean(
        end && end < today && plan.status !== "dibatalkan" && !completed
      );
      const upcoming = Boolean(
        start
        && start >= today
        && start <= upcomingLimit
        && !["selesai", "dibatalkan"].includes(plan.status)
        && !completed
      );

      return { ...plan, start, end, overdue, upcoming, completed };
    });
  }, [dashboard.plans, today]);

  const planTimeline = useMemo(() => {
    const datedPlans = monitoredPlans
      .filter((plan) => plan.start && plan.end)
      .sort((first, second) => first.start - second.start);
    if (!datedPlans.length) return [];
    const minDate = Math.min(...datedPlans.map((plan) => plan.start.getTime()));
    const maxDate = Math.max(...datedPlans.map((plan) => plan.end.getTime()));
    const totalSpan = Math.max(1, maxDate - minDate);

    return datedPlans.map((plan) => {
      const left = ((plan.start.getTime() - minDate) / totalSpan) * 100;
      const width = Math.max(((plan.end.getTime() - plan.start.getTime()) / totalSpan) * 100, 1.5);
      return {
        ...plan,
        left: Math.min(98.5, Math.max(0, left)),
        width: Math.min(100 - left, width),
      };
    });
  }, [monitoredPlans]);

  const monitoringSummary = useMemo(() => ({
    overdue: monitoredPlans.filter((plan) => plan.overdue).length,
    upcoming: monitoredPlans.filter((plan) => plan.upcoming).length,
    active: monitoredPlans.filter((plan) => ["disetujui", "berjalan"].includes(plan.status)).length,
    completed: monitoredPlans.filter((plan) => plan.completed).length,
  }), [monitoredPlans]);

  const dashboardOverview = useMemo(() => {
    const year = today.getFullYear();
    const quarter = Math.floor(today.getMonth() / 3);
    const quarterStart = new Date(year, quarter * 3, 1);
    const quarterEnd = new Date(year, quarter * 3 + 3, 0);
    const monthStart = new Date(year, today.getMonth(), 1);
    const monthEnd = new Date(year, today.getMonth() + 1, 0);
    const agendaLimit = new Date(today);
    agendaLimit.setDate(agendaLimit.getDate() + 30);
    const annualPlans = dashboard.plans.filter(
      (plan) => Number(plan.tahun_rencana) === year
    );
    const pipeline = [
      { key: "draft", label: "Draft" },
      { key: "disetujui", label: "Disetujui" },
      { key: "berjalan", label: "Berjalan" },
      { key: "selesai", label: "Selesai" },
      { key: "dibatalkan", label: "Dibatalkan" },
    ].map((stage) => ({
      ...stage,
      count: dashboard.plans.filter((plan) => plan.status === stage.key).length,
    }));
    const quarterPlans = monitoredPlans.filter(
      (plan) => plan.start && plan.end && plan.start <= quarterEnd && plan.end >= quarterStart
    );
    const monthlyMilestones = monitoredPlans.reduce((total, plan) => {
      return total
        + Number(Boolean(plan.start && plan.start >= monthStart && plan.start <= monthEnd))
        + Number(Boolean(plan.end && plan.end >= monthStart && plan.end <= monthEnd));
    }, 0);
    const agenda = monitoredPlans.flatMap((plan) => {
      const events = [];
      if (plan.start && plan.start >= today && plan.start <= agendaLimit) {
        events.push({ plan, date: plan.start, label: "Mulai rencana" });
      }
      if (plan.end && plan.end >= today && plan.end <= agendaLimit) {
        events.push({ plan, date: plan.end, label: "Target selesai" });
      }
      return events;
    }).sort((first, second) => first.date - second.date).slice(0, 3);

    return {
      year,
      quarterLabel: `Kuartal ${["I", "II", "III", "IV"][quarter]}`,
      monthLabel: today.toLocaleDateString("id-ID", { month: "long", year: "numeric" }),
      annualPlans: annualPlans.length,
      pipeline,
      quarterPlans,
      monthlyMilestones,
      quarterCompleted: quarterPlans.filter((plan) => plan.status === "selesai").length,
      quarterActive: quarterPlans.filter((plan) => ["disetujui", "berjalan"].includes(plan.status)).length,
      quarterAtRisk: quarterPlans.filter((plan) => plan.overdue).length,
      agenda,
    };
  }, [dashboard.plans, monitoredPlans, today]);

  function goToSection(section) {
    if (
      activeSection === "createPlan"
      && section !== "createPlan"
      && editor?.kind === "plan"
      && !editor.item
    ) {
      setEditor(null);
      setForm({});
    }
    setActiveSection(section);
    setSidebarOpen(false);
    if (!["plans", "createPlan"].includes(section)) {
      setPlanMenuOpen(false);
    }
  }

  function openCreate() {
    setEditor({ kind: "plan", item: null });
    setForm(formValues(planPayloadFields));
    setError("");
    setNotice("");
    setPlanFilters({ ...DEFAULT_PLAN_FILTERS });
    setPlanFilterDraft({ ...DEFAULT_PLAN_FILTERS });
    setPlanPage(1);
    setPlanMenuOpen(true);
    setActiveSection("createPlan");
    setSidebarOpen(false);
  }

  function openEdit(item) {
    if (!["draft", "revisi"].includes(item.status)) {
      setNotice("Rencana hanya dapat diubah saat berstatus Draft atau Revisi.");
      return;
    }
    setEditor({ kind: "plan", item });
    setForm(formValues(planPayloadFields, item));
    setError("");
    setNotice("");
  }

  async function openPlanDetails(plan) {
    setSelectedPlan(plan);
    setReadOnlyPlanDetail(false);
    setHistoryDetailOpen(false);
    setPlanHistory([]);
    setPlanRelatedWork([]);
    setPlanHistoryError("");
    setPlanHistoryLoading(true);
    try {
      const detail = await fetchPlannerPlanDetail(session?.token, plan.id);
      setSelectedPlan({ ...plan, ...detail.plan });
      setPlanHistory(detail.history || []);
      setPlanRelatedWork(detail.jobs || []);
    } catch (requestError) {
      setPlanHistoryError(
        requestError instanceof TypeError
          ? "Tidak dapat terhubung ke backend."
          : requestError.message || "Gagal memuat detail rencana."
      );
    } finally {
      setPlanHistoryLoading(false);
    }
  }

  async function openHistoryDetails(plan) {
    setSelectedPlan(plan);
    setReadOnlyPlanDetail(false);
    setHistoryDetailOpen(true);
    setPlanHistory([]);
    setPlanRelatedWork([]);
    setPlanHistoryError("");
    setPlanHistoryLoading(true);
    try {
      const detail = await fetchPlannerPlanDetail(session?.token, plan.id);
      setSelectedPlan({ ...plan, ...detail.plan });
      setPlanHistory(detail.history || []);
      setPlanRelatedWork(detail.jobs || []);
    } catch (requestError) {
      setPlanHistoryError(
        requestError instanceof TypeError
          ? "Tidak dapat terhubung ke backend."
          : requestError.message || "Gagal memuat detail riwayat rencana."
      );
    } finally {
      setPlanHistoryLoading(false);
    }
  }

  async function openMonitoringDetails(plan) {
    setSelectedPlan(plan);
    setReadOnlyPlanDetail(true);
    setHistoryDetailOpen(false);
    setPlanHistory([]);
    setPlanRelatedWork([]);
    setPlanHistoryError("");
    setPlanHistoryLoading(true);
    try {
      const detail = await fetchPlannerPlanDetail(session?.token, plan.id);
      setSelectedPlan({ ...plan, ...detail.plan });
      setPlanHistory(detail.history || []);
      setPlanRelatedWork(detail.jobs || []);
    } catch (requestError) {
      setPlanHistoryError(
        requestError instanceof TypeError
          ? "Tidak dapat terhubung ke backend."
          : requestError.message || "Gagal memuat detail rencana."
      );
    } finally {
      setPlanHistoryLoading(false);
    }
  }

  async function submitPlanToSupervisor(plan) {
    if (!["draft", "revisi"].includes(plan.status)) return;
    const accepted = await confirm({
      variant: "send",
      title: "Kirim Rencana",
      description: `Kirim "${plan.judul}" kepada Supervisor untuk ditinjau?`,
      confirmText: "Kirim Rencana",
      cancelText: "Batal",
    });
    if (!accepted) return;
    setSubmittingPlanId(String(plan.id));
    setError("");
    setNotice("");
    try {
      const data = await submitPlannerPlan(session?.token, plan.id);
      setSelectedPlan(null);
      setNotice(data.message || "Rencana berhasil dikirim kepada Supervisor.");
      await loadDashboard();
    } catch (requestError) {
      setError(
        requestError instanceof TypeError
          ? "Tidak dapat terhubung ke backend. Pastikan server berjalan."
          : requestError.message || "Gagal mengirim rencana."
      );
    } finally {
      setSubmittingPlanId("");
    }
  }

  function requestPlanCancellation(plan) {
    if (!["draft", "revisi"].includes(plan.status)) return;
    setCancelPlan(plan);
    setCancelReason("");
    setError("");
  }

  async function submitPlanCancellation(event) {
    event.preventDefault();
    if (!cancelPlan || !cancelReason.trim()) return;
    const cancellationReason = await confirm({
      variant: "cancel",
      title: "Batalkan Rencana",
      description: `Batalkan rencana "${cancelPlan.judul}"? Tindakan ini membutuhkan alasan pembatalan.`,
      confirmText: "Batalkan Rencana",
      cancelText: "Kembali",
      requireReason: true,
      reasonLabel: "Alasan pembatalan",
      reasonPlaceholder: "Tuliskan alasan pembatalan...",
      loadingText: "Membatalkan...",
    });
    if (!cancellationReason) return;

    setCancellingPlanId(String(cancelPlan.id));
    setError("");
    setNotice("");
    try {
      const data = await cancelPlannerPlan(
        session?.token,
        cancelPlan.id,
        String(cancellationReason)
      );
      setCancelPlan(null);
      setCancelReason("");
      setNotice(data.message || "Rencana berhasil dibatalkan.");
      await loadDashboard();
    } catch (requestError) {
      setError(
        requestError instanceof TypeError
          ? "Tidak dapat terhubung ke backend. Pastikan server berjalan."
          : requestError.message || "Gagal membatalkan rencana."
      );
    } finally {
      setCancellingPlanId("");
    }
  }

  async function markNotificationRead(notification) {
    if (notification.dibaca_at) return;
    try {
      await markPlannerNotificationRead(session?.token, notification.id);
      setDashboard((current) => ({
        ...current,
        notifications: current.notifications.map((item) =>
          item.id === notification.id
            ? { ...item, dibaca_at: new Date().toISOString() }
            : item
        ),
      }));
    } catch (requestError) {
      setError(
        requestError instanceof TypeError
          ? "Tidak dapat terhubung ke backend."
          : requestError.message || "Gagal memperbarui notifikasi."
      );
    }
  }

  function closeEditor() {
    if (!saving) {
      const isPlanCreatePage = editor?.kind === "plan"
        && !editor.item
        && activeSection === "createPlan";
      setEditor(null);
      setForm({});
      if (isPlanCreatePage) setActiveSection("plans");
    }
  }

  function updateFormField(event) {
    const { name, value } = event.target;
    setForm((current) => {
      const updated = { ...current, [name]: value };
      if (name === "tgl_rencana_mulai" || name === "tgl_rencana_selesai") {
        updated.durasi_hari = calendarDayDuration(
          updated.tgl_rencana_mulai,
          updated.tgl_rencana_selesai
        );
      }
      return updated;
    });
  }

  async function savePlannerItem(event) {
    event.preventDefault();
    if (!editor) return;
    const accepted = await confirm({
      variant: "send",
      title: editor.item ? "Simpan Perubahan" : "Tambah Rencana",
      description: editor.item
        ? "Simpan perubahan pada data rencana ini?"
        : "Simpan data baru ke sistem?",
      confirmText: "Ya, Simpan",
      cancelText: "Batal",
      loadingText: "Menyimpan...",
    });
    if (!accepted) return;

    const isPlanCreatePage = editor.kind === "plan" && !editor.item;
    const payload = Object.fromEntries(planPayloadFields.map((field) => [
      field.name,
      field.name === "durasi_hari"
        ? Number(calendarDayDuration(form.tgl_rencana_mulai, form.tgl_rencana_selesai)) || null
        : field.type === "number"
        ? form[field.name] === "" ? null : Number(form[field.name])
        : form[field.name] || null,
    ]));
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const data = await savePlannerResource(
        session?.token,
        "plans",
        editor.item?.id,
        payload
      );
      setEditor(null);
      setForm({});
      if (isPlanCreatePage) setActiveSection("plans");
      setNotice(data.message || "Data berhasil disimpan.");
      await loadDashboard();
    } catch (requestError) {
      setError(requestError instanceof TypeError
        ? "Tidak dapat terhubung ke backend. Pastikan server berjalan."
        : requestError.message || "Gagal menyimpan data.");
    } finally {
      setSaving(false);
    }
  }

  async function deletePlannerItem(item) {
    const accepted = await confirm({
      variant: "delete",
      title: "Hapus Rencana",
      description: `Hapus "${item.judul}"? Tindakan ini tidak dapat dibatalkan.`,
      confirmText: "Hapus Data",
      cancelText: "Batal",
    });
    if (!accepted) return;

    const key = `plan-${item.id}`;
    setDeleting(key);
    setError("");
    setNotice("");
    try {
      const data = await deletePlannerResource(
        session?.token,
        "plans",
        item.id
      );
      setSelectedPlan(null);
      setNotice(data.message || "Data berhasil dihapus.");
      await loadDashboard();
    } catch (requestError) {
      setError(requestError instanceof TypeError
        ? "Tidak dapat terhubung ke backend. Pastikan server berjalan."
        : requestError.message || "Gagal menghapus data.");
    } finally {
      setDeleting("");
    }
  }

  function fieldOptions(field) {
    const options = dashboard.options;
    if (field.type === "origin") {
      return dashboard.plans
        .filter((item) => String(item.id) !== String(editor?.item?.id))
        .map((item) => ({ value: item.id, label: item.judul }));
    }
    if (field.type === "jenisPekerjaan") {
      const activeTypes = options.jenisPekerjaan.map((item) => ({
        value: item.id,
        label: `${item.kode} — ${item.nama}`,
      }));
      const currentType = editor?.kind === "plan" && editor.item
        ? editor.item
        : null;
      if (currentType && !activeTypes.some((item) => String(item.value) === String(currentType.jenis_id))) {
        activeTypes.push({
          value: currentType.jenis_id,
          label: `${currentType.jenis_kode || "LEGACY"} — ${currentType.jenis_pekerjaan} (legacy)`,
        });
      }
      return activeTypes;
    }
    if (field.type === "fungsi" || field.type === "prioritas") {
      return options[field.type].map((item) => ({ value: item.id, label: item.nama }));
    }
    if (field.type === "staff") {
      return options.staff.map((item) => ({ value: item.id, label: `${item.nama} (@${item.username})` }));
    }
    return (field.options || []).map((value) => ({
      value,
      label: enumLabel(value),
    }));
  }

  function renderEditorField(field) {
    const options = fieldOptions(field);
    return (
      <label className={field.wide || field.type === "textarea" ? "wide" : ""} key={field.name}>
        <span>{field.label}{field.required && <b>*</b>}</span>
        {field.type === "textarea" ? (
          <textarea
            name={field.name}
            value={form[field.name] || ""}
            onChange={updateFormField}
            required={field.required}
            maxLength={field.maxLength}
          />
        ) : field.type === "select" || !["text", "number", "date"].includes(field.type) ? (
          <select
            name={field.name}
            value={form[field.name] || ""}
            onChange={updateFormField}
            required={field.required}
          >
            <option value="">{`Pilih ${field.label.toLowerCase()}`}</option>
            {options.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        ) : (
          <input
            name={field.name}
            type={field.type}
            value={form[field.name] || ""}
            onChange={updateFormField}
            required={field.required}
            readOnly={editor.kind === "plan" && field.name === "durasi_hari"}
            maxLength={field.maxLength}
            min={field.name === "tgl_rencana_selesai"
              ? form.tgl_rencana_mulai || undefined
              : field.min}
            max={field.max}
            step={field.type === "number" ? "1" : undefined}
          />
        )}
      </label>
    );
  }

  const summary = dashboard.summary;
  const workspace = {
    dashboard,
    setDashboard,
    planQuery,
    setPlanQuery,
    loading,
    setLoading,
    error,
    setError,
    sidebarOpen,
    setSidebarOpen,
    activeSection,
    setActiveSection,
    planMenuOpen,
    setPlanMenuOpen,
    planFilters,
    setPlanFilters,
    planFilterDraft,
    setPlanFilterDraft,
    planPage,
    setPlanPage,
    selectedPlan,
    setSelectedPlan,
    readOnlyPlanDetail,
    historyDetailOpen,
    setHistoryDetailOpen,
    planHistory,
    setPlanHistory,
    planRelatedWork,
    setPlanRelatedWork,
    historyFilters,
    setHistoryFilters,
    historyPage,
    setHistoryPage,
    planHistoryLoading,
    setPlanHistoryLoading,
    planHistoryError,
    setPlanHistoryError,
    submittingPlanId,
    setSubmittingPlanId,
    cancelPlan,
    setCancelPlan,
    cancelReason,
    setCancelReason,
    cancellingPlanId,
    setCancellingPlanId,
    notificationsOpen,
    setNotificationsOpen,
    editor,
    setEditor,
    form,
    setForm,
    saving,
    setSaving,
    deleting,
    setDeleting,
    notice,
    setNotice,
    today,
    userName,
    activePageTitle,
    loadDashboard,
    planYearOptions,
    filteredPlans,
    historyYearOptions,
    filteredHistoryPlans,
    historyStatusCounts,
    planStatusCounts,
    planStatusTotal,
    donutStops,
    planStatusDonut,
    maxPlanStatusCount,
    recentPlans,
    unreadNotifications,
    planPageCount,
    currentPlanPage,
    planPageWindowStart,
    planPageNumbers,
    paginatedPlans,
    planRangeStart,
    planRangeEnd,
    historyPageCount,
    currentHistoryPage,
    paginatedHistoryPlans,
    historyRangeStart,
    historyRangeEnd,
    selectedPlanPic,
    latestRevisionNote,
    monitoredPlans,
    planTimeline,
    monitoringSummary,
    dashboardOverview,
    goToSection,
    openCreate,
    openEdit,
    openPlanDetails,
    openMonitoringDetails,
    openHistoryDetails,
    submitPlanToSupervisor,
    requestPlanCancellation,
    submitPlanCancellation,
    markNotificationRead,
    closeEditor,
    updateFormField,
    savePlannerItem,
    deletePlannerItem,
    fieldOptions,
    renderEditorField,
    planFieldGroups,
    summary,
    session,
    onLogout,
    todayLabel,
    PLAN_PAGE_SIZE,
    DEFAULT_PLAN_FILTERS,
    planFields
  };

  return (
    <PlannerWorkspaceProvider value={workspace}>
    <div className="planner-dashboard">
      <UnifiedSidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        roleLabel="Planner"
        userName={userName}
        onLogout={onLogout}
        menuItems={[
          { key: "dashboard", label: "Dashboard", Icon: LayoutDashboard, active: activeSection === "dashboard", onClick: () => goToSection("dashboard") },
          {
            key: "plans",
            label: "Rencana Pekerjaan",
            Icon: ClipboardList,
            active: activeSection === "createPlan" ||
              (activeSection === "plans" && planFilters.status !== "history"),
            chevron: true,
            expanded: planMenuOpen,
            onClick: () => {
              if (planMenuOpen) {
                setPlanMenuOpen(false);
                return;
              }
              setPlanMenuOpen(true);
              setActiveSection("plans");
              setPlanFilters((current) => (
                current.status === "history"
                  ? { ...DEFAULT_PLAN_FILTERS }
                  : current
              ));
              setPlanFilterDraft((current) => (
                current.status === "history"
                  ? { ...DEFAULT_PLAN_FILTERS }
                  : current
              ));
              setPlanPage(1);
              setSidebarOpen(false);
            },
            children: [
              {
                key: "all-plans",
                label: "Semua Rencana",
                active: activeSection === "plans" && planFilters.status === "all",
                onClick: () => {
                  setPlanFilters({ ...DEFAULT_PLAN_FILTERS });
                  setPlanFilterDraft({ ...DEFAULT_PLAN_FILTERS });
                  setPlanPage(1);
                  setActiveSection("plans");
                  setPlanMenuOpen(true);
                  setSidebarOpen(false);
                },
              },
              {
                key: "create-plan",
                label: "Buat Rencana",
                active: activeSection === "createPlan",
                onClick: openCreate,
              },
            ],
          },
          { key: "monitoring", label: "Monitoring Rencana", Icon: ClipboardCheck, active: activeSection === "monitoring", onClick: () => goToSection("monitoring") },
          {
            key: "history",
            label: "Riwayat Rencana",
            Icon: History,
            active: activeSection === "plans" && planFilters.status === "history",
            onClick: () => {
              const historyFilters = { ...DEFAULT_PLAN_FILTERS, status: "history" };
              setPlanFilters(historyFilters);
              setPlanFilterDraft(historyFilters);
              setPlanPage(1);
              setPlanMenuOpen(false);
              setActiveSection("plans");
              setSidebarOpen(false);
            },
          },
          { key: "evaluation", label: "Evaluasi & Rekomendasi", Icon: ClipboardCheck, active: activeSection === "evaluation", onClick: () => goToSection("evaluation") },
          { key: "reports", label: "Laporan", Icon: FileText, active: activeSection === "reports", onClick: () => goToSection("reports") },
          { key: "profile", label: "Profil", Icon: UserRound, active: activeSection === "profile", onClick: () => goToSection("profile") },
        ]}
      />

      <main className="planner-main" id="dashboard">
        <header className="planner-topbar">
          <div className="planner-top-left">
            <button
              className="planner-icon-button planner-mobile-menu"
              type="button"
              aria-label="Buka navigasi"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={19} />
            </button>
            {activePageTitle && (
              <strong className="planner-topbar-page-title">{activePageTitle}</strong>
            )}
          </div>
          <div className="planner-top-actions">
            <span className="planner-date"><CalendarDays size={16} /> {todayLabel}</span>
            <button
              className="planner-icon-button planner-notification"
              type="button"
              title="Notifikasi Rencana Pekerjaan"
              aria-expanded={notificationsOpen}
              onClick={() => setNotificationsOpen((open) => !open)}
            >
              <Bell size={18} />
              {unreadNotifications > 0 && <i>{unreadNotifications > 9 ? "9+" : unreadNotifications}</i>}
            </button>
            {notificationsOpen && (
              <div className="planner-notification-popover">
                <div className="planner-notification-heading">
                  <strong>Notifikasi</strong>
                  <span>{formatCount(unreadNotifications)} belum dibaca</span>
                </div>
                {dashboard.notifications.length === 0 ? (
                  <p className="planner-notification-empty">Belum ada notifikasi.</p>
                ) : dashboard.notifications.map((notification) => (
                  <button
                    type="button"
                    className={`planner-notification-item${notification.dibaca_at ? "" : " unread"}`}
                    key={notification.id}
                    onClick={async () => {
                      await markNotificationRead(notification);
                      setNotificationsOpen(false);
                      goToSection("plans");
                      const plan = dashboard.plans.find(
                        (item) => String(item.id) === String(notification.rencana_id)
                      );
                      if (plan) openPlanDetails(plan);
                    }}
                  >
                    <span>{notification.pesan}</span>
                    <small>{formatDate(notification.created_at)}</small>
                  </button>
                ))}
              </div>
            )}
            <div className="planner-top-user">
              <div className="planner-avatar">{initials(userName)}</div>
              <div><strong>{userName}</strong><span>PLANNER</span></div>
            </div>
          </div>
        </header>

        <div className={`planner-content ${["plans", "createPlan"].includes(activeSection) ? "planner-content-plans" : ""}`}>
          {error && activeSection !== "createPlan" && (
            <div className="planner-error" role="alert">
              <div><strong>Dashboard belum dapat dimuat</strong><span>{error}</span></div>
              <button type="button" onClick={loadDashboard}>Coba lagi</button>
            </div>
          )}
          {notice && <div className="planner-notice" role="status">{notice}</div>}

          {activeSection === "dashboard" && <PlannerDashboardPage />}

          {activeSection === "evaluation" && <EvaluasiRekomendasi />}

          {activeSection === "reports" && <Laporan />}

          {activeSection === "profile" && <Profil />}

          <div className="planner-workspace">
            {activeSection === "plans" && <RencanaPekerjaan />}
            {activeSection === "createPlan" && editor?.kind === "plan" && !editor.item && <BuatRencana />}
          </div>

          {activeSection === "timeline" && <JadwalRencana />}

          {activeSection === "monitoring" && <MonitoringRencana />}

          {activeSection === "dashboard" && (
            <footer className="planner-footer">
              SIMON · Sistem Informasi Monitoring
            </footer>
          )}
        </div>
        {editor && !(editor.kind === "plan" && !editor.item && activeSection === "createPlan") && (
          <div className="planner-modal-backdrop" onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeEditor();
          }}>
            <section
              className="planner-modal planner-plan-editor-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="planner-modal-title"
            >
              <div className="planner-modal-heading">
                <div>
                  <h2 id="planner-modal-title">
                    {editor.item ? "Ubah" : "Tambah"} Rencana Pekerjaan
                  </h2>
                  <p>Lengkapi data rencana pekerjaan.</p>
                </div>
                <button type="button" className="planner-modal-close" onClick={closeEditor} disabled={saving} aria-label="Tutup formulir">
                  <X size={18} />
                </button>
              </div>
              <form className="planner-form" onSubmit={savePlannerItem}>
                <div className="planner-plan-form-sections">
                  {planFieldGroups.map((group) => (
                    <fieldset className="planner-plan-form-section" key={group.title}>
                      <legend>{group.title}</legend>
                      <div className="planner-plan-form-grid">
                        {group.fields.map((name) =>
                          renderEditorField(planFields.find((field) => field.name === name))
                        )}
                      </div>
                    </fieldset>
                  ))}
                </div>
                {error && <div className="planner-form-error wide" role="alert">{error}</div>}
                <div className="planner-form-actions wide">
                  <button type="button" onClick={closeEditor} disabled={saving}>Batal</button>
                  <button type="submit" disabled={saving}>
                    {saving
                      ? "Menyimpan..."
                      : editor.item ? "Simpan Perubahan" : "Simpan Draft"}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
        {cancelPlan && (
          <div
            className="planner-modal-backdrop"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !cancellingPlanId) {
                setCancelPlan(null);
                setCancelReason("");
                setError("");
              }
            }}
          >
            <section className="planner-modal planner-cancel-modal" role="dialog" aria-modal="true" aria-labelledby="planner-cancel-title">
              <div className="planner-modal-heading">
                <div>
                  <h2 id="planner-cancel-title">Batalkan rencana</h2>
                  <p>{cancelPlan.judul}</p>
                </div>
                <button
                  type="button"
                  className="planner-modal-close"
                  onClick={() => {
                    setCancelPlan(null);
                    setCancelReason("");
                    setError("");
                  }}
                  disabled={Boolean(cancellingPlanId)}
                  aria-label="Tutup formulir pembatalan"
                >
                  <X size={18} />
                </button>
              </div>
              <form className="planner-form" onSubmit={submitPlanCancellation}>
                <label className="wide">
                  <span>Alasan pembatalan<b>*</b></span>
                  <textarea
                    value={cancelReason}
                    onChange={(event) => setCancelReason(event.target.value)}
                    required
                    maxLength={255}
                    rows={4}
                    autoFocus
                  />
                </label>
                {error && <div className="planner-form-error wide" role="alert">{error}</div>}
                <div className="planner-form-actions wide">
                  <button
                    type="button"
                    onClick={() => {
                      setCancelPlan(null);
                      setCancelReason("");
                      setError("");
                    }}
                    disabled={Boolean(cancellingPlanId)}
                  >
                    Kembali
                  </button>
                  <button type="submit" className="planner-cancel-submit" disabled={Boolean(cancellingPlanId) || !cancelReason.trim()}>
                    {cancellingPlanId ? "Membatalkan..." : "Konfirmasi Pembatalan"}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
        {selectedPlan && historyDetailOpen && (
          <div
            className="planner-modal-backdrop"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setSelectedPlan(null);
            }}
          >
            <section className="planner-modal planner-history-detail-modal" role="dialog" aria-modal="true" aria-labelledby="planner-history-detail-title">
              <div className="planner-modal-heading">
                <div>
                  <span className="planner-history-eyebrow">ARSIP PENGAJUAN</span>
                  <h2 id="planner-history-detail-title">{selectedPlan.judul}</h2>
                    <p>{selectedPlan.rencana || "Rencana lama"} · {selectedPlan.nomor_rencana || "Nomor belum tersedia"}</p>
                </div>
                <div className="planner-plan-detail-heading-actions">
                  <span className={`planner-status status-${selectedPlan.status}`}>{statusLabel(selectedPlan.status)}</span>
                  <button type="button" className="planner-modal-close" onClick={() => setSelectedPlan(null)} aria-label="Tutup riwayat rencana">
                    <X size={18} />
                  </button>
                </div>
              </div>

              <section className="planner-history-detail-section">
                <h3>Informasi Rencana</h3>
                <dl className="planner-history-detail-grid">
                  <div><dt>Judul</dt><dd>{selectedPlan.judul}</dd></div>
                  <div><dt>Rencana</dt><dd>{selectedPlan.rencana || enumLabel(selectedPlan.tipe_rencana)}</dd></div>
                  <div><dt>Jenis</dt><dd>{selectedPlan.jenis_pekerjaan || "—"}</dd></div>
                  <div><dt>Fungsi</dt><dd>{selectedPlan.fungsi || "—"}</dd></div>
                  <div><dt>Prioritas</dt><dd>{selectedPlan.prioritas || "—"}</dd></div>
                  <div><dt>PIC Awal</dt><dd>{selectedPlan.pic_awal_nama || selectedPlanPic?.nama || "Belum ditentukan"}</dd></div>
                  <div><dt>Tahun Rencana</dt><dd>{selectedPlan.tahun_rencana || "—"}</dd></div>
                  <div><dt>Tanggal Rencana Mulai</dt><dd>{formatDate(selectedPlan.tgl_rencana_mulai)}</dd></div>
                  <div><dt>Tanggal Rencana Selesai</dt><dd>{formatDate(selectedPlan.tgl_rencana_selesai)}</dd></div>
                  <div><dt>Durasi</dt><dd>{formatCount(selectedPlan.durasi_hari)} hari kalender</dd></div>
                  <div><dt>Dibuat</dt><dd>{formatDate(selectedPlan.created_at)}</dd></div>
                </dl>
                <div className="planner-history-request-note">
                  <strong>Dasar Permintaan</strong>
                  <p>{selectedPlan.dasar_permintaan || "Tidak ada dasar permintaan yang tercatat."}</p>
                </div>
              </section>

              <section className="planner-history-detail-section">
                <h3>Informasi Pengajuan</h3>
                <dl className="planner-history-detail-grid">
                  <div><dt>Tanggal Dibuat</dt><dd>{formatDate(selectedPlan.created_at)}</dd></div>
                  <div><dt>Dikirim ke Supervisor</dt><dd>{formatDate(selectedPlan.tgl_dikirim_supervisor)}</dd></div>
                  <div><dt>Tanggal Persetujuan</dt><dd>{formatDate(selectedPlan.tgl_persetujuan)}</dd></div>
                </dl>
              </section>

              <section className="planner-history-detail-section">
                <h3>Informasi Supervisor</h3>
                <dl className="planner-history-detail-grid">
                  <div><dt>Supervisor</dt><dd>{selectedPlan.supervisor_nama || "Belum tercatat dalam riwayat pemeriksaan."}</dd></div>
                </dl>
              </section>

              <section className="planner-history-detail-section">
                <h3>Timeline Riwayat Aktivitas</h3>
                {planHistoryLoading ? (
                  <p className="planner-history-detail-message">Memuat aktivitas riwayat...</p>
                ) : planHistoryError ? (
                  <p className="planner-history-detail-message" role="alert">{planHistoryError}</p>
                ) : planHistory.length === 0 ? (
                  <p className="planner-history-detail-message">Belum ada catatan aktivitas untuk rencana ini.</p>
                ) : (
                  <ol className="planner-history-timeline">
                    {planHistory.slice().reverse().map((entry) => (
                      <li key={entry.id} className={`history-event-${entry.status_baru}`}>
                        <span className="planner-history-timeline-dot" />
                        <div>
                          <div className="planner-history-event-heading">
                            <strong>{entry.status_lama ? `${statusLabel(entry.status_lama)} → ${statusLabel(entry.status_baru)}` : statusLabel(entry.status_baru)}</strong>
                            <time>{formatDate(entry.created_at)}</time>
                          </div>
                          <span className="planner-history-event-actor">{entry.diubah_oleh || "Pengguna tidak tersedia"}</span>
                          {entry.catatan && <p>{entry.catatan}</p>}
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </section>

              <section className="planner-history-detail-section">
                <h3>Catatan atau Alasan Revisi</h3>
                {planHistory.filter((entry) => entry.status_baru === "revisi" && entry.catatan).length ? (
                  <div className="planner-history-revision-notes">
                    {planHistory
                      .filter((entry) => entry.status_baru === "revisi" && entry.catatan)
                      .map((entry) => (
                        <article key={entry.id}>
                          <div><strong>{entry.diubah_oleh || "Supervisor"}</strong><time>{formatDate(entry.created_at)}</time></div>
                          <p>{entry.catatan}</p>
                        </article>
                      ))}
                  </div>
                ) : (
                  <p className="planner-history-detail-message">
                    {planHistoryLoading ? "Memuat catatan..." : "Tidak ada catatan revisi yang tercatat."}
                  </p>
                )}
              </section>

              <section className="planner-history-detail-section">
                <h3>Riwayat Perubahan Status</h3>
                {planHistoryLoading ? (
                  <p className="planner-history-detail-message">Memuat perubahan status...</p>
                ) : planHistory.length === 0 ? (
                  <p className="planner-history-detail-message">Belum ada perubahan status yang tercatat.</p>
                ) : (
                  <div className="planner-history-status-list">
                    {planHistory.map((entry) => (
                      <div key={entry.id}>
                        <span>{entry.status_lama ? `${statusLabel(entry.status_lama)} → ` : ""}{statusLabel(entry.status_baru)}</span>
                        <small>{formatDate(entry.created_at)} · {entry.diubah_oleh || "Pengguna tidak tersedia"}</small>
                      </div>
                    ))}
                  </div>
                )}
              </section>
              <RelatedPlanWork jobs={planRelatedWork} loading={planHistoryLoading} error={planHistoryError} />
              <div className="planner-form-actions planner-history-detail-actions">
                <button type="button" onClick={() => setSelectedPlan(null)}>Tutup Riwayat</button>
              </div>
            </section>
          </div>
        )}
        {selectedPlan && !historyDetailOpen && (
          <div
            className="planner-modal-backdrop"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setSelectedPlan(null);
            }}
          >
            <section
              className={`planner-modal planner-plan-detail-modal${readOnlyPlanDetail ? " is-monitoring-readonly" : ""}`}
              role="dialog"
              aria-modal="true"
              aria-labelledby="planner-plan-detail-title"
            >
              <div className="planner-modal-heading">
                <div>
                  <span className="planner-plan-detail-code">Rencana #{selectedPlan.id}</span>
                  <h2 id="planner-plan-detail-title">{selectedPlan.judul}</h2>
                  <p>{selectedPlan.rencana || "Rencana lama"} · {selectedPlan.jenis_pekerjaan}</p>
                </div>
                <div className="planner-plan-detail-heading-actions">
                  <span className={`planner-status status-${selectedPlan.status}`}>
                    {statusLabel(selectedPlan.status)}
                  </span>
                  <button
                    type="button"
                    className="planner-modal-close"
                    onClick={() => setSelectedPlan(null)}
                    aria-label="Tutup detail rencana"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {readOnlyPlanDetail ? (
                <section className="planner-monitoring-detail-section">
                  <h3>Informasi Perencanaan</h3>
                  <dl className="planner-plan-detail-grid">
                    <div><dt>Rencana</dt><dd>{selectedPlan.rencana || "—"}</dd></div>
                    <div><dt>Judul</dt><dd>{selectedPlan.judul || "—"}</dd></div>
                    <div><dt>Prioritas</dt><dd>{selectedPlan.prioritas || "—"}</dd></div>
                    <div><dt>Jenis</dt><dd>{selectedPlan.jenis_pekerjaan || "—"}</dd></div>
                    <div><dt>Fungsi</dt><dd>{selectedPlan.fungsi || "Belum ditentukan"}</dd></div>
                    <div><dt>Dasar Permintaan</dt><dd>{selectedPlan.dasar_permintaan || "Belum diisi."}</dd></div>
                    <div><dt>Divisi</dt><dd>{selectedPlan.divisi_nama || "—"}</dd></div>
                    <div><dt>Planner Penanggung Jawab</dt><dd>{selectedPlan.pengelola_nama || "—"}</dd></div>
                    <div><dt>PIC Awal</dt><dd>{selectedPlan.pic_awal_nama || selectedPlanPic?.nama || "Belum ditentukan"}</dd></div>
                  </dl>
                </section>
              ) : (
                <dl className="planner-plan-detail-grid">
                  <div><dt>Rencana</dt><dd>{selectedPlan.rencana || enumLabel(selectedPlan.tipe_rencana) || "—"}</dd></div>
                  <div><dt>Tahun Rencana</dt><dd>{selectedPlan.tahun_rencana || "—"}</dd></div>
                  <div><dt>Fungsi</dt><dd>{selectedPlan.fungsi || "Belum ditentukan"}</dd></div>
                  <div><dt>Prioritas</dt><dd>{selectedPlan.prioritas || "—"}</dd></div>
                  <div><dt>PIC awal</dt><dd>{selectedPlan.pic_awal_nama || selectedPlanPic?.nama || "Belum ditentukan"}</dd></div>
                  <div><dt>Jenis</dt><dd>{selectedPlan.jenis_pekerjaan || "—"}</dd></div>
                  <div><dt>Tanggal mulai</dt><dd>{formatDate(selectedPlan.tgl_rencana_mulai)}</dd></div>
                  <div><dt>Target selesai</dt><dd>{formatDate(selectedPlan.tgl_rencana_selesai)}</dd></div>
                  <div><dt>Durasi</dt><dd>{formatCount(selectedPlan.durasi_hari)} hari</dd></div>
                  <div><dt>Pekerjaan terkait</dt><dd>{formatCount(selectedPlan.jumlah_pekerjaan)} pekerjaan</dd></div>
                  <div><dt>Progres rata-rata</dt><dd>{Number(selectedPlan.rata_progres) || 0}%</dd></div>
                </dl>
              )}

              {readOnlyPlanDetail && (
                <section className="planner-monitoring-detail-section">
                  <h3>Jadwal Perencanaan</h3>
                  <dl className="planner-plan-detail-grid">
                    <div><dt>Tanggal Rencana Mulai</dt><dd>{formatDate(selectedPlan.tgl_rencana_mulai)}</dd></div>
                    <div><dt>Tanggal Rencana Selesai</dt><dd>{formatDate(selectedPlan.tgl_rencana_selesai)}</dd></div>
                    <div><dt>Durasi Hari Kalender</dt><dd>{formatCount(selectedPlan.durasi_hari)} hari</dd></div>
                  </dl>
                  <p className={`planner-monitoring-delay${selectedPlanOverdue ? " is-overdue" : ""}`}>
                    {selectedPlanOverdue
                      ? "Terlambat: tanggal rencana selesai telah terlewati dan pekerjaan belum seluruhnya selesai serta terverifikasi."
                      : "Tidak terlambat berdasarkan tanggal rencana selesai."}
                  </p>
                </section>
              )}

              {!readOnlyPlanDetail && <div className="planner-plan-detail-notes">
                <article><h3>Ruang lingkup</h3><p>{selectedPlan.ruang_lingkup || "Belum diisi."}</p></article>
                <article><h3>Target</h3><p>{selectedPlan.target || "Belum diisi."}</p></article>
                <article><h3>Dasar permintaan</h3><p>{selectedPlan.dasar_permintaan || "Belum diisi."}</p></article>
                {selectedPlan.alasan_batal && (
                  <article><h3>Alasan pembatalan</h3><p>{selectedPlan.alasan_batal}</p></article>
                )}
                {latestRevisionNote?.catatan && (
                  <article className="planner-revision-note">
                    <h3>Catatan revisi Supervisor</h3>
                    <p>{latestRevisionNote.catatan}</p>
                  </article>
                )}
              </div>}

              <section className={`planner-plan-history${readOnlyPlanDetail ? " planner-monitoring-detail-section" : ""}`} aria-label="Riwayat perubahan status">
                <h3>{readOnlyPlanDetail ? "Riwayat Persetujuan dan Status" : "Riwayat Status"}</h3>
                {readOnlyPlanDetail && selectedPlan.alasan_batal && (
                  <p className="planner-monitoring-status-note"><strong>Alasan pembatalan:</strong> {selectedPlan.alasan_batal}</p>
                )}
                {readOnlyPlanDetail && latestRevisionNote?.catatan && (
                  <p className="planner-monitoring-status-note"><strong>Catatan revisi Supervisor:</strong> {latestRevisionNote.catatan}</p>
                )}
                {planHistoryLoading ? (
                  <p>Memuat riwayat status...</p>
                ) : planHistoryError ? (
                  <p role="alert">{planHistoryError}</p>
                ) : planHistory.length === 0 ? (
                  <p>Belum ada riwayat status.</p>
                ) : (
                  <ol>
                    {planHistory.map((entry) => (
                      <li key={entry.id}>
                        <div>
                          <strong>{entry.status_lama ? `${statusLabel(entry.status_lama)} → ` : ""}{statusLabel(entry.status_baru)}</strong>
                          <small>{entry.diubah_oleh || "Pengguna"} · {formatDate(entry.created_at)}</small>
                          {entry.catatan && <p>{entry.catatan}</p>}
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
              <RelatedPlanWork jobs={planRelatedWork} loading={planHistoryLoading} error={planHistoryError} />

              <div className="planner-form-actions planner-plan-detail-actions">
                <button type="button" onClick={() => setSelectedPlan(null)}>{readOnlyPlanDetail ? "Tutup Detail" : "Tutup"}</button>
                {!readOnlyPlanDetail && ["draft", "revisi"].includes(selectedPlan.status) && (
                  <>
                    <button
                      type="button"
                      onClick={() => submitPlanToSupervisor(selectedPlan)}
                      disabled={submittingPlanId === String(selectedPlan.id)}
                    >
                      <Send size={14} /> {submittingPlanId === String(selectedPlan.id) ? "Mengirim..." : "Kirim ke Supervisor"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const plan = selectedPlan;
                        setSelectedPlan(null);
                        openEdit(plan);
                      }}
                    >
                      <Pencil size={14} /> Edit rencana
                    </button>
                    <button
                      type="button"
                      className="danger"
                      onClick={() => deletePlannerItem(selectedPlan)}
                      disabled={deleting === `plan-${selectedPlan.id}`}
                    >
                      <Trash2 size={14} /> Hapus rencana
                    </button>
                  </>
                )}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
    </PlannerWorkspaceProvider>
  );
}