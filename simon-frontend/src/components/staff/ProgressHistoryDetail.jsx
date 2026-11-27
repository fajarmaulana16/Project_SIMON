import { useEffect, useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  Clock3,
  Download,
  FileText,
  RefreshCw,
  UserRound,
} from "lucide-react";
import { fetchStaffJobProgressHistory } from "../../services/staff/staffApi";
import {
  formatStaffDate,
  formatStaffDateTime,
  staffStatusLabel,
  staffVerificationLabel,
} from "../../utils/staff/staffFormatters";
import "./ProgressHistoryDetail.css";

function verificationClass(status) {
  return {
    menunggu: "is-warning",
    disetujui: "is-success",
    dikembalikan: "is-danger",
  }[status] || "is-neutral";
}

function VerificationBadge({ status }) {
  return (
    <span className={`staff-progress-timeline-badge ${verificationClass(status)}`}>
      {staffVerificationLabel(status)}
    </span>
  );
}

function DetailField({ label, children }) {
  return (
    <div className="staff-progress-detail-field">
      <span>{label}</span>
      <strong>{children || "-"}</strong>
    </div>
  );
}

export default function ProgressHistoryDetail({
  token,
  taskId,
  downloadError,
  onBack,
  onDownloadAttachment,
}) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    fetchStaffJobProgressHistory(token, taskId)
      .then((data) => {
        if (active) setDetail(data);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || "Gagal memuat riwayat progres pekerjaan.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [token, taskId, retryKey]);

  function retry() {
    setLoading(true);
    setError("");
    setRetryKey((value) => value + 1);
  }

  const job = detail?.job;
  const history = detail?.history || [];

  return (
    <section className="staff-module-page staff-progress-history-detail">
      <button type="button" className="staff-progress-back-button" onClick={onBack}>
        <ArrowLeft size={16} />
        Kembali ke Daftar Riwayat
      </button>

      {loading ? (
        <div className="staff-progress-detail-state" role="status">Memuat detail pekerjaan...</div>
      ) : error ? (
        <div className="staff-progress-detail-state is-error" role="alert">
          <strong>Riwayat pekerjaan gagal dimuat.</strong>
          <span>{error}</span>
          <button type="button" onClick={retry}><RefreshCw size={14} /> Coba Lagi</button>
        </div>
      ) : job ? (
        <>
          <header className="staff-progress-detail-heading">
            <div>
              <span className="staff-progress-detail-code">{job.kode}</span>
              <h1>{job.nama_pekerjaan}</h1>
              <p>Riwayat seluruh pembaruan progres pekerjaan.</p>
            </div>
          </header>

          <section className="staff-progress-job-card" aria-labelledby="staff-progress-job-title">
            <h2 id="staff-progress-job-title">Informasi Pekerjaan</h2>
            <div className="staff-progress-job-grid">
              <DetailField label="Kode pekerjaan">{job.kode}</DetailField>
              <DetailField label="Nama pekerjaan">{job.nama_pekerjaan}</DetailField>
              <DetailField label="Nama proyek">{job.nama_proyek}</DetailField>
              <DetailField label="Supervisor">{job.nama_supervisor}</DetailField>
              <DetailField label="Tanggal mulai">{formatStaffDate(job.tgl_mulai)}</DetailField>
              <DetailField label="Deadline">{formatStaffDate(job.deadline)}</DetailField>
              <DetailField label="Status pekerjaan">
                <span className={`staff-history-badge ${job.status_pekerjaan === "selesai" ? "is-success" : job.status_pekerjaan === "dibatalkan" ? "is-danger" : "is-blue"}`}>
                  {staffStatusLabel(job.status_pekerjaan)}
                </span>
              </DetailField>
              <DetailField label="Progres terakhir">{job.progres_terakhir}%</DetailField>
            </div>
          </section>

          <section className="staff-progress-timeline-section" aria-labelledby="staff-progress-timeline-title">
            <div className="staff-progress-timeline-heading">
              <div>
                <h2 id="staff-progress-timeline-title">Riwayat Pembaruan Progres</h2>
                <p>{history.length} pembaruan, dari yang paling lama hingga terbaru</p>
              </div>
            </div>

            {downloadError && <p className="staff-progress-download-error" role="alert">{downloadError}</p>}

            {history.length === 0 ? (
              <div className="staff-progress-detail-state">
                <strong>Belum ada pembaruan progres</strong>
                <span>Pekerjaan ini belum memiliki laporan progres dari akun Staff Anda.</span>
              </div>
            ) : (
              <ol className="staff-progress-timeline">
                {history.map((item) => (
                  <li className={`staff-progress-timeline-item ${verificationClass(item.status_verifikasi)}`} key={item.id}>
                    <span className="staff-progress-timeline-marker" aria-hidden="true" />
                    <article className="staff-progress-timeline-card">
                      <header className="staff-progress-timeline-card-heading">
                        <div>
                          <strong className="staff-progress-timeline-percent">{item.nilai_progres}%</strong>
                          <span>Progres dilaporkan</span>
                        </div>
                        <VerificationBadge status={item.status_verifikasi} />
                      </header>

                      <div className="staff-progress-timeline-meta">
                        <span><CalendarDays size={14} />{formatStaffDateTime(item.waktu_laporan || item.tanggal_update)}</span>
                        <span><UserRound size={14} />{item.diperbarui_oleh_nama || "Staff"}</span>
                      </div>

                      <div className="staff-progress-timeline-content">
                        <div>
                          <span className="staff-progress-timeline-label">Tahapan pekerjaan saat laporan</span>
                          <p>{item.tahapan || "Tidak tercatat pada laporan ini."}</p>
                        </div>
                        <div>
                          <span className="staff-progress-timeline-label">Deskripsi / catatan</span>
                          <p className="staff-progress-note">{item.catatan || "Tidak ada catatan."}</p>
                        </div>
                      </div>

                      {item.status_verifikasi !== "menunggu" && (
                        <div className="staff-progress-review">
                          <div className="staff-progress-review-meta">
                            <span><UserRound size={14} />Supervisor: {item.diverifikasi_oleh_nama || "-"}</span>
                            <span><Clock3 size={14} />{formatStaffDateTime(item.tgl_verifikasi)}</span>
                          </div>
                          {item.status_verifikasi === "dikembalikan" && (
                            <div className="staff-progress-return-note">
                              <strong>Catatan perbaikan Supervisor</strong>
                              <p>{item.catatan_verifikasi || "Tidak ada alasan perbaikan yang dicatat."}</p>
                            </div>
                          )}
                          {item.status_verifikasi === "disetujui" && item.catatan_verifikasi && (
                            <div className="staff-progress-return-note">
                              <strong>Catatan Supervisor</strong>
                              <p>{item.catatan_verifikasi}</p>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="staff-progress-timeline-attachments">
                        <span className="staff-progress-timeline-label">Lampiran bukti</span>
                        {item.lampiran?.length ? (
                          <ul>
                            {item.lampiran.map((attachment) => (
                              <li key={attachment.id}>
                                <FileText size={15} />
                                <span>{attachment.nama_file}</span>
                                <button
                                  type="button"
                                  onClick={() => onDownloadAttachment(attachment)}
                                  aria-label={`Unduh ${attachment.nama_file}`}
                                >
                                  <Download size={14} />
                                  Unduh
                                </button>
                              </li>
                            ))}
                          </ul>
                        ) : <p>Tidak ada lampiran.</p>}
                      </div>
                    </article>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </>
      ) : null}
    </section>
  );
}
