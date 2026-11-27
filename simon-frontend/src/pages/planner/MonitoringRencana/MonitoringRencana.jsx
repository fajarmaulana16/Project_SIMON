import { useMemo, useState } from "react";
import {
  Activity,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Eye,
  RotateCcw,
  Search,
  TriangleAlert,
} from "lucide-react";
import usePlannerWorkspace from "../components/usePlannerWorkspace";
import { formatCount, formatDate, statusLabel } from "../../../utils/plannerFormatters";
import "./MonitoringRencana.css";

const PAGE_SIZE = 6;
const INITIAL_FILTERS = {
  priority: "all",
  workType: "all",
  function: "all",
  year: "all",
  status: "all",
};

const STATUS_OPTIONS = [
  ["draft", "Draft"],
  ["menunggu_review", "Menunggu Review"],
  ["revisi", "Revisi"],
  ["disetujui", "Disetujui"],
  ["berjalan", "Berjalan"],
  ["selesai", "Selesai"],
  ["dibatalkan", "Dibatalkan"],
];

function planningYear(plan) {
  const year = String(plan.tgl_rencana_mulai || "").slice(0, 4);
  return /^\d{4}$/.test(year) ? year : "";
}

export default function MonitoringRencana() {
  const model = usePlannerWorkspace();
  const [query, setQuery] = useState("");
  const [draftFilters, setDraftFilters] = useState({ ...INITIAL_FILTERS });
  const [filters, setFilters] = useState({ ...INITIAL_FILTERS });
  const [page, setPage] = useState(1);

  const yearOptions = useMemo(() => [...new Set(
    model.monitoredPlans.map(planningYear).filter(Boolean)
  )].sort((first, second) => Number(second) - Number(first)), [model.monitoredPlans]);

  const functionOptions = useMemo(() => {
    const options = new Map(
      model.dashboard.options.fungsi.map((item) => [String(item.id), item.nama])
    );
    model.monitoredPlans.forEach((plan) => {
      if (plan.fungsi_id && plan.fungsi) {
        options.set(String(plan.fungsi_id), plan.fungsi);
      }
    });
    return [...options.entries()]
      .map(([id, nama]) => ({ id, nama }))
      .sort((first, second) => first.nama.localeCompare(second.nama, "id"));
  }, [model.dashboard.options.fungsi, model.monitoredPlans]);

  const filteredPlans = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("id");
    return model.monitoredPlans.filter((plan) =>
      (filters.priority === "all" || String(plan.prioritas_id) === filters.priority)
      && (filters.workType === "all" || String(plan.jenis_id) === filters.workType)
      && (filters.function === "all" || String(plan.fungsi_id || "") === filters.function)
      && (filters.year === "all" || planningYear(plan) === filters.year)
      && (filters.status === "all" || plan.status === filters.status)
      && (!normalizedQuery || [
        plan.rencana,
        plan.judul,
        plan.pic_awal_nama,
      ].some((value) => String(value || "").toLocaleLowerCase("id").includes(normalizedQuery)))
    );
  }, [filters, model.monitoredPlans, query]);

  const pageCount = Math.max(1, Math.ceil(filteredPlans.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const rangeStart = filteredPlans.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0;
  const rangeEnd = Math.min(currentPage * PAGE_SIZE, filteredPlans.length);
  const paginatedPlans = filteredPlans.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );
  const typeOptions = model.dashboard.options.jenisPekerjaanFilter
    || model.dashboard.options.jenisPekerjaan;

  function resetFilters() {
    setQuery("");
    setDraftFilters({ ...INITIAL_FILTERS });
    setFilters({ ...INITIAL_FILTERS });
    setPage(1);
  }

  return (
    <div className="planner-module-view planner-module-monitoring">
      <section className="planner-panel planner-monitoring-panel" id="monitoring">
        <div className="planner-panel-heading">
          <div>
            <h2>Monitoring Rencana</h2>
            <p>Pantau persetujuan, jadwal, dan pekerjaan operasional terkait rencana.</p>
            <p className="planner-monitoring-method">
              Progres agregat adalah rata-rata progres terverifikasi seluruh pekerjaan terkait, dengan bobot yang sama per pekerjaan.
            </p>
          </div>
          <ClipboardCheck size={19} />
        </div>

        <div className="planner-monitoring-stats" aria-label="Ringkasan monitoring rencana">
          <article className="monitoring-stat-overdue">
            <span><TriangleAlert size={18} /></span>
            <div>
              <span>Rencana Terlambat</span>
              <strong>{model.loading ? "—" : formatCount(model.monitoringSummary.overdue)}</strong>
              <small>Lewat tanggal selesai dan belum tuntas</small>
            </div>
          </article>
          <article className="monitoring-stat-upcoming">
            <span><CalendarClock size={18} /></span>
            <div>
              <span>Segera Dimulai</span>
              <strong>{model.loading ? "—" : formatCount(model.monitoringSummary.upcoming)}</strong>
              <small>Mulai hari ini hingga 14 hari ke depan</small>
            </div>
          </article>
          <article className="monitoring-stat-active">
            <span><Activity size={18} /></span>
            <div>
              <span>Disetujui / Berjalan</span>
              <strong>{model.loading ? "—" : formatCount(model.monitoringSummary.active)}</strong>
              <small>Status rencana Disetujui atau Berjalan</small>
            </div>
          </article>
          <article className="monitoring-stat-complete">
            <span><CheckCircle2 size={18} /></span>
            <div>
              <span>Selesai</span>
              <strong>{model.loading ? "—" : formatCount(model.monitoringSummary.completed)}</strong>
              <small>Semua pekerjaan selesai dan terverifikasi</small>
            </div>
          </article>
        </div>

        <div className="planner-monitoring-filters">
          <label className="planner-monitoring-search">
            <Search size={15} />
            <input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              placeholder="Cari nama rencana, judul, atau PIC awal..."
              aria-label="Cari nama rencana, judul, atau PIC awal"
            />
          </label>
          <label>
            <span>Prioritas</span>
            <select
              value={draftFilters.priority}
              onChange={(event) => setDraftFilters((value) => ({ ...value, priority: event.target.value }))}
            >
              <option value="all">Semua Prioritas</option>
              {model.dashboard.options.prioritas.map((item) => (
                <option key={item.id} value={String(item.id)}>{item.nama}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Jenis</span>
            <select
              value={draftFilters.workType}
              onChange={(event) => setDraftFilters((value) => ({ ...value, workType: event.target.value }))}
            >
              <option value="all">Semua Jenis</option>
              {typeOptions.map((item) => (
                <option key={item.id} value={String(item.id)}>
                  {item.nama}{Number(item.aktif) === 0 ? " (nonaktif)" : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Fungsi</span>
            <select
              value={draftFilters.function}
              onChange={(event) => setDraftFilters((value) => ({ ...value, function: event.target.value }))}
            >
              <option value="all">Semua Fungsi</option>
              {functionOptions.map((item) => (
                <option key={item.id} value={item.id}>{item.nama}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Tahun Rencana</span>
            <select
              value={draftFilters.year}
              onChange={(event) => setDraftFilters((value) => ({ ...value, year: event.target.value }))}
            >
              <option value="all">Semua Tahun</option>
              {yearOptions.map((year) => <option key={year} value={year}>{year}</option>)}
            </select>
          </label>
          <label>
            <span>Status Rencana</span>
            <select
              value={draftFilters.status}
              onChange={(event) => setDraftFilters((value) => ({ ...value, status: event.target.value }))}
            >
              <option value="all">Semua Status</option>
              {STATUS_OPTIONS.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="planner-plan-filter-button"
            onClick={() => {
              setFilters({ ...draftFilters });
              setPage(1);
            }}
          >
            Terapkan Filter
          </button>
          <button type="button" className="planner-plan-filter-button" onClick={resetFilters}>
            <RotateCcw size={14} /> Reset Filter
          </button>
        </div>

        <div className="planner-monitoring-table-wrap">
          <table className="planner-monitoring-table">
            <thead>
              <tr>
                <th>No.</th>
                <th>Rencana</th>
                <th>Judul</th>
                <th>Jadwal</th>
                <th>Durasi</th>
                <th>Jumlah Pekerjaan</th>
                <th>Progres</th>
                <th>Status Rencana</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {model.loading ? (
                <tr><td colSpan="9" className="planner-empty">Memuat data monitoring...</td></tr>
              ) : filteredPlans.length === 0 ? (
                <tr>
                  <td colSpan="9" className="planner-empty">
                    {model.monitoredPlans.length === 0
                      ? "Belum ada rencana untuk dimonitor."
                      : "Tidak ada rencana yang sesuai dengan pencarian atau filter."}
                  </td>
                </tr>
              ) : paginatedPlans.map((plan, index) => {
                const jobCount = Number(plan.jumlah_pekerjaan) || 0;
                const progress = Math.min(100, Math.max(0, Number(plan.rata_progres) || 0));
                return (
                  <tr key={plan.id}>
                    <td>{rangeStart + index}</td>
                    <td><strong>{plan.rencana || "—"}</strong></td>
                    <td className="monitoring-plan-title">{plan.judul || "—"}</td>
                    <td>
                      <span>{formatDate(plan.tgl_rencana_mulai)} – {formatDate(plan.tgl_rencana_selesai)}</span>
                    </td>
                    <td>{formatCount(plan.durasi_hari)} hari</td>
                    <td>{jobCount ? `${formatCount(jobCount)} pekerjaan` : "Belum ada pekerjaan"}</td>
                    <td>
                      {jobCount > 0 ? (
                        <div className="planner-monitoring-progress" aria-label={`Progres agregat ${progress}%`}>
                          <div className="planner-monitoring-progress-label">
                            <span>{formatCount(jobCount)} pekerjaan</span>
                            <strong>{formatCount(progress)}%</strong>
                          </div>
                          <div className="planner-monitoring-progress-track">
                            <i style={{ width: `${progress}%` }} />
                          </div>
                        </div>
                      ) : <span className="planner-monitoring-no-work">Belum ada pekerjaan</span>}
                    </td>
                    <td>
                      <span className={`planner-status status-${plan.status}`}>
                        {statusLabel(plan.status)}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="planner-monitoring-detail-button"
                        onClick={() => model.openMonitoringDetails(plan)}
                      >
                        <Eye size={14} /> Detail
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!model.loading && filteredPlans.length > 0 && (
          <div className="planner-monitoring-pagination">
            <span>Menampilkan {formatCount(rangeStart)}–{formatCount(rangeEnd)} dari {formatCount(filteredPlans.length)} rencana</span>
            <div>
              <button
                type="button"
                onClick={() => setPage(currentPage - 1)}
                disabled={currentPage <= 1}
                aria-label="Halaman sebelumnya"
              >
                <ChevronLeft size={16} />
              </button>
              <strong>{currentPage} / {pageCount}</strong>
              <button
                type="button"
                onClick={() => setPage(currentPage + 1)}
                disabled={currentPage >= pageCount}
                aria-label="Halaman berikutnya"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
