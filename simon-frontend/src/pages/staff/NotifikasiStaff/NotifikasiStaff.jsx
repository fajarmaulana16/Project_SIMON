import { AlertTriangle, Bell, CheckCircle2, RefreshCw } from "lucide-react";
import { formatStaffDateTime } from "../../../utils/staff/staffFormatters";
import "./NotifikasiStaff.css";

export default function NotifikasiStaff({ notifications = [], loading, error, onReload }) {
  const unread = notifications.filter((item) => !item.dibaca_at).length;
  return (
    <section className="staff-module-page staff-notification-page">
      <div className="staff-module-heading">
        <div><span className="staff-module-eyebrow">Notifikasi</span><h1>Pemberitahuan Staff</h1><p>Aktivitas pekerjaan dan hasil pemeriksaan laporan progres.</p></div>
        <button type="button" className="staff-module-button" onClick={onReload} disabled={loading}><RefreshCw size={15} />Muat Ulang</button>
      </div>
      {error && <div className="staff-module-error" role="alert">{error}</div>}
      <section className="staff-module-panel">
        <header className="staff-module-panel-heading"><div><h2>Notifikasi Terbaru</h2><p>{unread} belum dibaca</p></div><Bell size={18} /></header>
        {loading ? (
          <div className="staff-module-loading">Memuat notifikasi...</div>
        ) : notifications.length === 0 ? (
          <div className="staff-module-empty">Belum ada notifikasi untuk akun Staff ini.</div>
        ) : (
          <div className="staff-notification-list">
            {notifications.map((item) => (
              <article className={item.dibaca_at ? "" : "is-unread"} key={item.id}>
                <span>{item.tipe === "lewat_deadline" || item.tipe === "mendekati_deadline" ? <AlertTriangle size={16} /> : item.tipe === "perlu_verifikasi" ? <CheckCircle2 size={16} /> : <Bell size={16} />}</span>
                <div><strong>{item.pesan}</strong>{item.nama_pekerjaan && <small>{item.kode_pekerjaan ? `${item.kode_pekerjaan} · ` : ""}{item.nama_pekerjaan}</small>}<time>{formatStaffDateTime(item.created_at)}</time></div>
                {!item.dibaca_at && <i aria-label="Belum dibaca" />}
              </article>
            ))}
          </div>
        )}
      </section>
    </section>
  );
}
