import { useEffect, useState } from "react";
import { AlertCircle, Info, X } from "lucide-react";
import { fetchAdminEvaluationResultDetail } from "../../../services/adminEvaluationApi";
import {
  formatAdminEvaluationDate,
  formatAdminEvaluationScore,
} from "../../../utils/adminEvaluationFormatters";
import "./admin-evaluasi-common.css";
import "./DetailHasilEvaluasi.css";

function displayText(value) {
  return value === null || value === undefined || String(value).trim() === ""
    ? "—"
    : String(value);
}

export default function DetailHasilEvaluasi({ token, evaluation, onClose }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function loadDetail() {
      try {
        const data = await fetchAdminEvaluationResultDetail(token, evaluation.id, controller.signal);
        if (!controller.signal.aborted) setDetail(data);
      } catch (requestError) {
        if (!controller.signal.aborted) {
          setError(requestError instanceof TypeError
            ? "Tidak dapat terhubung ke backend. Pastikan server berjalan."
            : requestError.message || "Gagal memuat detail hasil evaluasi.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    loadDetail();
    return () => controller.abort();
  }, [evaluation.id, token]);

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const record = detail?.evaluation;
  const criteria = detail?.criteria || [];
  const hasHistoricalSnapshot = Boolean(detail?.snapshotAvailable);

  return (
    <div className="admin-evaluation-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section
        className="admin-evaluation-modal admin-evaluation-result-detail-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-evaluation-result-detail-title"
      >
        <header className="admin-evaluation-modal-heading">
          <div>
            <h3 id="admin-evaluation-result-detail-title">Detail Hasil Evaluasi</h3>
            <p>{record?.kode_pekerjaan || evaluation.kode_pekerjaan || "-"} · {record?.nama_pekerjaan || evaluation.nama_pekerjaan || "-"}</p>
          </div>
          <button type="button" className="admin-evaluation-modal-close" onClick={onClose} aria-label="Tutup">
            <X size={17} />
          </button>
        </header>
        <div className="admin-evaluation-modal-body">
          {loading && <div className="admin-evaluation-modal-state">Memuat detail hasil evaluasi...</div>}
          {error && <div className="admin-evaluation-error" role="alert"><AlertCircle size={16} /><span>{error}</span></div>}
          {!loading && record && (
            <>
              <h4 className="admin-evaluation-modal-section-title admin-evaluation-first-section">Informasi Pekerjaan dan Evaluasi</h4>
              <dl className="admin-evaluation-detail-grid">
                <div><dt>Kode Pekerjaan</dt><dd>{displayText(record.kode_pekerjaan)}</dd></div>
                <div><dt>Nama Pekerjaan</dt><dd>{displayText(record.nama_pekerjaan)}</dd></div>
                <div><dt>Staff</dt><dd>{displayText(record.staff_nama)}</dd></div>
                <div><dt>Supervisor</dt><dd>{displayText(record.supervisor_nama)}</dd></div>
                <div><dt>Evaluator</dt><dd>{displayText(record.evaluator_nama)}</dd></div>
                <div><dt>Tanggal Evaluasi</dt><dd>{formatAdminEvaluationDate(record.tgl_evaluasi)}</dd></div>
              </dl>

              <h4 className="admin-evaluation-modal-section-title">Rincian Nilai Kriteria</h4>
              {detail.snapshotColumnsAvailable && !hasHistoricalSnapshot && (
                <div className="admin-evaluation-inline-note">
                  <Info size={15} />
                  <span>Snapshot nama dan bobot kriteria tidak tersedia untuk evaluasi ini. Bobot yang ditampilkan berasal dari Master Data saat ini dan bukan bukti bobot historis ketika evaluasi dilakukan.</span>
                </div>
              )}
              {!detail.snapshotColumnsAvailable && (
                <div className="admin-evaluation-inline-note">
                  <Info size={15} />
                  <span>Kolom snapshot kriteria belum tersedia di database aktif. Bobot yang ditampilkan berasal dari Master Data saat ini; evaluasi lama tidak dapat diberi bobot historis secara akurat.</span>
                </div>
              )}
              <div className="admin-evaluation-table-wrap admin-evaluation-criteria-table-wrap">
                <table className="admin-evaluation-table admin-evaluation-criteria-table">
                  <thead>
                    <tr>
                      <th>Kriteria</th>
                      <th>Bobot</th>
                      <th>Nilai</th>
                      <th>Catatan Kriteria</th>
                    </tr>
                  </thead>
                  <tbody>
                    {criteria.length === 0 ? (
                      <tr><td className="admin-evaluation-table-state" colSpan="4">Rincian nilai kriteria tidak tersedia.</td></tr>
                    ) : criteria.map((criterion, index) => {
                      const criterionName = criterion.kriteria_nama_snapshot ||
                        criterion.kriteria_nama_saat_ini ||
                        "Kriteria tidak lagi tersedia";
                      const weight = hasHistoricalSnapshot
                        ? criterion.bobot_snapshot
                        : criterion.bobot_saat_ini;
                      return (
                        <tr key={`${criterion.kriteria_nama_snapshot || criterion.kriteria_nama_saat_ini || "criterion"}-${index}`}>
                          <td>{criterionName}</td>
                          <td>{weight === null || weight === undefined ? "—" : `${formatAdminEvaluationScore(weight)}%`}</td>
                          <td className="admin-evaluation-criterion-score">{formatAdminEvaluationScore(criterion.skor)}</td>
                          <td>{displayText(criterion.catatan)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="admin-evaluation-weight-caption">
                {hasHistoricalSnapshot
                  ? "Bobot menggunakan snapshot yang tersimpan saat penilaian."
                  : "Bobot ditandai sebagai data Master saat ini, bukan bobot historis."}
              </p>

              <div className="admin-evaluation-score-summary">
                <span>Nilai Akhir</span>
                <strong>{formatAdminEvaluationScore(record.skor_akhir)}</strong>
              </div>

              <h4 className="admin-evaluation-modal-section-title">Catatan Evaluator</h4>
              <p className="admin-evaluation-modal-text">{displayText(record.catatan)}</p>

              <h4 className="admin-evaluation-modal-section-title">Rekomendasi</h4>
              <p className="admin-evaluation-modal-text">{displayText(record.rekomendasi)}</p>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
