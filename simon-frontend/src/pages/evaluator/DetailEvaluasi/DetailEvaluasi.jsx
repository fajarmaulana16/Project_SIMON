import { useEffect, useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  RefreshCw,
  Send,
  UserRound,
} from "lucide-react";
import useConfirm from "../../../hooks/useConfirm";
import {
  fetchEvaluatorTaskDetail,
  submitEvaluatorEvaluation,
} from "../../../services/evaluator/evaluatorApi";
import { formatEvaluatorCount, formatEvaluatorDate } from "../../../utils/evaluator/evaluatorFormatters";
import "./DetailEvaluasi.css";

const EMPTY_CRITERIA = [];

export default function DetailEvaluasi({ token, taskId, onBack, onSubmitted }) {
  const confirm = useConfirm();
  const [detail, setDetail] = useState(null);
  const [scores, setScores] = useState({});
  const [note, setNote] = useState("");
  const [recommendation, setRecommendation] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetchEvaluatorTaskDetail(token, taskId)
      .then((data) => {
        if (!active) return;
        setDetail(data);
        setScores(Object.fromEntries(
          (data.criteria || []).map((criterion) => [criterion.id, ""])
        ));
      })
      .catch((requestError) => {
        if (!active) return;
        setError(requestError instanceof TypeError
          ? "Tidak dapat terhubung ke backend. Pastikan server berjalan."
          : requestError.message || "Gagal memuat detail pekerjaan.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, taskId]);

  const criteria = detail?.criteria || EMPTY_CRITERIA;
  const weightTotal = Number(criteria
    .reduce((sum, criterion) => sum + Number(criterion.bobot || 0), 0)
    .toFixed(2));
  const validWeightTotal = criteria.length > 0 && weightTotal === 100;
  const previewScore = !criteria.length || criteria.some((criterion) => scores[criterion.id] === "")
    ? null
    : criteria.reduce((sum, criterion) => (
      sum + Number(scores[criterion.id]) * Number(criterion.bobot) / 100
    ), 0);

  function updateScore(criterionId, value) {
    setScores((current) => ({ ...current, [criterionId]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!criteria.length) {
      setError("Kriteria evaluasi aktif belum tersedia.");
      return;
    }
    if (criteria.some((criterion) => {
      const value = Number(scores[criterion.id]);
      return scores[criterion.id] === "" || !Number.isFinite(value) || value < 0 || value > 100;
    })) {
      setError("Isi nilai 0–100 untuk setiap kriteria sebelum mengirim evaluasi.");
      return;
    }
    setError("");
    const accepted = await confirm({
      variant: "send",
      title: "Kirim Hasil Evaluasi",
      description: `Kirim penilaian untuk ${detail.task.nama_pekerjaan}? Setelah dikirim, hasil evaluasi tidak dapat diubah dari antrean.`,
      confirmText: "Kirim Penilaian",
      cancelText: "Periksa Kembali",
      loadingText: "Mengirim penilaian...",
      onConfirm: async () => {
        setSubmitting(true);
        try {
          await submitEvaluatorEvaluation(token, taskId, {
            scores: criteria.map((criterion) => ({
              kriteria_id: criterion.id,
              nama: criterion.nama,
              bobot: Number(criterion.bobot),
              skor: Number(scores[criterion.id]),
            })),
            catatan: note,
            rekomendasi: recommendation,
          });
        } finally {
          setSubmitting(false);
        }
      },
    });
    if (accepted) onSubmitted();
  }

  if (loading) {
    return (
      <section className="evaluator-detail-state" role="status">
        <RefreshCw size={20} className="is-spinning" />
        <span>Memuat detail pekerjaan...</span>
      </section>
    );
  }

  if (error && !detail) {
    return (
      <section className="evaluator-detail-state evaluator-detail-load-error" role="alert">
        <FileText size={22} />
        <strong>{error}</strong>
        <button type="button" onClick={onBack}><ArrowLeft size={15} />Kembali ke Antrean</button>
      </section>
    );
  }

  if (!detail) return null;

  const { task, finalProgress } = detail;

  return (
    <section className="evaluator-detail-page">
      <button type="button" className="evaluator-detail-back" onClick={onBack}>
        <ArrowLeft size={16} /> Kembali ke Antrean
      </button>

      <section className="evaluator-detail-card evaluator-detail-overview">
        <div className="evaluator-detail-title-row">
          <div>
            <span className="evaluator-detail-code">{task.kode}</span>
            <h2>{task.nama_pekerjaan}</h2>
            <p>Periksa informasi pekerjaan dan laporan akhir yang telah diverifikasi sebelum memberi nilai.</p>
          </div>
          <span className="evaluator-detail-ready"><CheckCircle2 size={15} />Siap Dievaluasi</span>
        </div>
        <div className="evaluator-detail-facts">
          <div><UserRound size={16} /><span>Staff</span><strong>{task.staff_nama || "-"}</strong></div>
          <div><UserRound size={16} /><span>Supervisor</span><strong>{task.supervisor_nama || "-"}</strong></div>
          <div><CalendarDays size={16} /><span>Deadline Pekerjaan</span><strong>{formatEvaluatorDate(task.deadline)}</strong></div>
          <div><ClipboardCheck size={16} /><span>Progres Terverifikasi</span><strong>{Number(task.progres_terverifikasi) || 0}%</strong></div>
        </div>
        {task.deskripsi && (
          <div className="evaluator-detail-description">
            <h3>Deskripsi Pekerjaan</h3>
            <p>{task.deskripsi}</p>
          </div>
        )}
      </section>

      <section className="evaluator-detail-card evaluator-final-report">
        <header>
          <div><FileText size={17} /><h2>Laporan Progres Terverifikasi</h2></div>
          <span>{formatEvaluatorDate(finalProgress?.tgl_verifikasi)}</span>
        </header>
        {finalProgress?.catatan ? (
          <p>{finalProgress.catatan}</p>
        ) : (
          <p className="evaluator-detail-muted">Tidak ada deskripsi tambahan pada laporan akhir.</p>
        )}
        {finalProgress?.catatan_verifikasi && (
          <div className="evaluator-detail-review-note">
            <strong>Catatan Supervisor</strong>
            <p>{finalProgress.catatan_verifikasi}</p>
          </div>
        )}
        <small>
          Diverifikasi oleh {finalProgress?.supervisor_verifikator || task.supervisor_nama || "Supervisor"}
        </small>
      </section>

      <form className="evaluator-detail-card evaluator-evaluation-form" onSubmit={handleSubmit}>
        <header>
          <div>
            <span>FORM PENILAIAN</span>
            <h2>Nilai Berdasarkan Kriteria</h2>
            <p>Berikan nilai 0–100 untuk setiap kriteria aktif. Nilai akhir dihitung dari bobot kriteria.</p>
          </div>
          {previewScore !== null && (
            <div className="evaluator-detail-score-preview">
              <span>Pratinjau Nilai Akhir</span>
              <strong>{formatEvaluatorCount(previewScore, true)}</strong>
            </div>
          )}
        </header>

        {criteria.length === 0 ? (
          <div className="evaluator-detail-inline-error" role="alert">
            Kriteria evaluasi aktif belum tersedia. Hubungi Admin sebelum melanjutkan.
          </div>
        ) : (
          <>
            {!validWeightTotal && (
              <div className="evaluator-detail-inline-error" role="alert">
                Total bobot kriteria saat ini {formatEvaluatorCount(weightTotal, true)}%. Penilaian tidak dapat dikirim sampai totalnya 100%.
              </div>
            )}
            <div className="evaluator-criteria-list">
              {criteria.map((criterion) => (
                <article className="evaluator-criterion" key={criterion.id}>
                  <div className="evaluator-criterion-heading">
                    <div>
                      <h3>{criterion.nama}</h3>
                      {criterion.deskripsi && <p>{criterion.deskripsi}</p>}
                    </div>
                    <span>Bobot {formatEvaluatorCount(criterion.bobot, true)}%</span>
                  </div>
                  <label>
                    <span>Nilai</span>
                    <div className="evaluator-criterion-input">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        required
                        value={scores[criterion.id] ?? ""}
                        onChange={(event) => updateScore(criterion.id, event.target.value)}
                        aria-label={`Nilai untuk ${criterion.nama}`}
                      />
                      <span>/ 100</span>
                    </div>
                  </label>
                </article>
              ))}
            </div>
            <label className="evaluator-detail-text-field">
              <span>Catatan Evaluasi <small>(opsional)</small></span>
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={5000}
                rows={4}
                placeholder="Tambahkan catatan hasil evaluasi..."
              />
            </label>
            <label className="evaluator-detail-text-field">
              <span>Rekomendasi Tindak Lanjut <small>(opsional)</small></span>
              <textarea
                value={recommendation}
                onChange={(event) => setRecommendation(event.target.value)}
                maxLength={5000}
                rows={4}
                placeholder="Isi jika pekerjaan memerlukan tindak lanjut..."
              />
            </label>
            {error && <div className="evaluator-detail-inline-error" role="alert">{error}</div>}
            <footer className="evaluator-evaluation-actions">
              <button type="button" className="evaluator-detail-secondary" onClick={onBack} disabled={submitting}>
                Kembali
              </button>
              <button
                type="submit"
                className="evaluator-detail-submit"
                disabled={submitting || !validWeightTotal}
              >
                <Send size={15} /> Kirim Hasil Evaluasi
              </button>
            </footer>
          </>
        )}
      </form>
    </section>
  );
}
