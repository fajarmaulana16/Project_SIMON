import { useState } from "react";
import { CheckCircle2, Download, Paperclip, RotateCcw, X } from "lucide-react";
import {
  formatDate,
  statusLabel,
} from "../../../utils/supervisorFormatters";
import "./ProgresStaff.css";
import useConfirm from "../../../hooks/useConfirm";

function formatDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? formatDate(value)
    : date.toLocaleString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
}

function verificationLabel(status) {
  return {
    menunggu: "Menunggu verifikasi",
    dikembalikan: "Perlu perbaikan",
    disetujui: "Disetujui",
  }[status] || "Status tidak tersedia";
}

export default function ProgresStaffDetail({
  report,
  detail,
  loading,
  error,
  saving,
  downloadingAttachment,
  onReview,
  onDownloadAttachment,
  onClose,
}) {
  const confirm = useConfirm();
  const [revisionNote, setRevisionNote] = useState("");
  const [showReturnForm, setShowReturnForm] = useState(false);
  const [actionMessage, setActionMessage] = useState("");
  const progress = detail?.progress || detail || report;
  const history = detail?.history || [];
  const attachments = progress.attachments || [];
  const detailAvailable = Boolean(detail);
  const isPending = progress.status_verifikasi === "menunggu";
  const isFinalRequest = isPending && Number(progress.nilai_progres) === 100;
  const previousProgress = Number(progress.progres_sebelumnya) || 0;
  const proposedProgress = Number(progress.nilai_progres) || 0;

  async function approve() {
    const confirmation = isFinalRequest
      ? "Verifikasi penyelesaian pekerjaan ini? Setelah disetujui, pekerjaan akan masuk antrean Evaluator."
      : "Setujui laporan progres ini?";
    const accepted = await confirm({
      variant: isFinalRequest ? "approve" : "approve",
      title: isFinalRequest ? "Verifikasi Penyelesaian" : "Setujui Laporan",
      description: confirmation,
      confirmText: isFinalRequest ? "Verifikasi Penyelesaian" : "Ya, Setujui",
      cancelText: "Batal",
    });
    if (!accepted) return;
    const result = await onReview(report.id, "approve", "");
    if (result) setActionMessage(result.message || "Laporan berhasil diperiksa.");
  }

  async function returnForRevision(event) {
    event.preventDefault();
    if (!revisionNote.trim()) return;
    const result = await onReview(report.id, "return", revisionNote);
    if (result) {
      setActionMessage(result.message || "Laporan dikembalikan kepada Staff.");
      setRevisionNote("");
      setShowReturnForm(false);
    }
  }

  return (
    <div className="supervisor-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving && !downloadingAttachment) onClose();
    }}>
      <section
        className="supervisor-workflow-modal progress-detail-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="progress-detail-title"
      >
        <div className="supervisor-modal-heading">
          <div>
            <span>{progress.kode_pekerjaan || "Laporan Progres"} · {progress.nama_rencana || "Pekerjaan mandiri"}</span>
            <h2 id="progress-detail-title">{progress.nama_pekerjaan}</h2>
            <p>Dilaporkan oleh {progress.staff_nama || "Staff"} · {formatDateTime(progress.waktu_pengiriman || progress.created_at)}</p>
          </div>
          <span className={`progress-status progress-status-${progress.status_verifikasi}`}>
            {verificationLabel(progress.status_verifikasi)}
          </span>
          <button
            type="button"
            className="sd-icon-button"
            onClick={onClose}
            aria-label="Tutup pemeriksaan laporan"
            disabled={Boolean(saving || downloadingAttachment)}
          >
            <X size={17} />
          </button>
        </div>

        {loading ? <div className="sd-empty">Memuat detail laporan progres...</div>
          : error && !detailAvailable ? <div className="sd-empty" role="alert">{error}</div> : (
            <>
              {isFinalRequest && (
                <div className="progress-detail-final-banner">
                  <strong>Pengajuan penyelesaian pekerjaan</strong>
                  Staf mengajukan progres 100%. Pastikan hasil pekerjaan sesuai, tidak ada pekerjaan yang tersisa, dan bukti yang dibutuhkan sudah diperiksa. Persetujuan Supervisor diperlukan sebelum masuk antrean Evaluator.
                </div>
              )}

              <div className="progress-detail-sections">
                <section className="progress-detail-section">
                  <h3>Informasi Pekerjaan</h3>
                  <div className="progress-detail-grid">
                    <div className="progress-detail-item"><span>Kode pekerjaan</span><strong>{progress.kode_pekerjaan || "-"}</strong></div>
                    <div className="progress-detail-item"><span>Rencana asal</span><strong>{progress.nama_rencana || "Pekerjaan mandiri"}</strong></div>
                    <div className="progress-detail-item"><span>Prioritas</span><strong>{progress.prioritas || "Belum ditentukan"}</strong></div>
                    <div className="progress-detail-item"><span>Status pekerjaan</span><strong>{statusLabel(progress.status_pekerjaan)}</strong></div>
                    <div className="progress-detail-item"><span>Deadline</span><strong>{formatDate(progress.deadline)}</strong></div>
                    <div className="progress-detail-item"><span>Nama Staff</span><strong>{progress.staff_nama || "-"}</strong></div>
                    <div className="progress-detail-item"><span>Waktu laporan</span><strong>{formatDateTime(progress.waktu_pengiriman || progress.created_at)}</strong></div>
                    <div className="progress-detail-item"><span>Diperiksa oleh</span><strong>{progress.diverifikasi_oleh || "-"}</strong></div>
                    <div className="progress-detail-item"><span>Waktu pemeriksaan</span><strong>{formatDateTime(progress.tgl_verifikasi)}</strong></div>
                  </div>
                </section>

                <section className="progress-detail-section">
                  <h3>Progres Pekerjaan</h3>
                  <div className="progress-detail-grid">
                    <div className="progress-detail-item"><span>Progres sebelumnya yang disetujui</span><strong>{previousProgress}%</strong></div>
                    <div className="progress-detail-item"><span>Progres yang diajukan</span><strong>{proposedProgress}%</strong></div>
                    <div className="progress-detail-item"><span>Perubahan</span><strong>{proposedProgress - previousProgress > 0 ? "+" : ""}{proposedProgress - previousProgress}%</strong></div>
                    <div className="progress-detail-item"><span>Tanggal progres</span><strong>{formatDate(progress.tanggal_update)}</strong></div>
                  </div>
                  <div className="progress-bar" role="progressbar" aria-valuenow={proposedProgress} aria-valuemin={0} aria-valuemax={100} aria-label={`Progres ${progress.nama_pekerjaan}`}>
                    <span style={{ width: `${Math.min(100, Math.max(0, proposedProgress))}%` }} />
                  </div>
                  <div className="progress-detail-section">
                    <h3>Deskripsi dan catatan Staff</h3>
                    <p className="progress-detail-note">{progress.catatan || "Tidak ada deskripsi atau catatan."}</p>
                  </div>
                  {progress.catatan_verifikasi && (
                    <div className="progress-detail-section">
                      <h3>Catatan pemeriksaan sebelumnya</h3>
                      <p className="progress-detail-note">{progress.catatan_verifikasi}</p>
                    </div>
                  )}
                </section>

                <section className="progress-detail-section">
                  <h3>Lampiran Bukti</h3>
                  {attachments.length === 0 ? <p className="progress-detail-empty">Tidak ada lampiran untuk laporan ini.</p> : (
                    <div className="progress-detail-attachments">
                      {attachments.map((attachment) => (
                        <button
                          type="button"
                          key={attachment.id}
                          onClick={() => onDownloadAttachment(attachment)}
                          disabled={Boolean(downloadingAttachment)}
                        >
                          <Paperclip size={14} />
                          <span>{attachment.nama_file}</span>
                          <Download size={14} />
                          {downloadingAttachment === String(attachment.id) && <small>Mengunduh...</small>}
                        </button>
                      ))}
                    </div>
                  )}
                </section>

                <section className="progress-detail-section">
                  <h3>Riwayat Progres</h3>
                  {history.length === 0 ? <p className="progress-detail-empty">Belum ada laporan progres sebelumnya.</p> : (
                    <ol className="progress-history-list">
                      {history.map((entry) => (
                        <li key={entry.id}>
                          <strong>{Number(entry.nilai_progres) || 0}% · {formatDate(entry.tanggal_update)}</strong>
                          <small>
                            {entry.staff_nama || "Staff"} · {verificationLabel(entry.status_verifikasi)}
                            {entry.diverifikasi_oleh ? ` oleh ${entry.diverifikasi_oleh}` : ""}
                            {entry.created_at ? ` · ${formatDateTime(entry.created_at)}` : ""}
                          </small>
                          <p>{entry.catatan || "Tidak ada deskripsi."}</p>
                          {entry.catatan_verifikasi && <p>Catatan Supervisor: {entry.catatan_verifikasi}</p>}
                          {entry.attachments?.length > 0 && (
                            <small>{entry.attachments.length} lampiran pada laporan ini</small>
                          )}
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              </div>
            </>
          )}

        {error && detailAvailable && <p className="progress-detail-error" role="alert">{error}</p>}
        {actionMessage && <p className="progress-detail-message" role="status">{actionMessage}</p>}
        {!loading && detailAvailable && isPending && (
          <>
            {showReturnForm && (
              <form className="progress-review-form" onSubmit={returnForRevision}>
                <label htmlFor="progress-revision-note">Catatan perbaikan wajib diisi</label>
                <textarea
                  id="progress-revision-note"
                  value={revisionNote}
                  onChange={(event) => setRevisionNote(event.target.value)}
                  maxLength={2000}
                  required
                  autoFocus
                  placeholder="Jelaskan bagian yang harus diperbaiki oleh Staff"
                />
                <small>{revisionNote.length}/2000 karakter</small>
                <div className="progress-modal-actions">
                  <button type="button" onClick={() => setShowReturnForm(false)} disabled={saving}>Batal</button>
                  <button type="submit" className="progress-return" disabled={saving || !revisionNote.trim()}>
                    <RotateCcw size={14} /> {saving ? "Menyimpan..." : "Kirim Catatan Perbaikan"}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
        <div className="progress-modal-actions">
          {!loading && detailAvailable && isPending && !showReturnForm && (
            <>
              <button type="button" className="progress-return" onClick={() => setShowReturnForm(true)} disabled={saving || Boolean(downloadingAttachment)}>
                <RotateCcw size={14} /> Minta Perbaikan
              </button>
              <button type="button" className="progress-approve" onClick={approve} disabled={saving || Boolean(downloadingAttachment)}>
                <CheckCircle2 size={14} />
                {saving ? "Menyimpan..." : isFinalRequest ? "Verifikasi Penyelesaian" : "Setujui Progres"}
              </button>
            </>
          )}
          <button type="button" onClick={onClose} disabled={saving || Boolean(downloadingAttachment)}>Tutup</button>
        </div>
      </section>
    </div>
  );
}
