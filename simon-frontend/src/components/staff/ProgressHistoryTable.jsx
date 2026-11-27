import { Eye } from "lucide-react";
import {
  formatStaffCount,
  formatStaffDate,
  staffStatusLabel,
} from "../../utils/staff/staffFormatters";

function statusClass(status) {
  return {
    belum_dimulai: "is-neutral",
    berjalan: "is-blue",
    tertunda: "is-warning",
    menunggu_evaluasi: "is-blue",
    selesai: "is-success",
    dibatalkan: "is-danger",
  }[status] || "is-neutral";
}

export default function ProgressHistoryTable({
  jobs,
  total,
  hasActiveFilters,
  page,
  pageSize,
  loading,
  error,
  onRetry,
  onPageChange,
  onPageSizeChange,
  onView,
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const firstItem = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastItem = Math.min(page * pageSize, total);

  return (
    <section className="staff-history-table-card" aria-label="Daftar riwayat pekerjaan">
      {error ? (
        <div className="staff-history-state is-error" role="alert">
          <strong>Daftar riwayat pekerjaan gagal dimuat.</strong>
          <span>{error}</span>
          <button type="button" onClick={onRetry}>Coba Lagi</button>
        </div>
      ) : loading ? (
        <div className="staff-history-state" role="status">Memuat daftar riwayat pekerjaan...</div>
      ) : jobs.length === 0 ? (
        <div className="staff-history-state">
          <strong>{hasActiveFilters ? "Tidak ada pekerjaan yang cocok" : "Belum ada riwayat pekerjaan"}</strong>
          <span>{hasActiveFilters ? "Ubah filter atau reset filter untuk melihat pekerjaan lain." : "Pekerjaan yang ditugaskan atau memiliki laporan Anda akan tampil di sini."}</span>
        </div>
      ) : (
        <div className="staff-history-table-scroll">
          <table className="staff-history-table">
            <thead>
              <tr>
                <th scope="col">No.</th>
                <th scope="col">Kode Pekerjaan</th>
                <th scope="col">Nama Pekerjaan</th>
                <th scope="col">Nama Proyek</th>
                <th scope="col">Supervisor</th>
                <th scope="col">Tanggal Mulai</th>
                <th scope="col">Deadline</th>
                <th scope="col">Progres Terakhir</th>
                <th scope="col">Status Pekerjaan</th>
                <th scope="col">Jumlah Pembaruan</th>
                <th scope="col">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((job, index) => {
                const hasProgress = Number(job.jumlah_pembaruan) > 0;
                return (
                  <tr key={job.id}>
                    <td>{(page - 1) * pageSize + index + 1}</td>
                    <td><span className="staff-history-code">{job.kode}</span></td>
                    <td className="staff-history-task-name">{job.nama_pekerjaan}</td>
                    <td>{job.nama_proyek || "-"}</td>
                    <td>{job.nama_supervisor || "-"}</td>
                    <td>{formatStaffDate(job.tgl_mulai)}</td>
                    <td>{formatStaffDate(job.deadline)}</td>
                    <td><strong className="staff-history-reported-progress">{hasProgress ? `${job.progres_terakhir}%` : "—"}</strong></td>
                    <td>
                      <span className={`staff-history-badge ${statusClass(job.status_pekerjaan)}`}>
                        {staffStatusLabel(job.status_pekerjaan)}
                      </span>
                    </td>
                    <td>{formatStaffCount(job.jumlah_pembaruan)}</td>
                    <td>
                      <button
                        type="button"
                        className="staff-history-view-button"
                        onClick={() => onView(job)}
                        aria-label={`Lihat riwayat pekerjaan ${job.kode}`}
                      >
                        <Eye size={15} />
                        Lihat Riwayat
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {!error && (
        <footer className="staff-history-pagination">
          <label>
            <span>Baris per halaman</span>
            <select
              value={pageSize}
              onChange={(event) => onPageSizeChange(Number(event.target.value))}
              disabled={loading}
            >
              {[10, 25, 50].map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
          <span className="staff-history-range">
            Menampilkan {formatStaffCount(firstItem)}–{formatStaffCount(lastItem)} dari {formatStaffCount(total)} pekerjaan
          </span>
          <div className="staff-history-page-buttons">
            <button type="button" onClick={() => onPageChange(page - 1)} disabled={loading || page <= 1} aria-label="Halaman sebelumnya">
              ‹
            </button>
            <span>{page} / {totalPages}</span>
            <button type="button" onClick={() => onPageChange(page + 1)} disabled={loading || page >= totalPages} aria-label="Halaman berikutnya">
              ›
            </button>
          </div>
        </footer>
      )}
    </section>
  );
}
