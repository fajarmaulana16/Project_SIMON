import { useMemo } from "react";
import { FileText } from "lucide-react";
import usePlannerWorkspace from "../components/usePlannerWorkspace";
import { enumLabel } from "../../../utils/plannerFormatters";
import "./Laporan.css";

export default function Laporan() {
  const model = usePlannerWorkspace();
  const reportRows = useMemo(() => {
    const grouped = new Map();
    model.dashboard.plans.forEach((plan) => {
      const year = String(plan.tahun_rencana || "—");
      const planLabel = plan.rencana || enumLabel(plan.tipe_rencana) || "Belum diisi";
      const key = `${year}:${planLabel}`;
      const row = grouped.get(key) || {
        year,
        planLabel,
        total: 0,
        draft: 0,
        menunggu_review: 0,
        revisi: 0,
        disetujui: 0,
        berjalan: 0,
        selesai: 0,
        dibatalkan: 0,
      };
      row.total += 1;
      if (Object.prototype.hasOwnProperty.call(row, plan.status)) {
        row[plan.status] += 1;
      }
      grouped.set(key, row);
    });
    return [...grouped.values()].sort((first, second) =>
      Number(second.year) - Number(first.year) || first.planLabel.localeCompare(second.planLabel)
    );
  }, [model.dashboard.plans]);

  return (
    <div className="planner-module-view planner-module-reports">

          <section className="planner-panel planner-report-panel" id="reports">
            <div className="planner-panel-heading">
              <div>
                <h2>Laporan Perencanaan</h2>
                <p>Ringkasan rencana berdasarkan tahun, tipe, dan status</p>
              </div>
              <FileText size={19} />
            </div>
            <div className="planner-data-table-wrap">
              <table className="planner-data-table">
                <thead>
                  <tr><th>Tahun Rencana</th><th>Rencana</th><th>Total</th><th>Draft</th><th>Menunggu Review</th><th>Revisi</th><th>Disetujui</th><th>Berjalan</th><th>Selesai</th><th>Dibatalkan</th></tr>
                </thead>
                <tbody>
                  {model.loading ? (
                    <tr><td colSpan="10" className="planner-empty">Memuat laporan rencana...</td></tr>
                  ) : reportRows.length === 0 ? (
                    <tr><td colSpan="10" className="planner-empty">Belum ada rencana untuk dilaporkan.</td></tr>
                  ) : reportRows.map((row) => (
                      <tr key={`${row.year}:${row.planLabel}`}>
                        <td>{row.year}</td>
                        <td><strong>{row.planLabel}</strong></td>
                        <td>{row.total}</td>
                        <td>{row.draft}</td>
                        <td>{row.menunggu_review}</td>
                        <td>{row.revisi}</td>
                        <td>{row.disetujui}</td>
                        <td>{row.berjalan}</td>
                        <td>{row.selesai}</td>
                        <td>{row.dibatalkan}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
          
    </div>
  );
}
