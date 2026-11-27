import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { fetchEvaluatorHistoryDetail } from "../../services/evaluator/evaluatorApi";
import { formatEvaluatorCount, formatEvaluatorDate } from "../../utils/evaluator/evaluatorFormatters";
import "./DetailRiwayatEvaluasi.css";

export default function DetailRiwayatEvaluasi({ token, evaluation, onClose }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    fetchEvaluatorHistoryDetail(token, evaluation.id, controller.signal)
      .then((data) => {
        if (active) setDetail(data);
      })
      .catch((requestError) => {
        if (active && requestError.name !== "AbortError") {
          setError(requestError instanceof TypeError
            ? "Tidak dapat terhubung ke backend."
            : requestError.message || "Gagal memuat detail evaluasi.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [evaluation.id, token]);

  useEffect(() => {
    function handleEscape(event) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [onClose]);

  const record = detail?.evaluation || evaluation;

  return (
    <div className="evaluator-history-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section
        className="evaluator-history-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="evaluator-history-detail-title"
      >
        <header className="evaluator-history-modal-heading">
          <div>
            <span className="evaluator-history-modal-code">{record.kode_pekerjaan}</span>
            <h2 id="evaluator-history-detail-title">Detail Evaluasi</h2>
            <p>{record.nama_pekerjaan}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup detail evaluasi">
            <X size={18} />
          </button>
        </header>
        <div className="evaluator-history-modal-body">
          {loading && <div className="evaluator-history-detail-state">Memuat rincian evaluasi...</div>}
          {error && (
            <div className="evaluator-history-error" role="alert">
              <AlertCircle size={16} /><span>{error}</span>
            </div>
          )}

          <dl className="evaluator-history-detail-grid">
            <div><dt>Kode Pekerjaan</dt><dd>{record.kode_pekerjaan || "—"}</dd></div>
            <div><dt>Nama Pekerjaan</dt><dd>{record.nama_pekerjaan || "—"}</dd></div>
            <div><dt>Staff</dt><dd>{record.staff_nama || "—"}</dd></div>
            <div><dt>Tanggal Evaluasi</dt><dd>{formatEvaluatorDate(record.tgl_evaluasi)}</dd></div>
            <div><dt>Nilai Akhir</dt><dd className="evaluator-history-final-score">{formatEvaluatorCount(record.skor_akhir, true)}</dd></div>
            <div><dt>Status</dt><dd><span className="evaluator-history-status"><CheckCircle2 size={13} /> Selesai</span></dd></div>
          </dl>

          <section className="evaluator-history-detail-section">
            <h3>Rincian Nilai Kriteria</h3>
            {detail?.criteria?.length ? (
              <div className="evaluator-history-criteria-wrap">
                <table className="evaluator-history-criteria">
                  <thead>
                    <tr><th>Kriteria</th><th>Bobot</th><th>Nilai</th><th>Catatan</th></tr>
                  </thead>
                  <tbody>
                    {detail.criteria.map((criterion) => (
                      <tr key={criterion.nama}>
                        <td>{criterion.nama}</td>
                        <td>{formatEvaluatorCount(criterion.bobot, true)}%</td>
                        <td><strong>{formatEvaluatorCount(criterion.skor, true)}</strong></td>
                        <td>{criterion.catatan || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              !loading && <p className="evaluator-history-detail-empty">Rincian nilai kriteria tidak tersedia.</p>
            )}
          </section>

          <section className="evaluator-history-detail-section">
            <h3>Catatan Evaluator</h3>
            <p className="evaluator-history-detail-text">
              {record.catatan || "Tidak ada catatan evaluasi yang tersimpan."}
            </p>
          </section>

          <section className="evaluator-history-detail-section">
            <h3>Rekomendasi</h3>
            <p className="evaluator-history-detail-text">
              {record.rekomendasi || "Tidak ada rekomendasi yang tersimpan."}
            </p>
          </section>
        </div>
      </section>
    </div>
  );
}
