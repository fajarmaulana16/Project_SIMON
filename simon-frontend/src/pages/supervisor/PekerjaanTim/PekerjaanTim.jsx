import { useMemo, useState } from "react";
import {
  AlertTriangle,
  BriefcaseBusiness,
  CheckCircle2,
  Clock3,
  FileText,
  RotateCcw,
  Search,
} from "lucide-react";
import { formatCount, formatDate, statusLabel } from "../../../utils/supervisorFormatters";
import "./PekerjaanTim.css";

const PAGE_SIZE = 10;

const statusOptions = [
  ["belum_dimulai", "Belum Dimulai"],
  ["berjalan", "Sedang Berjalan"],
  ["tertunda", "Tertunda"],
  ["menunggu_evaluasi", "Menunggu Evaluasi"],
  ["selesai", "Selesai"],
  ["dibatalkan", "Dibatalkan"],
];

function progressValue(task) {
  const value = Number(task.progres_terbaru ?? task.progres_terakhir ?? task.progres_terverifikasi ?? 0);
  return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
}

function deadlineDays(value) {
  const dateText = String(value || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText)) return null;
  const [year, month, day] = dateText.split("-").map(Number);
  const due = Date.UTC(year, month - 1, day);
  const today = new Date();
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((due - now) / 86400000);
}

function isLate(task) {
  const remaining = deadlineDays(task.deadline);
  return remaining !== null &&
    remaining < 0 &&
    !["selesai", "dibatalkan"].includes(task.status);
}

function calendarDuration(task) {
  if (task.durasi_hari) return Number(task.durasi_hari);
  const start = String(task.tgl_rencana_mulai || "").slice(0, 10);
  const end = String(task.tgl_rencana_selesai || "").slice(0, 10);
  if (!start || !end) return null;
  const startDate = new Date(`${start}T00:00:00`);
  const endDate = new Date(`${end}T00:00:00`);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) return null;
  return Math.max(1, Math.round((endDate - startDate) / 86400000) + 1);
}

function planName(task) {
  return task.nama_rencana || task.rencana || task.judul_rencana ||
    (task.rencana_id ? `Rencana #${task.rencana_id}` : "Pekerjaan mandiri");
}

export default function PekerjaanTim({
  loading,
  error,
  tasks,
  summary,
  priorities,
  onOpenTask,
}) {
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({
    staff: "",
    priority: "",
    type: "",
    function: "",
    status: "",
    deadlineFrom: "",
    deadlineTo: "",
  });
  const [page, setPage] = useState(1);

  const staffOptions = useMemo(() => {
    const map = new Map();
    tasks.forEach((task) => {
      if (task.staff_id !== null && task.staff_id !== undefined) {
        map.set(String(task.staff_id), task.staff_nama || "Staff");
      }
    });
    return [...map.entries()].map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, "id"));
  }, [tasks]);

  const typeOptions = useMemo(() => [...new Set(tasks.map((task) => task.jenis_pekerjaan).filter(Boolean))].sort(), [tasks]);
  const functionOptions = useMemo(() => [...new Set(tasks.map((task) => task.fungsi).filter(Boolean))].sort(), [tasks]);

  const filteredTasks = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("id-ID");
    return tasks.filter((task) => {
      const deadline = String(task.deadline || "").slice(0, 10);
      const matchesSearch = !query || [
        task.nama_pekerjaan,
        task.kode,
        task.staff_nama,
        task.dasar_permintaan,
        task.deskripsi,
        planName(task),
      ].some((value) => String(value || "").toLocaleLowerCase("id-ID").includes(query));

      return matchesSearch &&
        (!filters.staff || String(task.staff_id) === filters.staff) &&
        (!filters.priority || String(task.prioritas_id) === filters.priority) &&
        (!filters.type || task.jenis_pekerjaan === filters.type) &&
        (!filters.function || task.fungsi === filters.function) &&
        (!filters.status || task.status === filters.status) &&
        (!filters.deadlineFrom || deadline >= filters.deadlineFrom) &&
        (!filters.deadlineTo || deadline <= filters.deadlineTo);
    });
  }, [tasks, search, filters]);

  const pageCount = Math.max(1, Math.ceil(filteredTasks.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visibleTasks = filteredTasks.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const hasActiveFilters = Boolean(search.trim() || Object.values(filters).some(Boolean));
  const hasStats = summary && summary.total_pekerjaan !== undefined && !error;

  function updateFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  }

  function resetFilters() {
    setSearch("");
    setFilters({
      staff: "",
      priority: "",
      type: "",
      function: "",
      status: "",
      deadlineFrom: "",
      deadlineTo: "",
    });
    setPage(1);
  }

  const stats = [
    { key: "total_pekerjaan", label: "Total Pekerjaan", Icon: BriefcaseBusiness, tone: "blue" },
    { key: "pekerjaan_belum_dimulai", label: "Belum Dimulai", Icon: Clock3, tone: "amber" },
    { key: "pekerjaan_berjalan", label: "Sedang Berjalan", Icon: CheckCircle2, tone: "teal" },
    { key: "menunggu_verifikasi", label: "Menunggu Verifikasi", Icon: FileText, tone: "violet" },
    { key: "pekerjaan_selesai", label: "Selesai", Icon: CheckCircle2, tone: "green" },
    { key: "pekerjaan_terlambat", label: "Terlambat", Icon: AlertTriangle, tone: "rose" },
  ];

  return (
    <div className="supervisor-module-view supervisor-module-tasks">
      <section className="supervisor-task-stats" aria-label="Statistik pekerjaan tim">
        {stats.map(({ key, label, Icon, tone }) => (
          <article className={`supervisor-task-stat supervisor-task-stat-${tone}`} key={key}>
            <span className="supervisor-task-stat-icon"><Icon size={19} /></span>
            <div>
              <span>{label}</span>
              <strong>{loading || !hasStats ? "—" : formatCount(summary[key] ?? 0)}</strong>
            </div>
          </article>
        ))}
      </section>

      <section className="planner-panel sd-panel supervisor-task-panel">
        <div className="supervisor-task-controls">
          <label className="supervisor-task-search">
            <Search size={16} />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Cari judul, kode, Staff/PIC, atau dasar permintaan"
              aria-label="Cari pekerjaan"
            />
          </label>
          <div className="supervisor-task-filters">
            <label><span>PIC/Staff</span><select value={filters.staff} onChange={(e) => updateFilter("staff", e.target.value)}><option value="">Semua Staff</option>{staffOptions.map((staff) => <option key={staff.id} value={staff.id}>{staff.name}</option>)}</select></label>
            <label><span>Prioritas</span><select value={filters.priority} onChange={(e) => updateFilter("priority", e.target.value)}><option value="">Semua prioritas</option>{priorities.map((priority) => <option key={priority.id} value={priority.id}>{priority.nama}</option>)}</select></label>
            <label><span>Jenis pekerjaan</span><select value={filters.type} onChange={(e) => updateFilter("type", e.target.value)}><option value="">Semua jenis</option>{typeOptions.map((type) => <option key={type} value={type}>{type}</option>)}</select></label>
            <label><span>Fungsi</span><select value={filters.function} onChange={(e) => updateFilter("function", e.target.value)}><option value="">Semua fungsi</option>{functionOptions.map((func) => <option key={func} value={func}>{func}</option>)}</select></label>
            <label><span>Status</span><select value={filters.status} onChange={(e) => updateFilter("status", e.target.value)}><option value="">Semua status</option>{statusOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <label><span>Deadline dari</span><input type="date" value={filters.deadlineFrom} onChange={(e) => updateFilter("deadlineFrom", e.target.value)} /></label>
            <label><span>Deadline sampai</span><input type="date" value={filters.deadlineTo} onChange={(e) => updateFilter("deadlineTo", e.target.value)} /></label>
            <button type="button" className="supervisor-task-reset" onClick={resetFilters} disabled={!hasActiveFilters}><RotateCcw size={14} />Reset Filter</button>
          </div>
        </div>

        {loading ? (
          <div className="sd-empty">Memuat pekerjaan tim...</div>
        ) : error ? (
          <div className="sd-empty" role="alert">Pekerjaan tidak dapat dimuat. Gunakan tombol Coba lagi di bagian atas halaman.</div>
        ) : visibleTasks.length === 0 ? (
          <div className="sd-empty">{hasActiveFilters ? "Tidak ada pekerjaan yang sesuai dengan pencarian atau filter." : "Belum ada pekerjaan dalam pengawasan Anda."}</div>
        ) : (
          <div className="supervisor-task-table-wrap">
            <table className="supervisor-task-table">
              <thead>
                <tr>
                  <th>No.</th>
                  <th>Prioritas</th>
                  <th>Rencana</th>
                  <th>Jenis</th>
                  <th>Fungsi</th>
                  <th>Judul Pekerjaan</th>
                  <th>Dasar Permintaan</th>
                  <th>Tgl Rencana Mulai</th>
                  <th>Durasi</th>
                  <th>Tgl Rencana Selesai</th>
                  <th>PIC/Staff</th>
                  <th>Progres</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {visibleTasks.map((task, index) => {
                  const progress = progressValue(task);
                  const waiting = task.status_verifikasi_terbaru === "menunggu";
                  const duration = calendarDuration(task);
                  return (
                    <tr key={task.id} className={isLate(task) ? "is-overdue" : ""}>
                      <td>{formatCount((currentPage - 1) * PAGE_SIZE + index + 1)}</td>
                      <td><span className={`supervisor-task-priority priority-${String(task.prioritas || "").toLowerCase()}`}>{task.prioritas || "-"}</span></td>
                      <td><span className="table-primary-text">{planName(task)}</span></td>
                      <td>{task.jenis_pekerjaan || "-"}</td>
                      <td>{task.fungsi || "-"}</td>
                      <td><strong className="table-job-title">{task.nama_pekerjaan}</strong><small className="table-job-code">{task.kode}</small></td>
                      <td><span className="table-clamped">{task.dasar_permintaan || task.deskripsi || "-"}</span></td>
                      <td>{formatDate(task.tgl_rencana_mulai)}</td>
                      <td>{duration ? `${formatCount(duration)} hari` : "-"}</td>
                      <td>{formatDate(task.tgl_rencana_selesai || task.deadline)}</td>
                      <td><strong>{task.staff_nama || "Belum ditentukan"}</strong></td>
                      <td>
                        <div className="supervisor-task-progress-heading"><strong>{progress}%</strong>{waiting && <small>Menunggu verifikasi</small>}</div>
                        <div className="supervisor-task-progress-track" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${progress}%` }} /></div>
                      </td>
                      <td><span className={`supervisor-task-status status-${task.status}`}>{statusLabel(task.status)}</span>{isLate(task) && <small className="table-late-label">Terlambat</small>}</td>
                      <td><button type="button" className="supervisor-task-detail-button" onClick={() => onOpenTask(task)}><FileText size={14} />Detail</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!loading && !error && filteredTasks.length > 0 && (
          <div className="supervisor-task-pagination">
            <span>Menampilkan {formatCount((currentPage - 1) * PAGE_SIZE + 1)}–{formatCount(Math.min(currentPage * PAGE_SIZE, filteredTasks.length))} dari {formatCount(filteredTasks.length)}</span>
            <div>
              <button type="button" onClick={() => setPage(currentPage - 1)} disabled={currentPage === 1}>Sebelumnya</button>
              <span>Halaman {currentPage} dari {pageCount}</span>
              <button type="button" onClick={() => setPage(currentPage + 1)} disabled={currentPage === pageCount}>Berikutnya</button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
