import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileText,
  Paperclip,
  RefreshCw,
  Send,
  Trash2,
  Upload,
} from "lucide-react";
import { fetchStaffTaskHistory, submitStaffProgress } from "../../../services/staff/staffApi";
import {
  formatStaffDate,
  staffCanSubmit,
  staffStatusLabel,
  staffVerificationLabel,
} from "../../../utils/staff/staffFormatters";
import "./UpdateProgres.css";
import useConfirm from "../../../hooks/useConfirm";

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ACCEPTED_FILE_EXTENSIONS = [".pdf", ".docx", ".xlsx", ".jpg", ".jpeg", ".png"];

function todayValue() {
  const today = new Date();
  return [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");
}

function getDraftKey(userId, taskId) {
  return `simon:staff-progress-draft:${userId || "unknown-user"}:${taskId}`;
}

function readDraft(key) {
  try {
    const raw = window.localStorage.getItem(key);
    return { value: raw ? JSON.parse(raw) : null, error: "" };
  } catch {
    return { value: null, error: "Draft tersimpan tidak dapat dibaca dari browser." };
  }
}

function extractProgressNote(note = "") {
  const sections = String(note).split(/\n\n(?=(?:Detail|Kendala|Rencana tindak lanjut):)/);
  const values = { detail: "", obstacle: "", nextStep: "" };
  sections.forEach((section) => {
    if (section.startsWith("Detail: ")) values.detail = section.slice(8);
    if (section.startsWith("Kendala: ")) values.obstacle = section.slice(9);
    if (section.startsWith("Rencana tindak lanjut: ")) values.nextStep = section.slice(21);
  });
  return values;
}

function formatFileSize(size) {
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function noteLength(detail, obstacle, nextStep) {
  return [
    `Detail: ${detail.trim()}`,
    obstacle.trim() ? `Kendala: ${obstacle.trim()}` : "",
    nextStep.trim() ? `Rencana tindak lanjut: ${nextStep.trim()}` : "",
  ].filter(Boolean).join("\n\n").length;
}

export default function UpdateProgres({
  token,
  dashboard,
  taskId,
  error,
  loading,
  userId,
  userName,
  onReload,
  onBack,
  onHistory,
  onSubmitted,
}) {
  const confirm = useConfirm();
  const task = (dashboard.tasks || []).find((item) => String(item.id) === String(taskId));
  const selectedTaskId = task?.id;
  const verified = Math.min(100, Math.max(0, Number(task?.progres_terverifikasi) || 0));
  const latestReported = Math.max(verified, Number(task?.progres_terbaru ?? task?.progres_terakhir) || verified);
  const draftKey = task ? getDraftKey(userId, task.id) : "";
  const [loadedDraft] = useState(() => (draftKey ? readDraft(draftKey) : { value: null, error: "" }));
  const initialDraft = loadedDraft.value;
  const [progress, setProgress] = useState(String(initialDraft?.progress ?? latestReported));
  const [date, setDate] = useState(initialDraft?.date || todayValue());
  const [stageId, setStageId] = useState(String(initialDraft?.stageId ?? task?.tahapan_saat_ini ?? dashboard.stages?.[0]?.id ?? ""));
  const [detail, setDetail] = useState(initialDraft?.detail || "");
  const [obstacle, setObstacle] = useState(initialDraft?.obstacle || "");
  const [nextStep, setNextStep] = useState(initialDraft?.nextStep || "");
  const [attachment, setAttachment] = useState(null);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(Boolean(task));
  const [historyError, setHistoryError] = useState("");
  const [message, setMessage] = useState(loadedDraft.error);
  const [saving, setSaving] = useState(false);
  const [draftSaved, setDraftSaved] = useState(Boolean(initialDraft));
  const prefilledReturnedReport = useRef(false);
  const fileInputRef = useRef(null);
  const noteCharacters = noteLength(detail, obstacle, nextStep);
  const numericProgress = Number(progress);
  const canSubmit = task && staffCanSubmit(task) && !saving;
  const recentHistory = history.slice(-4).reverse();

  useEffect(() => {
    if (!selectedTaskId) return undefined;

    let active = true;
    fetchStaffTaskHistory(token, selectedTaskId)
      .then((data) => {
        if (!active) return;
        const reports = data.history || [];
        setHistory(reports);
        const latestReport = reports[reports.length - 1];
        if (!initialDraft && !prefilledReturnedReport.current && latestReport?.status_verifikasi === "dikembalikan") {
          const parsed = extractProgressNote(latestReport.catatan);
          setProgress(String(Math.max(verified, Number(latestReport.nilai_progres) || verified)));
          setDate(String(latestReport.tanggal_update).slice(0, 10) || todayValue());
          setDetail(parsed.detail);
          setObstacle(parsed.obstacle);
          setNextStep(parsed.nextStep);
          prefilledReturnedReport.current = true;
        }
      })
      .catch((requestError) => {
        if (active) setHistoryError(requestError.message || "Gagal memuat riwayat progres.");
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });

    return () => { active = false; };
  }, [token, selectedTaskId, initialDraft, verified]);

  function saveDraft() {
    if (!task) return;
    const savedAt = new Date().toISOString();
    try {
      window.localStorage.setItem(draftKey, JSON.stringify({
        progress,
        date,
        stageId,
        detail,
        obstacle,
        nextStep,
        savedAt,
      }));
      setDraftSaved(true);
      setMessage(`Draft disimpan di browser ini pada ${new Date(savedAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}. Lampiran perlu dipilih kembali sebelum dikirim.`);
    } catch {
      setDraftSaved(false);
      setMessage("Draft tidak dapat disimpan di browser. Periksa ruang penyimpanan yang tersedia.");
    }
  }

  function chooseAttachment(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const extension = `.${file.name.split(".").pop()}`.toLowerCase();
    if (!ACCEPTED_FILE_EXTENSIONS.includes(extension)) {
      setMessage("Format lampiran harus PDF, DOCX, XLSX, JPG, atau PNG.");
      event.target.value = "";
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setMessage("Ukuran lampiran maksimal 10 MB.");
      event.target.value = "";
      return;
    }
    setMessage("");
    setAttachment(file);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage("");
    if (!task || !staffCanSubmit(task)) return;
    if (!Number.isInteger(numericProgress) || numericProgress < verified || numericProgress > 100) {
      setMessage(`Progres harus berupa bilangan bulat ${verified}–100%.`);
      return;
    }
    if (!detail.trim()) {
      setMessage("Deskripsi pekerjaan wajib diisi.");
      return;
    }
    if (noteCharacters > 5000) {
      setMessage("Gabungan deskripsi, kendala, dan rencana tindak lanjut maksimal 5.000 karakter.");
      return;
    }
    if (!stageId) {
      setMessage("Tahapan pekerjaan wajib dipilih.");
      return;
    }

    const isComplete = numericProgress === 100;
    const accepted = await confirm({
      variant: isComplete ? "approve" : "send",
      title: isComplete ? "Ajukan Penyelesaian" : "Kirim Laporan Progres",
      description: isComplete
        ? "Ajukan progres 100% untuk diperiksa dan diverifikasi oleh Supervisor."
        : `Kirim laporan progres ${numericProgress}% untuk diperiksa oleh Supervisor? Progres resmi hanya berubah setelah disetujui.`,
      confirmText: isComplete ? "Ajukan Penyelesaian" : "Kirim Laporan",
      cancelText: "Batal",
      loadingText: "Mengirim laporan...",
      onConfirm: async () => {
        setSaving(true);
        const formData = new FormData();
        formData.set("nilai_progres", String(numericProgress));
        formData.set("tanggal_update", date);
        formData.set("tahapan_id", stageId);
        formData.set("catatan", detail.trim());
        formData.set("kendala", obstacle.trim());
        formData.set("rencana_tindak_lanjut", nextStep.trim());
        if (attachment) formData.set("lampiran", attachment);
        try {
          await submitStaffProgress(token, task.id, formData);
          try {
            window.localStorage.removeItem(draftKey);
          } catch {
            setMessage("Laporan terkirim, tetapi draft lokal tidak dapat dihapus.");
          }
          onReload();
          onSubmitted();
        } finally {
          setSaving(false);
        }
      },
    });
    if (!accepted) return;
  }

  return (
    <section className="staff-module-page staff-update-page">
      <div className="staff-module-heading">
        <div>
          <span className="staff-module-eyebrow">Update Progres</span>
          <h1>Update Progres</h1>
          <p>Isi laporan perkembangan pekerjaan untuk diperiksa oleh Supervisor.</p>
        </div>
        <button type="button" className="staff-module-button" onClick={onBack}>
          <ArrowLeft size={15} /> Kembali
        </button>
      </div>

      {(error || message) && <div className="staff-module-error staff-update-feedback" role="alert">{message || error}</div>}

      {loading && !task ? (
        <div className="staff-module-loading staff-update-loading"><RefreshCw size={17} /> Memuat informasi pekerjaan...</div>
      ) : !task ? (
        <section className="staff-update-empty">
          <span className="staff-update-empty-icon"><BriefcaseBusiness size={21} /></span>
          <h2>Pilih pekerjaan terlebih dahulu</h2>
          <p>Buka Pekerjaan Saya, lalu pilih pekerjaan yang dapat diperbarui.</p>
          <button type="button" className="staff-module-button primary" onClick={onBack}>Buka Pekerjaan Saya</button>
        </section>
      ) : (
        <form className="staff-update-layout" onSubmit={handleSubmit}>
          <div className="staff-update-main">
            <section className="staff-module-panel staff-update-form">
              <header className="staff-update-section-heading">
                <span className="staff-update-section-icon"><FileText size={17} /></span>
                <div><h2>Laporan Progres Pekerjaan</h2><p>Perbarui pekerjaan dan kirim laporan untuk diverifikasi.</p></div>
              </header>

              <div className="staff-update-job-intro">
                <div>
                  <span className="staff-update-eyebrow">Informasi Pekerjaan</span>
                  <h3>{task.nama_pekerjaan}</h3>
                  <p>{task.kode}</p>
                </div>
                <span className={`staff-update-status status-${task.status_verifikasi_terbaru || task.status}`}>
                  {task.status_verifikasi_terbaru
                    ? staffVerificationLabel(task.status_verifikasi_terbaru)
                    : staffStatusLabel(task.status)}
                </span>
              </div>

              <div className="staff-update-reference-grid">
                <div><span><BriefcaseBusiness size={14} /> Kode Pekerjaan</span><strong>{task.kode || "-"}</strong></div>
                <div><span><CalendarDays size={14} /> Deadline</span><strong>{formatStaffDate(task.deadline)}</strong></div>
                <div className="staff-update-reference-progress">
                  <span><CheckCircle2 size={14} /> Progres terakhir diverifikasi Supervisor</span>
                  <strong>{verified}%</strong>
                  <div className="staff-update-progress-track"><span style={{ width: `${verified}%` }} /></div>
                  <small>Laporan terbaru Staff: {latestReported}%</small>
                </div>
              </div>

              <div className="staff-update-fields">
                <section className="staff-update-field-group">
                  <header><span>01</span><div><h3>Persentase Progres</h3><p>Masukkan progres bulat dari progres terverifikasi hingga 100%.</p></div></header>
                  <div className="staff-update-progress-entry">
                    <label htmlFor="reported-progress">Progres yang dilaporkan</label>
                    <div className="staff-update-number-wrap">
                      <input
                        id="reported-progress"
                        type="number"
                        min={verified}
                        max="100"
                        step="1"
                        value={progress}
                        onChange={(event) => { setProgress(event.target.value); setDraftSaved(false); }}
                        required
                      />
                      <strong>%</strong>
                    </div>
                    <div className="staff-update-progress-compare">
                      <span>Supervisor <strong>{verified}%</strong></span>
                      <span>Laporan Anda <strong>{Number.isFinite(numericProgress) ? numericProgress : 0}%</strong></span>
                    </div>
                    <div className="staff-update-progress-track reported">
                      <span className="verified-bar" style={{ width: `${verified}%` }} />
                      <span className="reported-marker" style={{ left: `${Math.min(100, Math.max(0, numericProgress))}%` }} />
                    </div>
                  </div>
                </section>

                <section className="staff-update-field-group">
                  <header><span>02</span><div><h3>Detail Laporan</h3><p>Catat hasil pekerjaan pada periode ini.</p></div></header>
                  <div className="staff-update-date-stage">
                    <label><span>Tanggal Laporan</span><input type="date" value={date} max={todayValue()} onChange={(event) => setDate(event.target.value)} required /></label>
                    <label><span>Tahapan Saat Ini</span><select value={stageId} onChange={(event) => setStageId(event.target.value)} required><option value="">Pilih tahapan</option>{(dashboard.stages || []).map((stage) => <option key={stage.id} value={stage.id}>{stage.nama}</option>)}</select></label>
                  </div>
                  <label className="staff-update-textarea-label">
                    <span>Deskripsi Pekerjaan <b>Wajib</b></span>
                    <textarea value={detail} onChange={(event) => { setDetail(event.target.value); setDraftSaved(false); }} rows="5" maxLength="5000" placeholder="Jelaskan pekerjaan yang telah diselesaikan..." required />
                  </label>
                  <label className="staff-update-textarea-label">
                    <span>Kendala Pekerjaan <small>Opsional</small></span>
                    <textarea value={obstacle} onChange={(event) => { setObstacle(event.target.value); setDraftSaved(false); }} rows="3" maxLength="2000" placeholder="Tuliskan kendala yang ditemui, jika ada..." />
                  </label>
                  <label className="staff-update-textarea-label">
                    <span>Rencana Pekerjaan Berikutnya <small>Opsional</small></span>
                    <textarea value={nextStep} onChange={(event) => { setNextStep(event.target.value); setDraftSaved(false); }} rows="3" maxLength="2000" placeholder="Jelaskan rencana tindak lanjut..." />
                  </label>
                  <div className={`staff-update-character-count${noteCharacters > 5000 ? " is-over" : ""}`}>{noteCharacters.toLocaleString("id-ID")} / 5.000 karakter</div>
                </section>

                <section className="staff-update-field-group">
                  <header><span>03</span><div><h3>Lampiran Bukti</h3><p>Tambahkan satu file pendukung, maksimal 10 MB.</p></div></header>
                  <div className={`staff-update-dropzone${attachment ? " has-file" : ""}`}>
                    <input id="staff-progress-attachment" ref={fileInputRef} type="file" accept=".pdf,.docx,.xlsx,.jpg,.jpeg,.png" onChange={chooseAttachment} aria-label="Pilih lampiran bukti" />
                    {attachment ? (
                      <div className="staff-update-file">
                        <span className="staff-update-file-icon"><Paperclip size={17} /></span>
                        <span className="staff-update-file-name"><strong>{attachment.name}</strong><small>{formatFileSize(attachment.size)}</small></span>
                        <button type="button" aria-label="Hapus lampiran" onClick={() => { setAttachment(null); if (fileInputRef.current) fileInputRef.current.value = ""; }}><Trash2 size={16} /></button>
                      </div>
                    ) : (
                      <label htmlFor="staff-progress-attachment">
                        <span className="staff-update-upload-icon"><Upload size={18} /></span>
                        <strong>Pilih file bukti pekerjaan</strong>
                        <small>PDF, DOCX, XLSX, JPG, PNG · Maks. 10 MB</small>
                      </label>
                    )}
                  </div>
                </section>
              </div>

              <div className="staff-update-form-note"><AlertTriangle size={16} /><span>Progres yang dilaporkan belum menjadi progres resmi sampai disetujui Supervisor.</span></div>
              <footer className="staff-update-actions">
                <span className="staff-update-draft-state">{draftSaved ? "Draft tersimpan di browser" : ""}</span>
                <button type="button" className="staff-module-button" onClick={saveDraft} disabled={saving}>
                  <FileText size={15} /> Simpan Draft
                </button>
                <button type="submit" className="staff-module-button primary" disabled={!canSubmit}>
                  {saving ? <RefreshCw size={15} className="is-spinning" /> : <Send size={15} />}
                  {saving ? "Mengirim..." : numericProgress === 100 ? "Ajukan Penyelesaian" : "Kirim Laporan"}
                </button>
              </footer>
            </section>
          </div>

          <aside className="staff-update-sidebar">
            <section className="staff-module-panel staff-update-info">
              <header><h2>Informasi Pekerjaan</h2><span className="staff-update-info-icon"><BriefcaseBusiness size={16} /></span></header>
              <dl>
                <div><dt>Kode pekerjaan</dt><dd>{task.kode || "-"}</dd></div>
                <div><dt>Nama pekerjaan</dt><dd>{task.nama_pekerjaan || "-"}</dd></div>
                <div><dt>Penanggung jawab</dt><dd>{userName || "Anda"}</dd></div>
                <div><dt>Supervisor</dt><dd>{task.supervisor_nama || "-"}</dd></div>
                <div><dt>Prioritas</dt><dd>{task.prioritas || "-"}</dd></div>
                <div><dt>Deadline</dt><dd>{formatStaffDate(task.deadline)}</dd></div>
                <div><dt>Status pekerjaan</dt><dd><span className="staff-update-status status-task">{staffStatusLabel(task.status)}</span></dd></div>
              </dl>
            </section>

            <section className="staff-module-panel staff-update-history">
              <header>
                <div><h2>Riwayat Progres</h2><p>{history.length} laporan pekerjaan</p></div>
                <Clock3 size={17} />
              </header>
              {historyLoading ? (
                <div className="staff-update-history-state"><RefreshCw size={15} className="is-spinning" /> Memuat riwayat...</div>
              ) : historyError ? (
                <div className="staff-update-history-state is-error" role="alert">{historyError}</div>
              ) : recentHistory.length ? (
                <ol className="staff-update-timeline">
                  {recentHistory.map((item) => (
                    <li key={item.id}>
                      <span className={`staff-update-timeline-dot status-${item.status_verifikasi}`} />
                      <div className="staff-update-timeline-top"><strong>{Number(item.nilai_progres) || 0}%</strong><time>{formatStaffDate(item.tanggal_update)}</time></div>
                      <p>{item.catatan || "Tidak ada deskripsi laporan."}</p>
                      <span className={`staff-update-status status-${item.status_verifikasi}`}>{staffVerificationLabel(item.status_verifikasi)}</span>
                      {item.diverifikasi_oleh_nama && <small>Supervisor: {item.diverifikasi_oleh_nama}</small>}
                      {item.catatan_verifikasi && <small className="staff-update-verification-note">{item.catatan_verifikasi}</small>}
                    </li>
                  ))}
                </ol>
              ) : (
                <div className="staff-update-history-state">Belum ada riwayat progres untuk pekerjaan ini.</div>
              )}
              {onHistory && <button type="button" className="staff-update-history-link" onClick={onHistory}>Lihat seluruh riwayat progres <ArrowLeft size={14} /></button>}
            </section>
          </aside>
        </form>
      )}
    </section>
  );
}
