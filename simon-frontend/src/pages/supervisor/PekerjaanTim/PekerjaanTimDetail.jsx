import { Download, Paperclip, X } from "lucide-react";
import {
  formatDate,
  statusLabel,
  verificationLabel,
} from "../../../utils/supervisorFormatters";
import "./PekerjaanTim.css";

function isCompleted(task) {
  return task.status === "selesai" ||
    (task.status === "menunggu_evaluasi" && Number(task.progres_terverifikasi) >= 100);
}

function daysUntilDeadline(value) {
  const dateText = String(value || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText)) return null;
  const [year, month, day] = dateText.split("-").map(Number);
  const deadline = Date.UTC(year, month - 1, day);
  const today = new Date();
  const currentDate = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((deadline - currentDate) / 86400000);
}

function displayPlanName(task) {
  return task.nama_rencana || task.rencana || task.judul_rencana ||
    (task.rencana_id ? `Rencana #${task.rencana_id}` : "Pekerjaan mandiri");
}

function calendarDuration(task) {
  if (task.durasi_hari) return Number(task.durasi_hari);
  const start = String(task.tgl_rencana_mulai || "").slice(0, 10);
  const end = String(task.tgl_rencana_selesai || "").slice(0, 10);
  if (!start || !end) return null;
  const startDate = new Date(`${start}T00:00:00`);
  const endDate = new Date(`${end}T00:00:00`);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) return null;
  return Math.max(1, Math.round((endDate - startDate) / 86400000) + 1);
}

function completedDuration(startValue, endValue) {
  const toTimestamp = (value) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ""));
    if (!match) return null;
    const [, year, month, day] = match.map(Number);
    const timestamp = Date.UTC(year, month - 1, day);
    const date = new Date(timestamp);
    return date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
      ? timestamp
      : null;
  };
  const start = toTimestamp(startValue);
  const end = toTimestamp(endValue);
  if (start === null || end === null) return null;
  return Math.max(1, Math.floor((end - start) / 86400000) + 1);
}

function hasValue(value) {
  return value !== null && value !== undefined && String(value).trim() !== "";
}

function archiveTimeline(task, progressHistory, statusHistory, evaluations) {
  const events = [];
  if (task.created_at) {
    events.push({
      id: `created-${task.id}`,
      time: task.created_at,
      title: "Pekerjaan dibuat dan ditugaskan",
      actor: task.ditugaskan_oleh,
      description: task.staff_nama ? `PIC Staff: ${task.staff_nama}` : "",
    });
  }
  progressHistory.forEach((progress) => {
    events.push({
      id: `progress-${progress.id}`,
      time: progress.created_at || progress.tanggal_update,
      title: `Staff mengirim progres ${Number(progress.nilai_progres) || 0}%`,
      actor: progress.staff_nama || task.staff_nama,
      description: progress.catatan,
      attachments: progress.attachments || [],
    });
    if (progress.tgl_verifikasi) {
      events.push({
        id: `verification-${progress.id}`,
        time: progress.tgl_verifikasi,
        title: `Laporan progres ${verificationLabel(progress.status_verifikasi).toLowerCase()}`,
        actor: progress.diverifikasi_oleh,
        description: progress.catatan_verifikasi,
      });
    }
  });
  statusHistory.forEach((entry) => {
    events.push({
      id: `status-${entry.id}`,
      time: entry.created_at,
      title: `${entry.status_lama ? `${statusLabel(entry.status_lama)} → ` : ""}${statusLabel(entry.status_baru)}`,
      actor: entry.diubah_oleh,
      description: entry.alasan,
    });
  });
  if (["selesai", "dibatalkan"].includes(task.status) &&
      task.tanggal_akhir &&
      !statusHistory.some((entry) => entry.status_baru === task.status)) {
    events.push({
      id: `final-status-${task.id}`,
      time: task.tanggal_akhir,
      title: `Pekerjaan ${statusLabel(task.status).toLowerCase()}`,
      actor: task.supervisor_nama,
      description: task.status === "dibatalkan" ? task.alasan_batal : "",
    });
  }
  evaluations.forEach((evaluation) => {
    events.push({
      id: `evaluation-${evaluation.id}`,
      time: evaluation.tgl_evaluasi,
      title: `Evaluasi pekerjaan #${evaluation.evaluasi_ke} · ${Number(evaluation.skor_akhir)}%`,
      actor: evaluation.evaluator_nama,
      description: evaluation.catatan,
    });
  });
  return events.sort((left, right) =>
    new Date(left.time || 0).getTime() - new Date(right.time || 0).getTime()
  );
}

export default function PekerjaanTimDetail({
  task,
  progressHistory,
  statusHistory,
  evaluations = [],
  archiveMode = false,
  loading,
  error,
  downloadingAttachment,
  onDownloadAttachment,
  onClose,
}) {
  const deadlineDelta = daysUntilDeadline(task.deadline);
  const isLate = deadlineDelta !== null
    && deadlineDelta < 0
    && !isCompleted(task)
    && task.status !== "dibatalkan";
  const latestProgress = progressHistory[0];
  const taskProgress = Number(task.progres_terakhir) || 0;
  const verifiedProgress = Number(task.progres_terverifikasi) || 0;
  const plannedDuration = calendarDuration(task);
  const endDate = task.status === "dibatalkan"
    ? task.tanggal_akhir || task.tgl_selesai_aktual
    : task.tgl_selesai_aktual || task.tanggal_akhir;
  const actualDuration = completedDuration(task.tgl_mulai, endDate);
  const cancellation = statusHistory.find((entry) => entry.status_baru === "dibatalkan");
  const cancellationReason = task.alasan_batal || cancellation?.alasan;
  const timeline = archiveTimeline(task, progressHistory, statusHistory, evaluations);
  const archiveInfo = [
    { label: "Kode pekerjaan", value: task.kode },
    { label: "Rencana asal", value: task.rencana_id || task.nama_rencana || task.rencana || task.judul_rencana ? displayPlanName(task) : "" },
    { label: "Jenis pekerjaan", value: task.jenis_pekerjaan },
    { label: "Fungsi", value: task.fungsi },
    { label: "Prioritas", value: task.prioritas },
    { label: "PIC Staff", value: task.staff_nama },
    { label: "Supervisor penanggung jawab", value: task.supervisor_nama },
  ].filter((item) => hasValue(item.value));
  const archiveSchedule = [
    { label: "Tanggal mulai", value: task.tgl_mulai ? formatDate(task.tgl_mulai) : "" },
    { label: "Deadline", value: task.deadline ? formatDate(task.deadline) : "" },
    { label: task.status === "dibatalkan" ? "Tanggal pembatalan" : "Tanggal selesai", value: endDate ? formatDate(endDate) : "" },
    { label: "Durasi pekerjaan", value: actualDuration ? `${actualDuration} hari kalender` : "" },
  ].filter((item) => hasValue(item.value));

  return (
    <div className="supervisor-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !downloadingAttachment) onClose();
    }}>
      <section
        className="supervisor-workflow-modal supervisor-task-detail-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="supervisor-task-detail-title"
      >
        <div className="supervisor-modal-heading">
          <div>
            <span>{task.kode || "Detail Pekerjaan"}</span>
            <h2 id="supervisor-task-detail-title">{task.nama_pekerjaan}</h2>
            <p>Rencana asal: {displayPlanName(task)}</p>
          </div>
          <span className={`supervisor-task-status status-${task.status}`}>{statusLabel(task.status)}</span>
          <button
            type="button"
            className="sd-icon-button"
            onClick={onClose}
            aria-label="Tutup detail pekerjaan"
            disabled={Boolean(downloadingAttachment)}
          >
            <X size={17} />
          </button>
        </div>

        {loading ? <div className="sd-empty">Memuat detail pekerjaan...</div>
          : error ? <div className="sd-empty" role="alert">{error}</div> : (
          <>
            {(!archiveMode || archiveInfo.length > 0) && <section className="supervisor-task-detail-section">
              <h3>Informasi Pekerjaan</h3>
              <DetailGrid items={archiveMode ? archiveInfo : [
                { label: "Kode pekerjaan", value: task.kode || "-" },
                { label: "Rencana asal", value: displayPlanName(task) },
                { label: "Prioritas", value: task.prioritas || "Belum ditentukan" },
                { label: "Jenis pekerjaan", value: task.jenis_pekerjaan || "Belum ditentukan" },
                { label: "Fungsi", value: task.fungsi || "Belum ditentukan" },
                { label: "Divisi", value: task.divisi || "Belum ditentukan" },
                { label: "Dasar permintaan", value: task.dasar_permintaan || "-" },
                { label: "Nomor dokumen", value: task.nomor_dokumen || "-" },
              ]} />
              {(!archiveMode || hasValue(task.deskripsi)) && <div className="supervisor-task-detail-section">
                <h3>Deskripsi pekerjaan</h3>
                <p className="supervisor-task-detail-description">{task.deskripsi || "Tidak ada deskripsi pekerjaan."}</p>
              </div>}
            </section>}

            {!archiveMode && <section className="supervisor-task-detail-section">
              <h3>Penanggung Jawab</h3>
              <div className="supervisor-task-detail-grid">
                <div className="supervisor-task-detail-item"><span>Staff</span><strong>{task.staff_nama || "Belum ditentukan"}</strong></div>
                <div className="supervisor-task-detail-item"><span>Username</span><strong>{task.staff_username ? `@${task.staff_username}` : "-"}</strong></div>
                <div className="supervisor-task-detail-item"><span>Supervisor</span><strong>{task.supervisor_nama || "-"}</strong></div>
                <div className="supervisor-task-detail-item"><span>Ditugaskan oleh</span><strong>{task.ditugaskan_oleh || task.supervisor_nama || "-"}</strong></div>
                <div className="supervisor-task-detail-item"><span>Tanggal penugasan</span><strong>{formatDate(task.created_at)}</strong></div>
              </div>
            </section>}

            {(!archiveMode || archiveSchedule.length > 0) && <section className="supervisor-task-detail-section">
              <h3>Jadwal Pekerjaan</h3>
              {archiveMode ? <DetailGrid items={archiveSchedule} /> : (
                <div className="supervisor-task-detail-grid">
                  <div className="supervisor-task-detail-item"><span>Tanggal rencana mulai</span><strong>{formatDate(task.tgl_rencana_mulai)}</strong></div>
                  <div className="supervisor-task-detail-item"><span>Tanggal rencana selesai</span><strong>{formatDate(task.tgl_rencana_selesai)}</strong></div>
                  <div className="supervisor-task-detail-item"><span>Durasi hari kalender</span><strong>{plannedDuration ? `${plannedDuration} hari` : "-"}</strong></div>
                  <div className="supervisor-task-detail-item"><span>Deadline</span><strong>{formatDate(task.deadline)}</strong></div>
                  <div className="supervisor-task-detail-item"><span>Tanggal penyelesaian</span><strong>{formatDate(task.tgl_selesai_aktual)}</strong></div>
                  <div className="supervisor-task-detail-item"><span>Tanggal mulai draft</span><strong>{formatDate(task.tgl_mulai_draft)}</strong></div>
                  <div className="supervisor-task-detail-item"><span>Released VP IT</span><strong>{formatDate(task.tgl_released_vp_it)}</strong></div>
                  <div className="supervisor-task-detail-item"><span>Tanggal masuk BOD</span><strong>{formatDate(task.tgl_masuk_bod)}</strong></div>
                  <div className="supervisor-task-detail-item"><span>Tanggal rilis</span><strong>{formatDate(task.tgl_rilis)}</strong></div>
                  <div className="supervisor-task-detail-item">
                    <span>Keterangan deadline</span>
                    <strong className={isLate ? "is-overdue" : ""}>
                      {isLate
                        ? `Terlambat ${Math.abs(deadlineDelta)} hari`
                        : deadlineDelta === 0 && !isCompleted(task)
                          ? "Jatuh tempo hari ini"
                          : deadlineDelta > 0 && !isCompleted(task)
                            ? `Sisa ${deadlineDelta} hari`
                            : isCompleted(task) ? "Pekerjaan selesai" : "Tidak tersedia"}
                    </strong>
                  </div>
                </div>
              )}
            </section>}

            <section className="supervisor-task-detail-section">
              <h3>Progres Pekerjaan</h3>
              <div className="supervisor-task-detail-grid">
                <div className="supervisor-task-detail-item"><span>Progres terakhir dilaporkan</span><strong>{latestProgress ? `${Number(latestProgress.nilai_progres) || 0}%` : `${taskProgress}%`}</strong></div>
                <div className="supervisor-task-detail-item"><span>Progres terverifikasi</span><strong>{verifiedProgress}%</strong></div>
                <div className="supervisor-task-detail-item"><span>Status pekerjaan</span><strong>{statusLabel(task.status)}</strong></div>
                <div className="supervisor-task-detail-item"><span>Pembaruan terakhir</span><strong>{formatDate(latestProgress?.tanggal_update || task.updated_at)}</strong></div>
              </div>
              {(!archiveMode || hasValue(latestProgress?.catatan)) && <p className="supervisor-task-detail-progress">
                {latestProgress?.catatan || "Belum ada deskripsi progres terbaru."}
              </p>}
            </section>

            {archiveMode && task.status === "dibatalkan" && hasValue(cancellationReason) && (
              <section className="supervisor-task-detail-section">
                <h3>Informasi Pembatalan</h3>
                <DetailGrid items={[{ label: "Alasan pembatalan", value: cancellationReason }].filter((item) => hasValue(item.value))} />
              </section>
            )}

            {archiveMode && evaluations.length > 0 && (
              <section className="supervisor-task-detail-section">
                <h3>Evaluasi</h3>
                <EvaluationList evaluations={evaluations} />
              </section>
            )}

            {archiveMode ? (
              <section className="supervisor-task-detail-section">
                <h3>Riwayat Aktivitas</h3>
                {timeline.length === 0 ? <p className="supervisor-task-detail-empty">Belum ada aktivitas yang tercatat.</p> : (
                  <ol className="supervisor-archive-timeline">
                    {timeline.map((event) => (
                      <li key={event.id}>
                        <span className="supervisor-archive-timeline-dot" />
                        <div>
                          <strong>{event.title}</strong>
                          <small>{event.actor || "Pengguna"} · {formatDate(event.time)}</small>
                          {event.description && <p>{event.description}</p>}
                          {event.attachments?.length > 0 && (
                            <div className="supervisor-task-detail-attachments">
                              {event.attachments.map((attachment) => (
                                <button
                                  type="button"
                                  key={attachment.id}
                                  onClick={() => onDownloadAttachment(attachment)}
                                  disabled={Boolean(downloadingAttachment)}
                                >
                                  <Paperclip size={13} />
                                  {attachment.nama_file}
                                  <Download size={13} />
                                  {downloadingAttachment === String(attachment.id) && " Mengunduh..."}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            ) : <>
            <section className="supervisor-task-detail-section">
              <h3>Riwayat Progres Staff</h3>
              {progressHistory.length === 0 ? <p className="supervisor-task-detail-empty">Belum ada laporan progres.</p> : (
                <ol className="supervisor-task-detail-history">
                  {progressHistory.map((progress) => (
                    <li key={progress.id}>
                      <strong>{Number(progress.nilai_progres) || 0}% · {formatDate(progress.tanggal_update)}</strong>
                      <small>
                        {progress.staff_nama || task.staff_nama || "Staff"} · {verificationLabel(progress.status_verifikasi)}
                        {progress.diverifikasi_oleh ? ` oleh ${progress.diverifikasi_oleh}` : ""}
                        {progress.tgl_verifikasi ? ` · ${formatDate(progress.tgl_verifikasi)}` : ""}
                      </small>
                      <p>{progress.catatan || "Tidak ada deskripsi progres."}</p>
                      {progress.catatan_verifikasi && <p>Catatan verifikasi: {progress.catatan_verifikasi}</p>}
                      {progress.attachments?.length > 0 && (
                        <div className="supervisor-task-detail-attachments">
                          {progress.attachments.map((attachment) => (
                            <button
                              type="button"
                              key={attachment.id}
                              onClick={() => onDownloadAttachment(attachment)}
                              disabled={Boolean(downloadingAttachment)}
                            >
                              <Paperclip size={13} />
                              {attachment.nama_file}
                              <Download size={13} />
                              {downloadingAttachment === String(attachment.id) && " Mengunduh..."}
                            </button>
                          ))}
                        </div>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </section>
            </>}

            {!archiveMode && <section className="supervisor-task-detail-section">
              <h3>Riwayat Status</h3>
              {statusHistory.length === 0 ? <p className="supervisor-task-detail-empty">Belum ada riwayat perubahan status.</p> : (
                <ol className="supervisor-task-detail-history">
                  {statusHistory.map((entry) => (
                    <li key={entry.id}>
                      <strong>
                        {entry.status_lama ? `${statusLabel(entry.status_lama)} → ` : ""}
                        {statusLabel(entry.status_baru)}
                      </strong>
                      <small>{entry.diubah_oleh || "Pengguna"} · {formatDate(entry.created_at)}</small>
                      {entry.alasan && <p>{entry.alasan}</p>}
                    </li>
                  ))}
                </ol>
              )}
            </section>}
          </>
        )}

        <div className="supervisor-modal-actions">
          <button type="button" onClick={onClose} disabled={Boolean(downloadingAttachment)}>Tutup</button>
        </div>
      </section>
    </div>
  );
}

function DetailGrid({ items }) {
  if (!items.length) return null;
  return (
    <div className="supervisor-task-detail-grid">
      {items.map((item) => (
        <div className="supervisor-task-detail-item" key={item.label}>
          <span>{item.label}</span>
          <strong>{item.value}</strong>
        </div>
      ))}
    </div>
  );
}

function EvaluationList({ evaluations }) {
  return (
    <div className="supervisor-archive-evaluations">
      {evaluations.map((evaluation) => (
        <article className="supervisor-archive-evaluation" key={evaluation.id}>
          <div className="supervisor-archive-evaluation-header">
            <strong>Evaluasi #{evaluation.evaluasi_ke}</strong>
            <span>{Number(evaluation.skor_akhir)}%</span>
          </div>
          <div className="supervisor-task-detail-grid">
            {hasValue(evaluation.evaluator_nama) && (
              <div className="supervisor-task-detail-item">
                <span>Evaluator</span><strong>{evaluation.evaluator_nama}</strong>
              </div>
            )}
            {hasValue(evaluation.tgl_evaluasi) && (
              <div className="supervisor-task-detail-item">
                <span>Tanggal evaluasi</span><strong>{formatDate(evaluation.tgl_evaluasi)}</strong>
              </div>
            )}
          </div>
          {hasValue(evaluation.catatan) && <p><strong>Catatan Evaluator:</strong> {evaluation.catatan}</p>}
          {hasValue(evaluation.rekomendasi) && <p><strong>Rekomendasi:</strong> {evaluation.rekomendasi}</p>}
          {evaluation.criteria?.length > 0 && (
            <ul className="supervisor-archive-evaluation-criteria">
              {evaluation.criteria.map((criterion) => (
                <li key={criterion.id}>
                  <span>{criterion.nama}{hasValue(criterion.bobot) ? ` (${Number(criterion.bobot)}%)` : ""}</span>
                  <strong>{hasValue(criterion.skor) ? `${Number(criterion.skor)}%` : "-"}</strong>
                  {hasValue(criterion.catatan) && <small>{criterion.catatan}</small>}
                </li>
              ))}
            </ul>
          )}
        </article>
      ))}
    </div>
  );
}
