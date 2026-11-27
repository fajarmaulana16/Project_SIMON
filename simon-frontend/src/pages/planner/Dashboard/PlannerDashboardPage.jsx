import { ChartColumn, ChevronRight, ClipboardList, ClipboardCheck, Eye, FilePlus2, Plus } from "lucide-react";
import usePlannerWorkspace from "../components/usePlannerWorkspace";
import { enumLabel, formatCount, formatDate, statusLabel } from "../../../utils/plannerFormatters";
import "./PlannerDashboardPage.css";

export default function PlannerDashboardPage() {
  const model = usePlannerWorkspace();
  return (
    <div className="planner-module-view planner-module-dashboard">

            <>
          <section className="planner-hero planner-portfolio-hero">
            <div className="planner-hero-copy">
              <span className="planner-eyebrow">PERENCANAAN {model.dashboardOverview.year}</span>
              <h2>Portofolio rencana dalam kendali</h2>
              <p>
                {formatCount(model.dashboardOverview.annualPlans)} rencana pada tahun {model.dashboardOverview.year}.
              </p>
            </div>
            <div className="planner-portfolio-actions">
              <button type="button" className="planner-portfolio-create" onClick={model.openCreate}>
                <Plus size={17} /> Buat Rencana
              </button>
            </div>
          </section>

          <section className="planner-stats" aria-label="Statistik perencanaan">
            <article className="planner-stat-card">
              <div className="planner-stat-icon stat-blue"><ClipboardList size={20} /></div>
              <p className="planner-stat-label">Total Rencana</p>
              <strong>{model.loading ? "—" : formatCount(model.summary.total_rencana)}</strong>
              <span>Seluruh rencana pekerjaan</span>
            </article>
            <article className="planner-stat-card">
              <div className="planner-stat-icon stat-teal"><ClipboardList size={20} /></div>
              <p className="planner-stat-label">Menunggu Review</p>
              <strong>{model.loading ? "—" : formatCount(model.summary.rencana_menunggu_review)}</strong>
              <span>Dikirim kepada Supervisor</span>
            </article>
            <article className="planner-stat-card">
              <div className="planner-stat-icon stat-orange"><FilePlus2 size={20} /></div>
              <p className="planner-stat-label">Rencana Draft</p>
              <strong>{model.loading ? "—" : formatCount(model.summary.rencana_draft)}</strong>
              <span>Menunggu tindak lanjut</span>
            </article>
            <article className="planner-stat-card">
              <div className="planner-stat-icon stat-violet"><ClipboardCheck size={20} /></div>
              <p className="planner-stat-label">Rencana Disetujui</p>
              <strong>{model.loading ? "—" : formatCount(model.summary.rencana_disetujui)}</strong>
              <span>Siap menjadi acuan pekerjaan</span>
            </article>
          </section>

          <section className="planner-panel planner-status-chart">
            <div className="planner-panel-heading">
              <div>
                <h2>Grafik Status Rencana Pekerjaan</h2>
                <p>Jumlah rencana berdasarkan status terbaru</p>
              </div>
              <ChartColumn size={19} />
            </div>
            {model.loading ? (
              <div className="planner-empty">Memuat status rencana...</div>
            ) : (
              <div className="planner-status-chart-bars" role="img" aria-label="Grafik jumlah rencana berdasarkan status">
                {model.planStatusCounts.map((status) => (
                  <div className="planner-status-chart-column" key={status.key} aria-label={`${status.label}: ${status.count}`}>
                    <strong>{formatCount(status.count)}</strong>
                    <div className="planner-status-chart-track">
                      <i
                        className={`chart-status-${status.key}`}
                        style={{ height: `${Math.max(4, (status.count / model.maxPlanStatusCount) * 100)}%` }}
                      />
                    </div>
                    <span>{status.label}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="planner-overview-stats" aria-label="Ringkasan operasional planner">
            <article>
              <span>Rencana aktif</span>
              <strong>{model.loading ? "—" : formatCount(model.summary.rencana_berjalan)}</strong>
              <small>Disetujui atau sudah berjalan</small>
            </article>
            <article>
              <span>Total rencana</span>
              <strong>{model.loading ? "—" : formatCount(model.summary.total_rencana)}</strong>
              <small>{model.loading ? "Memuat data rencana..." : "di seluruh siklus perencanaan"}</small>
            </article>
            <article>
              <span>Rencana berjalan</span>
              <strong>{model.loading ? "—" : formatCount(model.summary.rencana_berjalan)}</strong>
              <small>{model.loading ? "Memuat status rencana..." : `${formatCount(model.summary.rencana_draft)} rencana berstatus draft`}</small>
            </article>
            <article>
              <span>Rencana tahun ini</span>
              <strong>{model.loading ? "—" : formatCount(model.dashboardOverview.annualPlans)}</strong>
              <small>Rencana dengan tahun {model.dashboardOverview.year}</small>
            </article>
          </section>

          <div className="planner-overview-grid">
            <section className="planner-panel planner-pipeline-panel">
              <div className="planner-panel-heading">
                <div>
                  <h2>Tahapan Perencanaan</h2>
                  <p>Posisi seluruh rencana pada tahapan perencanaan</p>
                </div>
                <button type="button" className="planner-text-link" onClick={() => model.goToSection("timeline")}>
                      Buka jadwal <ChevronRight size={15} />
                </button>
              </div>
              <div className="planner-pipeline-list">
                {model.dashboardOverview.pipeline.map((stage, index) => (
                  <div className="planner-pipeline-row" key={stage.key}>
                    <span className="planner-pipeline-number">{String(index + 1).padStart(2, "0")}</span>
                    <strong>{stage.label}</strong>
                    <div className="planner-pipeline-track">
                      <i style={{ width: `${(stage.count / Math.max(1, model.summary.total_rencana)) * 100}%` }} />
                    </div>
                    <b>{model.loading ? "—" : formatCount(stage.count)}</b>
                  </div>
                ))}
              </div>
            </section>

            <section className="planner-panel planner-quarter-panel">
              <div className="planner-panel-heading">
                <div>
                  <h2>Fokus {model.dashboardOverview.quarterLabel}</h2>
                  <p>{model.dashboardOverview.monthLabel}</p>
                </div>
                <span className="planner-quarter-badge">Q{Math.floor(model.today.getMonth() / 3) + 1}</span>
              </div>
              <div className="planner-quarter-total">
                <strong>{model.loading ? "—" : formatCount(model.dashboardOverview.monthlyMilestones)}</strong>
                <span>tonggak jadwal bulan ini</span>
              </div>
              <div className="planner-quarter-status">
                <div><i className="quarter-complete" /><span>Selesai</span><strong>{formatCount(model.dashboardOverview.quarterCompleted)}</strong></div>
                <div><i className="quarter-active" /><span>Berjalan</span><strong>{formatCount(model.dashboardOverview.quarterActive)}</strong></div>
                <div><i className="quarter-risk" /><span>Berisiko</span><strong>{formatCount(model.dashboardOverview.quarterAtRisk)}</strong></div>
              </div>
            </section>
          </div>

          <section className="planner-panel planner-agenda-panel">
            <div className="planner-panel-heading">
              <div>
                <h2>Agenda Perencanaan Terdekat</h2>
                <p>Milestone rencana yang perlu dijaga dalam 30 hari</p>
              </div>
              <button type="button" className="planner-text-link" onClick={() => model.goToSection("plans")}>
                Semua rencana <ChevronRight size={15} />
              </button>
            </div>
            {model.loading ? (
              <div className="planner-empty">Memuat agenda...</div>
            ) : model.dashboardOverview.agenda.length === 0 ? (
              <div className="planner-empty">Belum ada tonggak jadwal dalam 30 hari ke depan.</div>
            ) : (
              <div className="planner-agenda-list">
                {model.dashboardOverview.agenda.map((event, index) => (
                  <button
                    className="planner-agenda-item"
                    key={`${event.plan.id}-${event.label}-${index}`}
                    type="button"
                    onClick={() => model.goToSection("plans")}
                  >
                    <span className="planner-agenda-date">{event.date.toLocaleDateString("id-ID", { day: "2-digit", month: "short" })}</span>
                    <span className="planner-agenda-copy">
                      <small>{event.label}</small>
                      <strong>{event.plan.judul}</strong>
                      <span>{event.plan.rencana || "Rencana mandiri"}</span>
                    </span>
                    <ChevronRight size={17} />
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="planner-panel planner-recent-plans" id="recent-plans">
            <div className="planner-panel-heading">
              <div>
                <h2>Rencana Pekerjaan Terbaru</h2>
                <p>Lima rencana terakhir yang diperbarui</p>
              </div>
              <button
                type="button"
                className="planner-text-link"
                onClick={() => {
                  model.setPlanFilters({ ...model.DEFAULT_PLAN_FILTERS });
                  model.setPlanFilterDraft({ ...model.DEFAULT_PLAN_FILTERS });
                  model.setPlanPage(1);
                  model.goToSection("plans");
                }}
              >
                Lihat Semua Rencana <ChevronRight size={15} />
              </button>
            </div>
            <div className="planner-data-table-wrap">
              <table className="planner-data-table planner-recent-plan-table">
                <thead>
                  <tr>
                    <th>No</th>
                    <th>Nama Rencana</th>
                    <th>Rencana</th>
                    <th>Prioritas</th>
                    <th>PIC Awal</th>
                    <th>Tanggal Mulai</th>
                    <th>Estimasi Selesai</th>
                    <th>Status</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {model.loading ? (
                    <tr><td colSpan="9" className="planner-empty">Memuat rencana pekerjaan...</td></tr>
                  ) : model.recentPlans.length === 0 ? (
                    <tr><td colSpan="9" className="planner-empty">Belum ada rencana pekerjaan.</td></tr>
                  ) : model.recentPlans.map((plan, index) => {
                    const pic = model.dashboard.options.staff.find((staff) => String(staff.id) === String(plan.pic_awal_id));
                    return (
                      <tr key={plan.id}>
                        <td>{index + 1}</td>
                        <td><strong>{plan.judul}</strong></td>
                        <td>{plan.rencana || enumLabel(plan.tipe_rencana) || "—"}</td>
                        <td>{plan.prioritas || "—"}</td>
                        <td>{pic?.nama || "Belum ditentukan"}</td>
                        <td>{formatDate(plan.tgl_rencana_mulai)}</td>
                        <td>{formatDate(plan.tgl_rencana_selesai)}</td>
                        <td><span className={`planner-status status-${plan.status}`}>{statusLabel(plan.status)}</span></td>
                        <td>
                          <button
                            type="button"
                            className="planner-table-action"
                            onClick={() => model.openPlanDetails(plan)}
                            aria-label={`Lihat detail rencana ${plan.judul}`}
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
          </section>
            </>
          
    </div>
  );
}
