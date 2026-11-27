import { useEffect, useState } from "react";
import { AlertCircle, Download, X } from "lucide-react";
import {
  downloadBlob,
  fileExtension,
  formatFileSize,
  formatIndonesianDate,
  formatIndonesianDateTime,
} from "../utils/lampiranFormatters";
import {
  fetchAdminAttachmentDetail,
  fetchAdminAttachmentFile,
} from "../services/lampiranApi";

function previewKind(fileName) {
  const extension = String(fileName || "").split(".").pop().toLowerCase();
  if (extension === "pdf") return "pdf";
  if (["jpg", "jpeg", "png", "gif", "webp"].includes(extension)) return "image";
  return "";
}

export default function LampiranDetailModal({ token, attachment, onClose }) {
  const [detail, setDetail] = useState(attachment);
  const [previewUrl, setPreviewUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const [previewError, setPreviewError] = useState("");

  useEffect(() => {
    let active = true;
    let objectUrl = "";
    const controller = new AbortController();

    async function loadDetail() {
      setLoading(true);
      setError("");
      setPreviewError("");
      setPreviewUrl("");
      try {
        const result = await fetchAdminAttachmentDetail(
          token,
          attachment.id,
          controller.signal
        );
        if (!active) return;
        const nextDetail = result.attachment;
        setDetail(nextDetail);

        if (previewKind(nextDetail.nama_file)) {
          try {
            const file = await fetchAdminAttachmentFile(token, attachment.id, true);
            if (!active) return;
            objectUrl = window.URL.createObjectURL(file);
            setPreviewUrl(objectUrl);
          } catch (previewLoadError) {
            if (active) setPreviewError(previewLoadError.message);
          }
        }
      } catch (detailError) {
        if (active && detailError.name !== "AbortError") setError(detailError.message);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadDetail();
    return () => {
      active = false;
      controller.abort();
      if (objectUrl) window.URL.revokeObjectURL(objectUrl);
    };
  }, [attachment.id, token]);

  useEffect(() => {
    function handleEscape(event) {
      if (event.key === "Escape" && !downloading) onClose();
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [downloading, onClose]);

  async function handleDownload() {
    setDownloading(true);
    setError("");
    try {
      const file = await fetchAdminAttachmentFile(token, detail.id);
      downloadBlob(file, detail.nama_file);
    } catch (downloadError) {
      setError(downloadError.message);
    } finally {
      setDownloading(false);
    }
  }

  const kind = previewKind(detail.nama_file);

  return (
    <div className="audit-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !downloading) onClose();
    }}>
      <section
        className="audit-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="attachment-detail-title"
      >
        <header className="audit-modal-header">
          <div>
            <h3 id="attachment-detail-title">Detail Lampiran</h3>
            <p>{detail.nama_file}</p>
          </div>
          <button
            type="button"
            className="audit-modal-close"
            onClick={onClose}
            aria-label="Tutup detail lampiran"
            disabled={downloading}
          >
            <X size={18} />
          </button>
        </header>
        <div className="audit-modal-body">
          <dl className="audit-detail-grid">
            <div><dt>Pekerjaan</dt><dd>{detail.nama_pekerjaan || "-"}</dd></div>
            <div><dt>Kode Pekerjaan</dt><dd>{detail.pekerjaan_kode || "-"}</dd></div>
            <div>
              <dt>Diunggah Oleh</dt>
              <dd>
                {detail.pengunggah_nama || "Pengguna tidak tersedia"}
                {detail.pengunggah_role ? ` · ${detail.pengunggah_role}` : ""}
              </dd>
            </div>
            <div><dt>Tanggal Upload</dt><dd>{formatIndonesianDateTime(detail.created_at)}</dd></div>
            <div><dt>Ukuran File</dt><dd>{formatFileSize(detail.ukuran_byte)}</dd></div>
            <div><dt>Ekstensi</dt><dd>{fileExtension(detail.nama_file)}</dd></div>
            {detail.tanggal_progres && (
              <div><dt>Tanggal Progres Terkait</dt><dd>{formatIndonesianDate(detail.tanggal_progres)}</dd></div>
            )}
            {detail.keterangan && <div><dt>Keterangan</dt><dd>{detail.keterangan}</dd></div>}
          </dl>

          {(kind === "image" || kind === "pdf") && (
            <>
              <h4 className="audit-modal-section-title">Pratinjau</h4>
              {loading && <p className="audit-muted">Memuat pratinjau file…</p>}
              {previewError && (
                <p className="audit-inline-alert"><AlertCircle size={16} />{previewError}</p>
              )}
              {previewUrl && kind === "image" && (
                <div className="audit-image-preview">
                  <img src={previewUrl} alt={`Pratinjau ${detail.nama_file}`} />
                </div>
              )}
              {previewUrl && kind === "pdf" && (
                <iframe
                  className="audit-pdf-preview"
                  title={`Pratinjau ${detail.nama_file}`}
                  src={previewUrl}
                />
              )}
            </>
          )}

          {error && <p className="audit-inline-alert"><AlertCircle size={16} />{error}</p>}
          {!kind && (
            <p className="audit-preview-note">
              Pratinjau tidak tersedia untuk format ini. Unduh file untuk membukanya.
            </p>
          )}
          <div className="audit-modal-actions">
            <button
              type="button"
              className="audit-primary-button"
              onClick={handleDownload}
              disabled={downloading || loading}
            >
              <Download size={15} />
              {downloading ? "Mengunduh…" : "Unduh File"}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
