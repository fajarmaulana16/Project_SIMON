import { useEffect, useState } from "react";
import { AlertCircle, ArrowRight, Clock3, X } from "lucide-react";
import { fetchAdminStatusHistoryDetail } from "../services/riwayatStatusApi";
import { formatIndonesianDateTime } from "../utils/lampiranFormatters";
import { statusLabel, statusTone } from "../utils/statusFormatters";

function StatusChange({ oldStatus, newStatus }) {
  return (
    <span className="audit-status-change">
      {oldStatus
        ? <span className={`audit-status-badge is-${statusTone(oldStatus)}`}>{statusLabel(oldStatus)}</span>
        : <span className="audit-status-initial">Status awal</span>}
      <ArrowRight size={15} aria-hidden="true" />
      <span className={`audit-status-badge is-${statusTone(newStatus)}`}>{statusLabel(newStatus)}</span>
    </span>
  );
}

export default function RiwayatStatusDetailModal({ token, item, onClose }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    fetchAdminStatusHistoryDetail(token, item.id, controller.signal)
      .then((result) => {
        if (active) setDetail(result);
      })
      .catch((detailError) => {
        if (active && detailError.name !== "AbortError") setError(detailError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [item.id, token]);

  useEffect(() => {
    function handleEscape(event) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [onClose]);

  const history = detail?.history || item;

  return (
    <div className="audit-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section
        className="audit-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="status-detail-title"
      >
        <header className="audit-modal-header">
          <div>
            <h3 id="status-detail-title">Detail Riwayat Status</h3>
            <p>{history.nama_pekerjaan} · {history.pekerjaan_kode}</p>
          </div>
          <button
            type="button"
            className="audit-modal-close"
            onClick={onClose}
            aria-label="Tutup detail riwayat"
          >
            <X size={18} />
          </button>
        </header>
        <div className="audit-modal-body">
          <dl className="audit-detail-grid">
            <div><dt>Nama Pekerjaan</dt><dd>{history.nama_pekerjaan || "-"}</dd></div>
            <div><dt>Kode Pekerjaan</dt><dd>{history.pekerjaan_kode || "-"}</dd></div>
            <div>
              <dt>Perubahan Status</dt>
              <dd><StatusChange oldStatus={history.status_lama} newStatus={history.status_baru} /></dd>
            </div>
            <div><dt>Tanggal dan Waktu</dt><dd>{formatIndonesianDateTime(history.created_at)}</dd></div>
            <div>
              <dt>Dilakukan Oleh</dt>
              <dd>
                {history.pelaku_nama || "Pengguna tidak tersedia"}
                {history.pelaku_role ? ` · ${history.pelaku_role}` : ""}
              </dd>
            </div>
            <div><dt>Alasan Perubahan</dt><dd>{history.alasan || "Tidak ada alasan yang dicatat."}</dd></div>
          </dl>

          {loading && <p className="audit-muted">Memuat seluruh riwayat pekerjaan…</p>}
          {error && <p className="audit-inline-alert"><AlertCircle size={16} />{error}</p>}
          {detail?.timeline?.length > 0 && (
            <>
              <h4 className="audit-modal-section-title">Linimasa Perubahan Status</h4>
              <ol className="audit-timeline">
                {detail.timeline.map((entry) => (
                  <li
                    key={entry.id}
                    className={Number(entry.id) === Number(history.id) ? "is-selected" : ""}
                  >
                    <span className="audit-timeline-marker"><Clock3 size={14} /></span>
                    <div className="audit-timeline-content">
                      <time>{formatIndonesianDateTime(entry.created_at)}</time>
                      <StatusChange oldStatus={entry.status_lama} newStatus={entry.status_baru} />
                      {entry.alasan && <p>{entry.alasan}</p>}
                      <small>
                        {entry.pelaku_nama || "Pengguna tidak tersedia"}
                        {entry.pelaku_role ? ` · ${entry.pelaku_role}` : ""}
                      </small>
                    </div>
                  </li>
                ))}
              </ol>
            </>
          )}
          <p className="audit-readonly-note">Riwayat ini bersifat hanya-baca dan tidak dapat diubah dari modul ini.</p>
        </div>
      </section>
    </div>
  );
}
