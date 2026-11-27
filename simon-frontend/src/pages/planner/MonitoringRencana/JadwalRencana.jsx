import { CalendarRange } from "lucide-react";
import usePlannerWorkspace from "../components/usePlannerWorkspace";
import { formatDate } from "../../../utils/plannerFormatters";
import "./JadwalRencana.css";

export default function JadwalRencana() {
  const model = usePlannerWorkspace();
  return (
    <div className="planner-module-view planner-module-timeline">

          <section className="planner-panel planner-timeline-panel" id="timeline">
            <div className="planner-panel-heading">
              <div>
                <h2>Jadwal Perencanaan</h2>
                <p>Rentang tanggal mulai dan target selesai setiap rencana</p>
              </div>
              <CalendarRange size={19} />
            </div>
            {model.loading ? (
              <div className="planner-empty">Memuat timeline...</div>
            ) : model.planTimeline.length === 0 ? (
              <div className="planner-empty">Belum ada rencana dengan rentang tanggal untuk ditampilkan.</div>
            ) : (
              <div className="planner-timeline-list">
                {model.planTimeline.map((plan) => (
                  <article className="planner-timeline-row" key={plan.id}>
                    <div className="planner-timeline-label">
                      <strong>{plan.judul}</strong>
                      <span>{plan.nomor_rencana || `Rencana ${plan.id}`}</span>
                    </div>
                    <div className="planner-timeline-track" aria-label={`${formatDate(plan.tgl_rencana_mulai)} sampai ${formatDate(plan.tgl_rencana_selesai)}`}>
                      <div
                        className={`planner-timeline-bar status-${plan.status}${plan.overdue ? " is-overdue" : ""}`}
                        style={{ left: `${plan.left}%`, width: `${plan.width}%` }}
                        title={`${formatDate(plan.tgl_rencana_mulai)} – ${formatDate(plan.tgl_rencana_selesai)}`}
                      />
                    </div>
                    <div className="planner-timeline-dates">
                      {formatDate(plan.tgl_rencana_mulai)} – {formatDate(plan.tgl_rencana_selesai)}
                    </div>
                  </article>
                ))}
              </div>
            )}
            <div className="planner-timeline-legend">
              <span><i className="legend-draft" /> Draft</span>
              <span><i className="legend-active" /> Disetujui / Berjalan</span>
              <span><i className="legend-complete" /> Selesai</span>
              <span><i className="legend-overdue" /> Melewati target</span>
            </div>
          </section>
          
    </div>
  );
}
