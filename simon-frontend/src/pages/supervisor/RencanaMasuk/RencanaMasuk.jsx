import { useMemo, useState } from "react";
import {
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileText,
  RotateCcw,
  Search,
  Users,
} from "lucide-react";
import { formatCount, formatDate, statusLabel } from "../../../utils/supervisorFormatters";
import "./RencanaMasuk.css";

const PAGE_SIZE = 5;

function approvalStatus(plan) {
  return plan.status === "berjalan" ? "disetujui" : plan.status;
}

function planTypeName(plan) {
  return plan.rencana || {
    plan: "Rencana",
    extra: "Tambahan",
    special: "Khusus",
  }[plan.tipe_rencana] || "Rencana pekerjaan";
}

function executionStatusLabel(status) {
  return {
    belum_dibuatkan: "Belum Dibuatkan Pekerjaan",
    sudah_dibuatkan: "Sudah Dibuatkan Pekerjaan",
    sedang_berjalan: "Sedang Berjalan",
    selesai: "Selesai",
  }[status] || "Status pelaksanaan belum tersedia";
}

function PlanSection({ title, description, plans, loading, error, emptyMessage, page, onPageChange, children }) {
  const pageCount = Math.max(1, Math.ceil(plans.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visiblePlans = plans.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <section className="planner-panel sd-panel supervisor-plan-panel">
      <div className="planner-panel-heading sd-panel-heading">
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        <span>{formatCount(plans.length)} rencana</span>
      </div>
      <div className="supervisor-plan-list">
        {loading ? <div className="sd-empty">Memuat daftar rencana...</div>
          : error ? <div className="sd-empty">Daftar rencana tidak dapat dimuat. Gunakan tombol Coba lagi di bagian atas halaman.</div>
          : plans.length === 0 ? <div className="sd-empty">{emptyMessage}</div>
            : visiblePlans.map(children)}
      </div>
      {!loading && !error && plans.length > PAGE_SIZE && (
        <div className="supervisor-plan-pagination">
          <span>Halaman {currentPage} dari {pageCount}</span>
          <div>
            <button type="button" onClick={() => onPageChange(currentPage - 1)} disabled={currentPage === 1}>
              Sebelumnya
            </button>
            <button type="button" onClick={() => onPageChange(currentPage + 1)} disabled={currentPage === pageCount}>
              Berikutnya
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

export default function RencanaMasuk({
  loading,
  plans,
  revisionPlans,
  readyPlans,
  planStats,
  planFilterOptions,
  error,
  onOpenPlan,
  onCreateTask,
}) {
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({
    status: "",
    priority: "",
    type: "",
    function: "",
    startDate: "",
    endDate: "",
  });
  const [pages, setPages] = useState({ pending: 1, revision: 1, approved: 1 });
  const allPlans = useMemo(
    () => [...plans, ...revisionPlans, ...readyPlans],
    [plans, revisionPlans, readyPlans]
  );
  const filterOptions = planFilterOptions || { priorities: [], types: [], functions: [] };

  const filteredPlans = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("id-ID");
    return allPlans.filter((plan) => {
      const matchesSearch = !query || [
        plan.rencana,
        plan.tipe_rencana,
        plan.judul,
        plan.planner_nama,
        plan.pic_awal_nama,
      ].some((value) => String(value || "").toLocaleLowerCase("id-ID").includes(query));
      const status = approvalStatus(plan);
      const startDate = String(plan.tgl_rencana_mulai || "").slice(0, 10);
      return matchesSearch
        && (!filters.status || status === filters.status)
        && (!filters.priority || String(plan.prioritas_id) === filters.priority)
        && (!filters.type || String(plan.jenis_id) === filters.type)
        && (!filters.function || String(plan.fungsi_id || "") === filters.function)
        && (!filters.startDate || startDate >= filters.startDate)
        && (!filters.endDate || startDate <= filters.endDate);
    });
  }, [allPlans, search, filters]);

  const pendingPlans = filteredPlans.filter((plan) => plan.status === "menunggu_review");
  const revisions = filteredPlans.filter((plan) => plan.status === "revisi");
  const approvedPlans = filteredPlans.filter((plan) =>
    ["disetujui", "berjalan"].includes(plan.status)
  );
  const hasActiveFilters = Boolean(search.trim() || Object.values(filters).some(Boolean));

  function updateFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
    setPages({ pending: 1, revision: 1, approved: 1 });
  }

  function updateSearch(value) {
    setSearch(value);
    setPages({ pending: 1, revision: 1, approved: 1 });
  }

  function resetFilters() {
    setSearch("");
    setFilters({
      status: "",
      priority: "",
      type: "",
      function: "",
      startDate: "",
      endDate: "",
    });
    setPages({ pending: 1, revision: 1, approved: 1 });
  }

  function renderStatus(plan) {
    const status = approvalStatus(plan);
    return <span className={`sd-status sd-status-${status}`}>{statusLabel(status)}</span>;
  }

  function schedule(plan) {
    return (
      <span>
        <CalendarDays size={13} />
        {formatDate(plan.tgl_rencana_mulai)} – {formatDate(plan.tgl_rencana_selesai)}
        <small>{formatCount(plan.durasi_hari)} hari kalender</small>
      </span>
    );
  }

  return (
    <div className="supervisor-module-view supervisor-module-plans">
      <section className="supervisor-plan-stats" aria-label="Ringkasan rencana">
        {[
          { key: "menunggu_review", label: "Menunggu Review", Icon: Clock3, tone: "amber" },
          { key: "perlu_revisi", label: "Perlu Revisi", Icon: RotateCcw, tone: "violet" },
          { key: "disetujui", label: "Disetujui", Icon: CheckCircle2, tone: "blue" },
          { key: "pekerjaan_dibuat", label: "Sudah Dibuatkan Pekerjaan", Icon: BriefcaseBusiness, tone: "teal" },
        ].map(({ key, label, Icon, tone }) => (
          <article className={`supervisor-plan-stat supervisor-plan-stat-${tone}`} key={key}>
            <span className="supervisor-plan-stat-icon"><Icon size={18} /></span>
            <div>
              <span>{label}</span>
              <strong>{loading || !planStats ? "—" : formatCount(planStats[key] ?? 0)}</strong>
            </div>
          </article>
        ))}
      </section>

      <section className="planner-panel sd-panel supervisor-plan-filter-panel">
        <div className="supervisor-plan-search">
          <Search size={17} />
          <input
            value={search}
            onChange={(event) => updateSearch(event.target.value)}
            placeholder="Cari nama rencana, judul, Planner, atau PIC awal"
            aria-label="Cari rencana"
          />
        </div>
        <div className="supervisor-plan-filters">
          <label>
            <span>Status review</span>
            <select value={filters.status} onChange={(event) => updateFilter("status", event.target.value)}>
              <option value="">Semua status</option>
              <option value="menunggu_review">Menunggu Review</option>
              <option value="revisi">Perlu Revisi</option>
              <option value="disetujui">Disetujui</option>
            </select>
          </label>
          <label>
            <span>Prioritas</span>
            <select value={filters.priority} onChange={(event) => updateFilter("priority", event.target.value)}>
              <option value="">Semua prioritas</option>
              {filterOptions.priorities.map((item) => <option key={item.id} value={item.id}>{item.nama}</option>)}
            </select>
          </label>
          <label>
            <span>Jenis</span>
            <select value={filters.type} onChange={(event) => updateFilter("type", event.target.value)}>
              <option value="">Semua jenis</option>
              {filterOptions.types.map((item) => <option key={item.id} value={item.id}>{item.nama}</option>)}
            </select>
          </label>
          <label>
            <span>Fungsi</span>
            <select value={filters.function} onChange={(event) => updateFilter("function", event.target.value)}>
              <option value="">Semua fungsi</option>
              {filterOptions.functions.map((item) => <option key={item.id} value={item.id}>{item.nama}</option>)}
            </select>
          </label>
          <label>
            <span>Mulai dari</span>
            <input type="date" value={filters.startDate} onChange={(event) => updateFilter("startDate", event.target.value)} />
          </label>
          <label>
            <span>Sampai tanggal mulai</span>
            <input type="date" value={filters.endDate} onChange={(event) => updateFilter("endDate", event.target.value)} />
          </label>
          <button type="button" className="supervisor-plan-reset" onClick={resetFilters} disabled={!hasActiveFilters}>
            Reset Filter
          </button>
        </div>
      </section>

      {!error && hasActiveFilters && filteredPlans.length === 0 && (
        <div className="sd-empty supervisor-plan-no-results">Tidak ada rencana yang cocok dengan pencarian atau filter.</div>
      )}

      <PlanSection
        title="Menunggu Review"
        description="Periksa informasi rencana sebelum menyetujui atau meminta revisi."
        plans={pendingPlans}
        loading={loading}
        error={error}
        emptyMessage={hasActiveFilters ? "Tidak ada rencana menunggu review yang cocok dengan filter." : "Belum ada rencana yang menunggu pemeriksaan."}
        page={pages.pending}
        onPageChange={(page) => setPages((current) => ({ ...current, pending: page }))}
      >
        {(plan) => (
          <article className="supervisor-plan-row" key={plan.id}>
            <div className="supervisor-plan-copy">
              <div className="sd-task-meta">
                <span>{planTypeName(plan)}</span>
                <span>{plan.prioritas || "Prioritas belum ditentukan"}</span>
              </div>
              <h3>{plan.judul}</h3>
              <p>{plan.jenis_pekerjaan || "Jenis belum ditentukan"} · {plan.fungsi || "Fungsi belum ditentukan"} · Planner {plan.planner_nama || "-"}</p>
              <div className="supervisor-plan-meta">
                {schedule(plan)}
                <span><Users size={13} /> PIC awal: {plan.pic_awal_nama || "Belum ditentukan"}</span>
                <span><CalendarDays size={13} /> Dikirim {formatDate(plan.tgl_dikirim)}</span>
              </div>
            </div>
            <div className="supervisor-plan-actions">
              {renderStatus(plan)}
              <button type="button" className="planner-text-link" onClick={() => onOpenPlan(plan)}>
                <FileText size={14} /> Detail / Review
              </button>
            </div>
          </article>
        )}
      </PlanSection>

      <PlanSection
        title="Perlu Revisi"
        description="Rencana yang dikembalikan kepada Planner untuk diperbaiki."
        plans={revisions}
        loading={loading}
        error={error}
        emptyMessage={hasActiveFilters ? "Tidak ada rencana revisi yang cocok dengan filter." : "Belum ada rencana yang perlu direvisi."}
        page={pages.revision}
        onPageChange={(page) => setPages((current) => ({ ...current, revision: page }))}
      >
        {(plan) => (
          <article className="supervisor-plan-row" key={plan.id}>
            <div className="supervisor-plan-copy">
              <div className="sd-task-meta"><span>{planTypeName(plan)}</span></div>
              <h3>{plan.judul}</h3>
              <p>Planner {plan.planner_nama || "-"} · {plan.jenis_pekerjaan || "Jenis belum ditentukan"}</p>
              <div className="supervisor-plan-meta">
                <span><CalendarDays size={13} /> Diminta revisi {formatDate(plan.tgl_revisi)}</span>
              </div>
              {plan.catatan_revisi && <blockquote className="supervisor-revision-note">{plan.catatan_revisi}</blockquote>}
            </div>
            <div className="supervisor-plan-actions">
              {renderStatus(plan)}
              <button type="button" className="planner-text-link" onClick={() => onOpenPlan(plan)}>
                <FileText size={14} /> Detail
              </button>
            </div>
          </article>
        )}
      </PlanSection>

      <PlanSection
        title="Rencana Disetujui"
        description="Status pelaksanaan dihitung dari pekerjaan operasional terkait."
        plans={approvedPlans}
        loading={loading}
        error={error}
        emptyMessage={hasActiveFilters ? "Tidak ada rencana disetujui yang cocok dengan filter." : "Belum ada rencana disetujui yang siap dibuat menjadi pekerjaan."}
        page={pages.approved}
        onPageChange={(page) => setPages((current) => ({ ...current, approved: page }))}
      >
        {(plan) => (
          <article className="supervisor-plan-row" key={plan.id}>
            <div className="supervisor-plan-copy">
              <div className="sd-task-meta">
                <span>{plan.prioritas || "Prioritas belum ditentukan"}</span>
                <span>{plan.jenis_pekerjaan || "Jenis belum ditentukan"}</span>
              </div>
              <h3>{plan.judul}</h3>
              <p>{planTypeName(plan)} · Planner {plan.planner_nama || "-"} · PIC awal {plan.pic_awal_nama || "Belum ditentukan"}</p>
              <div className="supervisor-plan-meta">
                {schedule(plan)}
                <span className="supervisor-execution-status">{executionStatusLabel(plan.status_pelaksanaan)}</span>
                <span>{formatCount(plan.jumlah_pekerjaan)} pekerjaan operasional</span>
              </div>
            </div>
            <div className="supervisor-plan-actions">
              {renderStatus(plan)}
              {Number(plan.jumlah_pekerjaan) > 0 ? (
                <>
                  <button type="button" className="planner-text-link" onClick={() => onOpenPlan(plan)}>
                    <FileText size={14} /> Detail
                  </button>
                  <button type="button" className="planner-add-button" onClick={() => onOpenPlan(plan)}>
                    <BriefcaseBusiness size={14} /> Lihat Pekerjaan
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="planner-text-link" onClick={() => onOpenPlan(plan)}>
                    <FileText size={14} /> Detail
                  </button>
                  <button type="button" className="planner-add-button" onClick={() => onCreateTask(plan)}>
                    <BriefcaseBusiness size={14} /> Buat Pekerjaan
                  </button>
                </>
              )}
            </div>
          </article>
        )}
      </PlanSection>
    </div>
  );
}
