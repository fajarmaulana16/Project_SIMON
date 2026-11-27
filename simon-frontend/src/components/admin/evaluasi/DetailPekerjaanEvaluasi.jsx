import { useEffect, useState } from "react";
import { AlertCircle, X } from "lucide-react";
import {
  fetchAdminEvaluationAssignmentDetail,
} from "../../../services/adminEvaluationApi";
import { formatAdminEvaluationDateTime } from "../../../utils/adminEvaluationFormatters";
import { statusLabel } from "../../../utils/plannerFormatters";
import "./admin-evaluasi-common.css";

export default function DetailPekerjaanEvaluasi({ token, task, onClose }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function loadDetail() {
      try {
        const data = await fetchAdminEvaluationAssignmentDetail(token, task.id, controller.signal);
        if (!controller.signal.aborted) setDetail(data.task);
      } catch (requestError) {
        if (!controller.signal.aborted) {
          setError(requestError instanceof TypeError
            ? "Tidak dapat terhubung ke backend. Pastikan server berjalan."
            : requestError.message || "Gagal memuat detail pekerjaan.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    loadDetail();
    return () => controller.abort();
  }, [task.id, token]);

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div className="admin-evaluation-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section
        className="admin-evaluation-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-evaluation-task-detail-title"
      >
        <header className="admin-evaluation-modal-heading">
          <div>
            <h3 id="admin-evaluation-task-detail-title">Detail Pekerjaan</h3>
            <p>{detail?.kode || task.kode || "-"} · {detail?.nama_pekerjaan || task.nama_pekerjaan || "-"}</p>
          </div>
          <button type="button" className="admin-evaluation-modal-close" onClick={onClose} aria-label="Tutup">
            <X size={17} />
          </button>
        </header>
        <div className="admin-evaluation-modal-body">
          {loading && <div className="admin-evaluation-modal-state">Memuat detail pekerjaan...</div>}
          {error && <div className="admin-evaluation-error" role="alert"><AlertCircle size={16} /><span>{error}</span></div>}
          {!loading && detail && (
            <>
              <dl className="admin-evaluation-detail-grid">
                <div><dt>Kode Pekerjaan</dt><dd>{detail.kode || "-"}</dd></div>
                <div><dt>Nama Pekerjaan</dt><dd>{detail.nama_pekerjaan || "-"}</dd></div>
                <div><dt>Staff</dt><dd>{detail.staff_nama || "-"}</dd></div>
                <div><dt>Supervisor</dt><dd>{detail.supervisor_nama || "-"}</dd></div>
                <div><dt>Tanggal Verifikasi</dt><dd>{formatAdminEvaluationDateTime(detail.tanggal_verifikasi)}</dd></div>
                <div><dt>Status Pekerjaan</dt><dd>{statusLabel(detail.status)}</dd></div>
                <div><dt>Progres Terverifikasi</dt><dd>{detail.progres_terverifikasi ?? "-"}%</dd></div>
                <div><dt>Evaluator</dt><dd>{detail.evaluator_nama || "Belum Ditugaskan"}</dd></div>
              </dl>
              {detail.deskripsi && (
                <>
                  <h4 className="admin-evaluation-modal-section-title">Deskripsi</h4>
                  <p className="admin-evaluation-modal-text">{detail.deskripsi}</p>
                </>
              )}
              {detail.catatan_progres && (
                <>
                  <h4 className="admin-evaluation-modal-section-title">Catatan Verifikasi</h4>
                  <p className="admin-evaluation-modal-text">{detail.catatan_progres}</p>
                </>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
