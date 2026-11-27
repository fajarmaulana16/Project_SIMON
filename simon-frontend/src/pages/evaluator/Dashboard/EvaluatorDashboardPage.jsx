import {
  AlertTriangle,
  BriefcaseBusiness,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  RefreshCw,
  Star,
} from "lucide-react";
import {
  formatEvaluatorCount,
  formatEvaluatorDate,
} from "../../../utils/evaluator/evaluatorFormatters";
import "./EvaluatorDashboardPage.css";

export default function EvaluatorDashboardPage({
  session,
  dashboard,
  loading,
  error,
  onReload,
  onQueue,
  onHistory,
}) {
  const userName = session?.user?.nama || "Evaluator";
  const summary = dashboard.summary || {};
  const queue = dashboard.queue || [];
  const evaluations = dashboard.evaluations || [];
  const cards = [
    {
      label: "Menunggu Evaluasi",
      value: summary.menunggu_evaluasi,
      hint: "Antrean yang ditugaskan",
      Icon: ClockIcon,
      tone: "amber",
    },
    {
      label: "Evaluasi Selesai",
      value: summary.total_evaluasi,
      hint: "Sudah dinilai oleh Anda",
      Icon: CheckCircle2,
      tone: "green",
    },
    {
      label: "Rata-rata Nilai",
      value: summary.rata_skor,
      hint: "Dari evaluasi selesai",
      Icon: Star,
      tone: "blue",
      decimal: true,
    },
    {
      label: "Perlu Ditindaklanjuti",
      value: summary.perlu_tindak_lanjut,
      hint: "Evaluasi memiliki rekomendasi",
      Icon: AlertTriangle,
      tone: "red",
    },
  ];

  return (
    <section className="evaluator-dashboard-page">
      {error && (
        <div className="evaluator-dashboard-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={onReload}>Coba lagi</button>
        </div>
      )}

      <section className="evaluator-welcome-banner">
        <div className="evaluator-welcome-copy">
          <span>RUANG KERJA EVALUATOR</span>
          <h2>Halo, {userName}. Pantau tugas evaluasi Anda.</h2>
          <p>Tinjau pekerjaan yang ditugaskan, lakukan penilaian, dan ikuti riwayat evaluasi.</p>
          <button type="button" onClick={onQueue}>
            Lihat Antrean Evaluasi <ChevronRight size={16} />
          </button>
        </div>
        <div className="evaluator-welcome-summary" aria-hidden="true">
          <BriefcaseBusiness size={26} />
          <div><span>Antrean Evaluasi</span><strong>{loading ? "—" : formatEvaluatorCount(summary.menunggu_evaluasi)}</strong></div>
        </div>
      </section>

      <section className="evaluator-stat-grid" aria-label="Ringkasan evaluasi">
        {cards.map(({ label, value, hint, Icon, tone, decimal }) => (
          <article className="evaluator-stat-card" key={label}>
            <span className={`evaluator-stat-icon is-${tone}`}><Icon size={19} /></span>
            <div>
              <span>{label}</span>
              <strong>{loading ? "—" : decimal
                ? formatEvaluatorCount(value, true)
                : formatEvaluatorCount(value)}</strong>
              <small>{hint}</small>
            </div>
          </article>
        ))}
      </section>

      <div className="evaluator-dashboard-grid">
        <section className="evaluator-dashboard-panel" aria-labelledby="evaluator-queue-title">
          <header>
            <div>
              <span>Fokus Utama</span>
              <h2 id="evaluator-queue-title">Antrean Evaluasi</h2>
              <p>Pekerjaan yang sudah ditugaskan kepada akun Anda.</p>
            </div>
            <button type="button" onClick={onQueue}>Lihat Semua <ChevronRight size={14} /></button>
          </header>
          {loading ? (
            <div className="evaluator-dashboard-state"><RefreshCw size={17} />Memuat antrean...</div>
          ) : queue.length === 0 ? (
            <div className="evaluator-dashboard-state">
              <BriefcaseBusiness size={21} />
              <strong>Belum ada pekerjaan yang ditugaskan kepada Anda.</strong>
              <span>Pekerjaan baru akan tampil setelah penugasan Evaluator tersedia.</span>
            </div>
          ) : (
            <div className="evaluator-queue-list">
              {queue.slice(0, 5).map((task) => (
                <article key={task.id}>
                  <div className="evaluator-task-code">
                    <small>{task.kode}</small>
                  </div>
                  <div className="evaluator-task-name">
                    <h3>{task.nama_pekerjaan}</h3>
                    <p>{task.staff_nama ? `Staff: ${task.staff_nama}` : "Staff belum tersedia"}</p>
                  </div>
                  <div className="evaluator-task-date">
                    <span>Tenggat</span>
                    <strong>{formatEvaluatorDate(task.deadline)}</strong>
                  </div>
                  <span className="evaluator-status-badge">Siap Dinilai</span>
                  <button type="button" onClick={onQueue}>
                    Lihat Detail <ChevronRight size={14} />
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="evaluator-dashboard-panel evaluator-history-panel" aria-labelledby="evaluator-history-title">
          <header>
            <div>
              <span>Terakhir Diselesaikan</span>
              <h2 id="evaluator-history-title">Riwayat Evaluasi</h2>
            </div>
            <button type="button" onClick={onHistory}>Lihat Semua <ChevronRight size={14} /></button>
          </header>
          {loading ? (
            <div className="evaluator-dashboard-state"><RefreshCw size={17} />Memuat riwayat...</div>
          ) : evaluations.length === 0 ? (
            <div className="evaluator-dashboard-state">
              <ClipboardCheck size={21} />
              <strong>Belum ada evaluasi yang tercatat.</strong>
            </div>
          ) : (
            <div className="evaluator-history-list">
              {evaluations.slice(0, 5).map((evaluation) => (
                <article key={evaluation.id}>
                  <div>
                    <small>{evaluation.kode_pekerjaan}</small>
                    <h3>{evaluation.nama_pekerjaan}</h3>
                    <span>{formatEvaluatorDate(evaluation.tgl_evaluasi)}</span>
                  </div>
                  <strong>{formatEvaluatorCount(evaluation.skor_akhir, true)}</strong>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </section>
  );
}

function ClockIcon(props) {
  return <BriefcaseBusiness {...props} />;
}
