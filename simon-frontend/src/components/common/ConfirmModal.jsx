import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Send,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import "./ConfirmModal.css";

const VARIANT_CONFIG = {
  info: { Icon: Info, title: "Konfirmasi", tone: "blue" },
  approve: { Icon: CheckCircle2, title: "Setujui", tone: "green" },
  warning: { Icon: AlertTriangle, title: "Peringatan", tone: "yellow" },
  delete: { Icon: Trash2, title: "Hapus Data", tone: "red" },
  cancel: { Icon: Undo2, title: "Batalkan", tone: "orange" },
  send: { Icon: Send, title: "Kirim", tone: "blue" },
};

export default function ConfirmModal({ options, onCancel, onConfirm }) {
  const variant = VARIANT_CONFIG[options.variant] || VARIANT_CONFIG.info;
  const Icon = variant.Icon;
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    function handleEscape(event) {
      if (event.key === "Escape" && !loading) onCancel();
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [loading, onCancel]);

  async function handleConfirm() {
    if (options.requireReason && !reason.trim()) {
      setError(options.reasonError || "Alasan wajib diisi.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await onConfirm(options.requireReason ? reason.trim() : undefined);
    } catch (requestError) {
      setError(requestError?.message || "Tindakan gagal dijalankan.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="confirm-modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !loading) onCancel();
    }}>
      <section
        className={`confirm-modal confirm-modal-${variant.tone}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        aria-describedby="confirm-modal-description"
      >
        <button
          type="button"
          className="confirm-modal-close"
          onClick={onCancel}
          disabled={loading}
          aria-label="Tutup konfirmasi"
        >
          <X size={18} />
        </button>
        <div className="confirm-modal-icon"><Icon size={24} /></div>
        <h2 id="confirm-modal-title">{options.title || variant.title}</h2>
        <p id="confirm-modal-description">{options.description}</p>

        {options.requireReason && (
          <label className="confirm-modal-reason">
            <span>{options.reasonLabel || "Alasan"}</span>
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder={options.reasonPlaceholder || "Tuliskan alasan..."}
              rows={4}
              disabled={loading}
            />
          </label>
        )}

        {error && <div className="confirm-modal-error" role="alert">{error}</div>}

        <div className="confirm-modal-actions">
          <button type="button" className="confirm-modal-cancel" onClick={onCancel} disabled={loading}>
            {options.cancelText || "Batal"}
          </button>
          <button type="button" className="confirm-modal-submit" onClick={handleConfirm} disabled={loading}>
            {loading ? (options.loadingText || "Memproses...") : (options.confirmText || "Ya, Lanjutkan")}
          </button>
        </div>
      </section>
    </div>
  );
}
