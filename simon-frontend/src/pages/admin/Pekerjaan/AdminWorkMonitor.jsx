import { useEffect, useState } from "react";
import {
  AlertCircle,
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  Download,
  Eye,
  RefreshCw,
  RotateCcw,
  Search,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import {
  downloadAdminTaskAttachment,
  assignAdminTaskEvaluator,
  fetchAdminTaskDetail,
  fetchAdminTasks,
} from "../../../services/adminWorkApi";
import "./AdminWorkMonitor.css";
import useConfirm from "../../../hooks/useConfirm";

const EMPTY_RESULT = {
  stats: {
    total: 0,
    belum_dimulai: 0,
    sedang_berjalan: 0,
    menunggu_evaluasi: 0,
  },
  rows: [],
  total: 0,
  pagination: { page: 1, pageSize: 10, totalPages: 1 },
  filters: { divisions: [], staff: [], supervisors: [] },
};

const STATUS_LABELS = {
  belum_dimulai: "Belum Dimulai",
  berjalan: "Sedang Berjalan",
  tertunda: "Tertunda",
  menunggu_evaluasi: "Menunggu Evaluasi",
  selesai: "Selesai",
  dibatalkan: "Dibatalkan",
};

const VERIFICATION_LABELS = {
  menunggu: "Menunggu verifikasi",
  disetujui: "Disetujui Supervisor",
  dikembalikan: "Perlu perbaikan",
};

function verificationLabel(status) {
  return VERIFICATION_LABELS[status] || status || "Belum diverifikasi";
}

function formatDate(value) {
  const dateText = String(value || "").slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateText);
  if (!match) return "-";
  const [, year, month, day] = match;
  return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
    .toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
}

function formatDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return formatDate(value);
  return date.toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function statusClass(status) {
  return {
    belum_dimulai: "is-not-started",
    berjalan: "is-active",
    tertunda: "is-paused",
    menunggu_evaluasi: "is-review",
    selesai: "is-complete",
    dibatalkan: "is-cancelled",
  }[status] || "is-unknown";
}

function progressValue(value) {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return 0;
  return Math.min(100, Math.max(0, numericValue));
}

function isLate(task) {
  if (["selesai", "dibatalkan"].includes(task.status)) return false;
  const deadline = String(task.deadline || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline)) return false;
  const [year, month, day] = deadline.split("-").map(Number);
  const deadlineTime = Date.UTC(year, month - 1, day);
  const today = new Date();
  const todayTime = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return deadlineTime < todayTime;
}

function InfoGrid({ items }) {
  const visibleItems = items.filter((item) =>
    item.value !== null &&
    item.value !== undefined &&
    String(item.value).trim() !== ""
  );
  if (!visibleItems.length) return null;
  return (
    <dl className="admin-work-detail-grid">
      {visibleItems.map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function ProgressBar({ value }) {
  const percentage = progressValue(value);
  return (
    <div className="admin-work-progress">
      <div className="admin-work-progress-track" aria-hidden="true">
        <span style={{ width: `${percentage}%` }} />
      </div>
      <strong>{percentage}%</strong>
    </div>
  );
}

function AttachmentList({ attachments, onDownload, downloading }) {
  if (!attachments?.length) return null;
  return (
    <ul className="admin-work-attachments">
      {attachments.map((attachment) => (
        <li key={attachment.id}>
          <span>
            <strong>{attachment.nama_file}</strong>
            {attachment.keterangan && <small>{attachment.keterangan}</small>}
          </span>
          <button
            type="button"
            className="admin-work-download"
            onClick={() => onDownload(attachment)}
            disabled={downloading === attachment.id}
          >
            <Download size={15} />
            {downloading === attachment.id ? "Mengunduh..." : "Unduh"}
          </button>
        </li>
      ))}
    </ul>
  );
}

function TaskDetailModal({
  token,
  task,
  detail,
  evaluators,
  loading,
  error,
  onClose,
  onAssigned,
}) {
  const confirm = useConfirm();
  const [downloading, setDownloading] = useState(null);
  const [attachmentError, setAttachmentError] = useState("");
  const [savingEvaluator, setSavingEvaluator] = useState(false);
  const [selectedEvaluatorId, setSelectedEvaluatorId] = useState(
    task?.evaluator_id ? String(task.evaluator_id) : ""
  );

  useEffect(() => {
    function handleEscape(event) {
      if (event.key === "Escape" && !downloading) onClose();
    }
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [downloading, onClose]);

  async function handleDownload(attachment) {
    setDownloading(attachment.id);
    setAttachmentError("");
    try {
      const file = await downloadAdminTaskAttachment(token, attachment.id);
      const url = window.URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = attachment.nama_file || "lampiran";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } catch (downloadError) {
      setAttachmentError(downloadError.message || "Gagal mengunduh lampiran.");
    } finally {
      setDownloading(null);
    }
  }

  async function handleAssignEvaluator() {
    const accepted = await confirm({
      variant: "approve",
      title: selectedEvaluatorId ? "Tugaskan Evaluator" : "Kosongkan Penugasan",
      description: selectedEvaluatorId
        ? "Simpan penugasan Evaluator untuk pekerjaan ini?"
        : "Kosongkan Evaluator yang ditugaskan pada pekerjaan ini?",
      confirmText: selectedEvaluatorId ? "Ya, Tugaskan" : "Kosongkan Penugasan",
      cancelText: "Batal",
    });
    if (!accepted) return;
    setSavingEvaluator(true);
    setAttachmentError("");
    try {
      const result = await assignAdminTaskEvaluator(
        token,
        taskData.id,
        selectedEvaluatorId ? Number(selectedEvaluatorId) : null
      );
      if (onAssigned) onAssigned(taskData.id, result.evaluator);
    } catch (assignmentError) {
      setAttachmentError(assignmentError.message || "Gagal menyimpan penugasan Evaluator.");
    } finally {
      setSavingEvaluator(false);
    }
  }

  const taskData = detail?.task || task;
  const evaluations = detail?.evaluations || [];
  const evaluationStatus = evaluations.length
    ? "Hasil evaluasi tersedia"
    : Number(taskData.evaluasi_menunggu) === 1
      ? "Menunggu penugasan Evaluator"
      : "Belum masuk antrean evaluasi";
  const latestProgress = detail?.progressHistory?.[0];

  return (
    <div
      className="admin-work-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !downloading) onClose();
      }}
    >
      <section
        className="admin-work-detail-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-work-detail-title"
      >
        <header className="admin-work-detail-header">
          <div>
            <span className="admin-work-detail-kicker">
              Detail Pekerjaan · {taskData.kode}
            </span>
            <h2 id="admin-work-detail-title">{taskData.nama_pekerjaan}</h2>
            <p>
              {taskData.nama_rencana
                ? `Rencana asal: ${taskData.nama_rencana}`
                : "Pekerjaan tanpa relasi rencana yang tercatat"}
            </p>
          </div>
          <span className={`admin-work-status ${statusClass(taskData.status)}`}>
            {STATUS_LABELS[taskData.status] || taskData.status || "Status tidak tersedia"}
          </span>
          <button
            type="button"
            className="admin-work-icon-button"
            onClick={onClose}
            aria-label="Tutup detail"
            disabled={Boolean(downloading)}
          >
            <X size={19} />
          </button>
        </header>

        <div className="admin-work-detail-body">
          {loading ? (
            <div className="admin-work-detail-state">
              <span className="admin-work-spinner" />
              Memuat detail pekerjaan...
            </div>
          ) : error ? (
            <div className="admin-work-inline-error" role="alert">
              <AlertCircle size={18} />
              {error}
            </div>
          ) : detail ? (
            <>
              {attachmentError && (
                <div className="admin-work-inline-error" role="alert">
                  <AlertCircle size={17} />
                  {attachmentError}
                </div>
              )}

              <section className="admin-work-detail-section">
                <h3>Informasi Pekerjaan</h3>
                <InfoGrid items={[
                  { label: "Kode pekerjaan", value: taskData.kode },
                  { label: "Rencana asal", value: taskData.nama_rencana },
                  { label: "Divisi", value: taskData.divisi },
                  { label: "Jenis pekerjaan", value: taskData.jenis_pekerjaan },
                  { label: "Fungsi", value: taskData.fungsi },
                  { label: "Prioritas", value: taskData.prioritas },
                  { label: "Dasar permintaan", value: taskData.dasar_permintaan },
                  { label: "Nomor dokumen", value: taskData.nomor_dokumen },
                ]} />
                {taskData.deskripsi && (
                  <div className="admin-work-description">
                    <span>Deskripsi pekerjaan</span>
                    <p>{taskData.deskripsi}</p>
                  </div>
                )}
              </section>

              <section className="admin-work-detail-section">
                <h3>Penugasan</h3>
                <InfoGrid items={[
                  { label: "Penanggung jawab (Staff)", value: taskData.staff_nama },
                  { label: "Supervisor", value: taskData.supervisor_nama },
                  { label: "Evaluator", value: taskData.evaluator_nama || "Belum ditugaskan" },
                ]} />
                <div className="admin-work-evaluator-assignment">
                  <label>
                    <span>Pilih Evaluator</span>
                    <select
                      value={selectedEvaluatorId}
                      onChange={(event) => setSelectedEvaluatorId(event.target.value)}
                      disabled={savingEvaluator}
                    >
                      <option value="">Belum ditugaskan</option>
                      {(evaluators || []).map((evaluator) => (
                        <option key={evaluator.id} value={evaluator.id}>
                          {evaluator.nama}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={handleAssignEvaluator}
                    disabled={
                      savingEvaluator ||
                      Number(taskData.status !== "menunggu_evaluasi" ? 1 : 0) === 1
                    }
                  >
                    {savingEvaluator ? "Menyimpan..." : "Simpan Penugasan"}
                  </button>
                </div>
              </section>

              <section className="admin-work-detail-section">
                <h3>Jadwal</h3>
                <InfoGrid items={[
                  { label: "Tanggal mulai", value: formatDate(taskData.tgl_mulai) },
                  { label: "Tenggat penyelesaian", value: formatDate(taskData.deadline) },
                  { label: "Tanggal selesai aktual", value: taskData.tgl_selesai_aktual ? formatDate(taskData.tgl_selesai_aktual) : null },
                  { label: "Kondisi tenggat", value: isLate(taskData) ? "Terlambat" : null },
                  { label: "Tanggal pekerjaan dibuat", value: formatDateTime(taskData.created_at) },
                ]} />
              </section>

              <section className="admin-work-detail-section">
                <div className="admin-work-section-heading">
                  <h3>Monitoring Progres</h3>
                  <span className="admin-work-verification-note">
                    Progres staf dan verifikasi supervisor ditampilkan terpisah.
                  </span>
                </div>
                <div className="admin-work-detail-progress">
                  <div>
                    <span>Progres tercatat</span>
                    <ProgressBar value={taskData.progres_terakhir} />
                  </div>
                  <div>
                    <span>Progres terverifikasi Supervisor</span>
                    <ProgressBar value={taskData.progres_terverifikasi} />
                  </div>
                </div>
                <InfoGrid items={[
                  { label: "Status verifikasi laporan terakhir", value: latestProgress ? verificationLabel(latestProgress.status_verifikasi) : null },
                  { label: "Diverifikasi oleh", value: latestProgress?.diverifikasi_oleh },
                  { label: "Waktu verifikasi", value: latestProgress?.tgl_verifikasi ? formatDateTime(latestProgress.tgl_verifikasi) : null },
                  { label: "Catatan Supervisor", value: latestProgress?.catatan_verifikasi },
                ]} />

                <h4>Riwayat Laporan Progres</h4>
                {detail.progressHistory.length ? (
                  <ol className="admin-work-timeline">
                    {detail.progressHistory.map((progress) => (
                      <li key={progress.id}>
                        <span className="admin-work-timeline-dot" />
                        <article>
                          <div className="admin-work-timeline-heading">
                            <strong>{Number(progress.nilai_progres) || 0}% dilaporkan</strong>
                            <span className={`admin-work-verification is-${progress.status_verifikasi}`}>
                              {verificationLabel(progress.status_verifikasi)}
                            </span>
                          </div>
                          <small>
                            {formatDate(progress.tanggal_update)} · {progress.staff_nama || "Staff"}
                          </small>
                          {progress.catatan && <p>{progress.catatan}</p>}
                          {progress.catatan_verifikasi && (
                            <p className="admin-work-review-note">
                              Catatan Supervisor: {progress.catatan_verifikasi}
                            </p>
                          )}
                          <AttachmentList
                            attachments={progress.attachments}
                            onDownload={handleDownload}
                            downloading={downloading}
                          />
                        </article>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="admin-work-empty-note">Belum ada laporan progres dari Staff.</p>
                )}
                {detail.generalAttachments.length > 0 && (
                  <>
                    <h4>Lampiran Pekerjaan</h4>
                    <AttachmentList
                      attachments={detail.generalAttachments}
                      onDownload={handleDownload}
                      downloading={downloading}
                    />
                  </>
                )}
              </section>

              <section className="admin-work-detail-section">
                <h3>Riwayat Status Pekerjaan</h3>
                {detail.statusHistory.length ? (
                  <ol className="admin-work-timeline">
                    {detail.statusHistory.map((entry) => (
                      <li key={entry.id}>
                        <span className="admin-work-timeline-dot" />
                        <article>
                          <strong>
                            {entry.status_lama
                              ? `${STATUS_LABELS[entry.status_lama] || entry.status_lama} → `
                              : ""}
                            {STATUS_LABELS[entry.status_baru] || entry.status_baru}
                          </strong>
                          <small>
                            {formatDateTime(entry.created_at)} · {entry.diubah_oleh || "Pengguna"}
                          </small>
                          {entry.alasan && <p>{entry.alasan}</p>}
                        </article>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="admin-work-empty-note">Belum ada riwayat perubahan status.</p>
                )}
              </section>

              <section className="admin-work-detail-section">
                <h3>Evaluasi</h3>
                <p className="admin-work-evaluation-status">
                  <CircleHelp size={17} />
                  Status: <strong>{evaluationStatus}</strong>
                </p>
                {evaluations.map((evaluation) => (
                  <article className="admin-work-evaluation" key={evaluation.id}>
                    <InfoGrid items={[
                      { label: "Evaluator", value: evaluation.evaluator_nama },
                      { label: "Tanggal evaluasi", value: formatDate(evaluation.tgl_evaluasi) },
                      { label: "Nilai akhir", value: evaluation.skor_akhir === null ? null : `${Number(evaluation.skor_akhir)}%` },
                      { label: "Evaluasi ke", value: evaluation.evaluasi_ke },
                    ]} />
                    {evaluation.catatan && (
                      <div className="admin-work-description">
                        <span>Catatan Evaluator</span>
                        <p>{evaluation.catatan}</p>
                      </div>
                    )}
                    {evaluation.rekomendasi && (
                      <div className="admin-work-description">
                        <span>Rekomendasi</span>
                        <p>{evaluation.rekomendasi}</p>
                      </div>
                    )}
                    {evaluation.criteria?.length > 0 && (
                      <ul className="admin-work-evaluation-criteria">
                        {evaluation.criteria.map((criterion) => (
                          <li key={criterion.id}>
                            <span>{criterion.nama}{criterion.bobot ? ` · Bobot ${criterion.bobot}%` : ""}</span>
                            <strong>{criterion.skor}%</strong>
                            {criterion.catatan && <small>{criterion.catatan}</small>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </article>
                ))}
              </section>
            </>
          ) : null}
        </div>
      </section>
    </div>
  );
}

export default function AdminWorkMonitor({ token }) {
  const [filters, setFilters] = useState({
    search: "",
    divisiId: "",
    staffId: "",
    supervisorId: "",
    status: "",
    deadlineFrom: "",
    deadlineTo: "",
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedTask, setSelectedTask] = useState(null);
  const [taskDetail, setTaskDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const data = await fetchAdminTasks(token, {
          ...filters,
          page,
          pageSize,
        }, controller.signal);
        setResult(data);
        if (data.pagination?.page && data.pagination.page !== page) {
          setPage(data.pagination.page);
        }
      } catch (requestError) {
        if (requestError.name !== "AbortError") {
          setResult(null);
          setError(requestError instanceof TypeError
            ? "Backend tidak dapat dihubungi. Pastikan server berjalan."
            : requestError.message || "Gagal memuat daftar pekerjaan.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 200);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [filters, page, pageSize, refreshKey, token]);

  useEffect(() => {
    if (!selectedTask) return undefined;
    let active = true;
    fetchAdminTaskDetail(token, selectedTask.id)
      .then((data) => {
        if (active) setTaskDetail(data);
      })
      .catch((requestError) => {
        if (active) {
          setDetailError(requestError instanceof TypeError
            ? "Backend tidak dapat dihubungi. Pastikan server berjalan."
            : requestError.message || "Gagal memuat detail pekerjaan.");
        }
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedTask, token]);

  function updateFilter(name, value) {
    setFilters((current) => ({ ...current, [name]: value }));
    setPage(1);
  }

  function resetFilters() {
    setFilters({
      search: "",
      divisiId: "",
      staffId: "",
      supervisorId: "",
      status: "",
      deadlineFrom: "",
      deadlineTo: "",
    });
    setPage(1);
  }

  const data = result || EMPTY_RESULT;
  const stats = data.stats || EMPTY_RESULT.stats;
  const pagination = data.pagination || EMPTY_RESULT.pagination;
  const totalPages = Math.max(1, Number(pagination.totalPages) || 1);
  const hasFilters = Object.values(filters).some(Boolean);
  const cards = [
    { key: "total", label: "Total Pekerjaan", Icon: BriefcaseBusiness, tone: "blue" },
    { key: "belum_dimulai", label: "Belum Dimulai", Icon: Clock3, tone: "slate" },
    { key: "sedang_berjalan", label: "Sedang Berjalan", Icon: RefreshCw, tone: "indigo" },
    { key: "menunggu_evaluasi", label: "Menunggu Evaluasi", Icon: CheckCircle2, tone: "amber" },
  ];

  function openDetail(task) {
    setTaskDetail(null);
    setDetailError("");
    setDetailLoading(true);
    setSelectedTask(task);
  }

  function handleEvaluatorAssigned(taskId, evaluator) {
    setSelectedTask((current) => current && Number(current.id) === Number(taskId)
      ? {
          ...current,
          evaluator_id: evaluator?.id || null,
          evaluator_nama: evaluator?.nama || null,
        }
      : current);
    setTaskDetail((current) => current
      ? {
          ...current,
          task: {
            ...current.task,
            evaluator_id: evaluator?.id || null,
            evaluator_nama: evaluator?.nama || null,
          },
        }
      : current);
    setResult((current) => current
      ? {
          ...current,
          rows: current.rows.map((row) =>
            Number(row.id) === Number(taskId)
              ? {
                  ...row,
                  evaluator_id: evaluator?.id || null,
                  evaluator_nama: evaluator?.nama || null,
                }
              : row
          ),
        }
      : current);
  }

  return (
    <div className="admin-module-page admin-work-page">
      <div className="admin-work-heading">
        <div>
          <span className="admin-work-eyebrow">Monitoring</span>
          <h2>Pekerjaan</h2>
          <p>Pantau seluruh pekerjaan SIMON tanpa mengubah proses verifikasi dan evaluasi.</p>
        </div>
        <button
          type="button"
          className="admin-work-refresh"
          onClick={() => setRefreshKey((current) => current + 1)}
          disabled={loading}
        >
          <RefreshCw size={16} className={loading ? "is-spinning" : ""} />
          Muat Ulang
        </button>
      </div>

      <div className="admin-work-stats">
        {cards.map(({ key, label, Icon, tone }) => (
          <article className="admin-work-stat-card" key={key}>
            <span className={`admin-work-stat-icon is-${tone}`}><Icon size={20} /></span>
            <div>
              <span>{label}</span>
              <strong>{loading && !result || error ? "—" : Number(stats[key] || 0).toLocaleString("id-ID")}</strong>
            </div>
          </article>
        ))}
      </div>

      <section className="admin-work-panel">
        <div className="admin-work-panel-heading">
          <div>
            <h3>Daftar Pekerjaan</h3>
            <p>Gunakan pencarian dan filter secara bersamaan untuk menemukan pekerjaan.</p>
          </div>
          {result && <span className="admin-work-result-count">{Number(result.total || 0).toLocaleString("id-ID")} pekerjaan</span>}
        </div>

        <div className="admin-work-filters">
          <label className="admin-work-search">
            <Search size={17} />
            <input
              type="search"
              value={filters.search}
              onChange={(event) => updateFilter("search", event.target.value)}
              placeholder="Cari kode, nama pekerjaan, atau Staff..."
              aria-label="Cari kode, nama pekerjaan, atau Staff"
            />
          </label>
          <label>
            <span>Divisi</span>
            <select value={filters.divisiId} onChange={(event) => updateFilter("divisiId", event.target.value)}>
              <option value="">Semua Divisi</option>
              {(data.filters?.divisions || []).map((division) => (
                <option key={division.id} value={division.id}>{division.nama}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Penanggung Jawab</span>
            <select value={filters.staffId} onChange={(event) => updateFilter("staffId", event.target.value)}>
              <option value="">Semua Staff</option>
              {(data.filters?.staff || []).map((staff) => (
                <option key={staff.id} value={staff.id}>{staff.nama}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Supervisor</span>
            <select value={filters.supervisorId} onChange={(event) => updateFilter("supervisorId", event.target.value)}>
              <option value="">Semua Supervisor</option>
              {(data.filters?.supervisors || []).map((supervisor) => (
                <option key={supervisor.id} value={supervisor.id}>{supervisor.nama}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Status Pekerjaan</span>
            <select value={filters.status} onChange={(event) => updateFilter("status", event.target.value)}>
              <option value="">Semua Status</option>
              {Object.entries(STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Tenggat Mulai</span>
            <input
              type="date"
              value={filters.deadlineFrom}
              max={filters.deadlineTo || undefined}
              onChange={(event) => updateFilter("deadlineFrom", event.target.value)}
            />
          </label>
          <label>
            <span>Tenggat Selesai</span>
            <input
              type="date"
              value={filters.deadlineTo}
              min={filters.deadlineFrom || undefined}
              onChange={(event) => updateFilter("deadlineTo", event.target.value)}
            />
          </label>
          <button
            type="button"
            className="admin-work-reset"
            onClick={resetFilters}
            disabled={!hasFilters}
          >
            <RotateCcw size={15} />
            Reset Filter
          </button>
        </div>

        {error && (
          <div className="admin-work-error" role="alert">
            <AlertCircle size={18} />
            <span>{error}</span>
            <button type="button" onClick={() => setRefreshKey((current) => current + 1)}>Coba lagi</button>
          </div>
        )}

        <div className="admin-work-table-wrap">
          <table className="admin-work-table">
            <thead>
              <tr>
                <th>No.</th>
                <th>Kode Pekerjaan</th>
                <th>Nama Pekerjaan</th>
                <th>Divisi</th>
                <th>Penanggung Jawab</th>
                <th>Supervisor</th>
                <th>Evaluator</th>
                <th>Tenggat</th>
                <th>Progres</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="11" className="admin-work-table-state">
                    <span className="admin-work-spinner" />
                    Memuat pekerjaan...
                  </td>
                </tr>
              ) : error ? (
                <tr><td colSpan="11" className="admin-work-table-state">Daftar pekerjaan belum dapat dimuat.</td></tr>
              ) : !data.rows.length ? (
                <tr>
                  <td colSpan="11" className="admin-work-table-state">
                    <span className="admin-work-empty-icon"><BriefcaseBusiness size={19} /></span>
                    <strong>{hasFilters ? "Pekerjaan tidak ditemukan" : "Belum ada pekerjaan"}</strong>
                    <span>{hasFilters ? "Coba ubah kata kunci atau reset filter." : "Pekerjaan yang ditugaskan akan muncul di sini."}</span>
                  </td>
                </tr>
              ) : data.rows.map((task, index) => (
                <tr key={task.id}>
                  <td>{(pagination.page - 1) * pagination.pageSize + index + 1}</td>
                  <td className="admin-work-code">{task.kode || "-"}</td>
                  <td className="admin-work-name">
                    <strong>{task.nama_pekerjaan}</strong>
                    {task.nama_rencana && <small>Rencana: {task.nama_rencana}</small>}
                  </td>
                  <td>{task.divisi || "-"}</td>
                  <td>
                    <span className="admin-work-person"><UserRound size={15} />{task.staff_nama || "Belum ditentukan"}</span>
                  </td>
                  <td>
                    <span className="admin-work-person"><UsersRound size={15} />{task.supervisor_nama || "-"}</span>
                  </td>
                  <td>
                    <span className="admin-work-person"><UsersRound size={15} />{task.evaluator_nama || "Belum ditugaskan"}</span>
                  </td>
                  <td>
                    <span className={`admin-work-deadline${isLate(task) ? " is-late" : ""}`}>
                      <CalendarDays size={14} />
                      {formatDate(task.deadline)}
                    </span>
                    {isLate(task) && <small className="admin-work-late-label">Terlambat</small>}
                  </td>
                  <td>
                    <ProgressBar value={task.progres_terakhir} />
                    <small className="admin-work-progress-caption">Tercatat</small>
                  </td>
                  <td>
                    <span className={`admin-work-status ${statusClass(task.status)}`}>
                      {STATUS_LABELS[task.status] || task.status || "Tidak diketahui"}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="admin-work-detail-button"
                      onClick={() => openDetail(task)}
                    >
                      <Eye size={15} />
                      Detail
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <footer className="admin-work-pagination">
          <label>
            <span>Baris per halaman</span>
            <select
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value));
                setPage(1);
              }}
            >
              {[10, 25, 50].map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
          <span>
            Halaman {pagination.page || page} dari {totalPages}
            {result ? ` · ${Number(result.total || 0).toLocaleString("id-ID")} data` : ""}
          </span>
          <div>
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={loading || page <= 1}
              aria-label="Halaman sebelumnya"
            >
              <ChevronLeft size={17} />
              Sebelumnya
            </button>
            <button
              type="button"
              onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              disabled={loading || page >= totalPages}
              aria-label="Halaman berikutnya"
            >
              Berikutnya
              <ChevronRight size={17} />
            </button>
          </div>
        </footer>
      </section>

      {selectedTask && (
        <TaskDetailModal
          token={token}
          task={selectedTask}
          detail={taskDetail}
          evaluators={data.filters?.evaluators || []}
          loading={detailLoading}
          error={detailError}
          onAssigned={handleEvaluatorAssigned}
          onClose={() => {
            setSelectedTask(null);
            setTaskDetail(null);
            setDetailError("");
          }}
        />
      )}
    </div>
  );
}
