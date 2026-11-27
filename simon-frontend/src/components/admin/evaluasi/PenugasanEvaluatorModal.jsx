import { useEffect, useState } from "react";
import { AlertCircle, X } from "lucide-react";
import useConfirm from "../../../hooks/useConfirm";
import { assignAdminTaskEvaluator } from "../../../services/adminWorkApi";
import { formatAdminEvaluationDateTime } from "../../../utils/adminEvaluationFormatters";
import "./admin-evaluasi-common.css";
import "./PenugasanEvaluatorModal.css";

export default function PenugasanEvaluatorModal({
  token,
  task,
  evaluators,
  onClose,
  onAssigned,
}) {
  const confirm = useConfirm();
  const [selectedEvaluatorId, setSelectedEvaluatorId] = useState(
    task.evaluator_id ? String(task.evaluator_id) : ""
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape" && !saving) onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, saving]);

  const currentEvaluatorUnavailable = task.evaluator_id &&
    !evaluators.some((evaluator) => String(evaluator.id) === String(task.evaluator_id));
  const selectedEvaluator = evaluators.find(
    (evaluator) => String(evaluator.id) === selectedEvaluatorId
  );
  const changed = selectedEvaluatorId !== String(task.evaluator_id || "");

  async function submitAssignment() {
    if (!changed || saving) return;
    const isRemoving = selectedEvaluatorId === "";
    const accepted = await confirm({
      variant: isRemoving ? "warning" : "approve",
      title: isRemoving ? "Kosongkan Penugasan" : "Tugaskan Evaluator",
      description: isRemoving
        ? `Kosongkan penugasan Evaluator pada pekerjaan "${task.nama_pekerjaan}"? Pekerjaan tidak akan muncul pada antrean Evaluator sampai ditugaskan kembali.`
        : `Tetapkan ${selectedEvaluator?.nama || "Evaluator yang dipilih"} sebagai satu-satunya Evaluator untuk "${task.nama_pekerjaan}"?`,
      confirmText: isRemoving ? "Kosongkan Penugasan" : "Ya, Tugaskan",
      cancelText: "Batal",
    });
    if (!accepted) return;

    setSaving(true);
    setError("");
    try {
      await assignAdminTaskEvaluator(
        token,
        task.id,
        selectedEvaluatorId ? Number(selectedEvaluatorId) : null
      );
      onAssigned();
    } catch (requestError) {
      setError(requestError.message || "Gagal menyimpan penugasan Evaluator.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="admin-evaluation-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onClose();
    }}>
      <section
        className="admin-evaluation-modal admin-evaluation-assignment-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-evaluation-assignment-modal-title"
      >
        <header className="admin-evaluation-modal-heading">
          <div>
            <h3 id="admin-evaluation-assignment-modal-title">Penugasan Evaluator</h3>
            <p>{task.kode || "-"} · {task.nama_pekerjaan || "-"}</p>
          </div>
          <button type="button" className="admin-evaluation-modal-close" onClick={onClose} disabled={saving} aria-label="Tutup">
            <X size={17} />
          </button>
        </header>
        <div className="admin-evaluation-modal-body">
          {error && <div className="admin-evaluation-error admin-evaluation-modal-error" role="alert"><AlertCircle size={16} /><span>{error}</span></div>}

          <p className="admin-evaluation-assignment-note">
            Pekerjaan hanya dapat ditugaskan setelah diverifikasi Supervisor. Satu pekerjaan memiliki satu Evaluator aktif.
          </p>

          <dl className="admin-evaluation-detail-grid">
            <div><dt>Nama Staff</dt><dd>{task.staff_nama || "-"}</dd></div>
            <div><dt>Nama Supervisor</dt><dd>{task.supervisor_nama || "-"}</dd></div>
            <div><dt>Tanggal Verifikasi</dt><dd>{formatAdminEvaluationDateTime(task.tanggal_verifikasi)}</dd></div>
            <div><dt>Evaluator saat ini</dt><dd>{task.evaluator_nama || "Belum Ditugaskan"}</dd></div>
          </dl>

          <label className="admin-evaluation-field admin-evaluation-assignment-select">
            <span>Pilih Evaluator</span>
            <select
              value={selectedEvaluatorId}
              onChange={(event) => setSelectedEvaluatorId(event.target.value)}
              disabled={saving}
            >
              <option value="">Belum Ditugaskan</option>
              {currentEvaluatorUnavailable && (
                <option value={String(task.evaluator_id)} disabled>
                  {task.evaluator_nama || "Evaluator tidak aktif"} (tidak tersedia)
                </option>
              )}
              {evaluators.map((evaluator) => (
                <option value={String(evaluator.id)} key={evaluator.id}>{evaluator.nama}</option>
              ))}
            </select>
          </label>

          <footer className="admin-evaluation-modal-actions">
            <button type="button" className="admin-evaluation-button" onClick={onClose} disabled={saving}>Batal</button>
            <button
              type="button"
              className="admin-evaluation-button is-primary"
              onClick={submitAssignment}
              disabled={!changed || saving}
            >
              {saving ? "Menyimpan..." : selectedEvaluatorId ? "Tugaskan Evaluator" : "Kosongkan Penugasan"}
            </button>
          </footer>
        </div>
      </section>
    </div>
  );
}
