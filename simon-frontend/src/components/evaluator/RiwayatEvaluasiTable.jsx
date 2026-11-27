import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Eye,
  RotateCcw,
  Search,
} from "lucide-react";
import { formatEvaluatorCount, formatEvaluatorDate } from "../../utils/evaluator/evaluatorFormatters";
import "./RiwayatEvaluasiTable.css";

const PAGE_SIZES = [10, 25, 50];

export default function RiwayatEvaluasiTable({
  rows,
  total,
  filters,
  filterOptions,
  pagination,
  pageSize,
  loading,
  error,
  onFilter,
  onReset,
  onPage,
  onPageSize,
  onReload,
  onViewDetail,
}) {
  const currentPage = Number(pagination?.page) || 1;
  const totalPages = Math.max(1, Number(pagination?.totalPages) || 1);
  const currentPageSize = Number(pagination?.pageSize) || pageSize;
  const firstItem = total ? (currentPage - 1) * currentPageSize + 1 : 0;
  const lastItem = Math.min(currentPage * currentPageSize, total);

  return (
    <section className="evaluator-history-panel" aria-label="Daftar riwayat evaluasi">
      <header className="evaluator-history-panel-heading">
        <div>
          <h3>Daftar Evaluasi</h3>
          <p>{loading ? "Memuat riwayat..." : `${formatEvaluatorCount(total)} evaluasi ditemukan`}</p>
        </div>
        <span className="evaluator-history-count">{formatEvaluatorCount(total)} data</span>
      </header>

      <div className="evaluator-history-filters">
        <label className="evaluator-history-filter evaluator-history-search">
          <span>Cari Pekerjaan</span>
          <span className="evaluator-history-search-control">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={filters.search}
              onChange={(event) => onFilter("search", event.target.value)}
              placeholder="Nama atau kode pekerjaan"
              aria-label="Cari berdasarkan nama atau kode pekerjaan"
            />
          </span>
        </label>
        <label className="evaluator-history-filter">
          <span>Status Evaluasi</span>
          <select
            value={filters.status}
            onChange={(event) => onFilter("status", event.target.value)}
            aria-label="Filter status evaluasi"
          >
            <option value="all">Semua Status</option>
            {(filterOptions?.statuses || []).map((status) => (
              <option value={status.value} key={status.value}>{status.label}</option>
            ))}
          </select>
        </label>
        <label className="evaluator-history-filter">
          <span>Staff</span>
          <select
            value={filters.staffId}
            onChange={(event) => onFilter("staffId", event.target.value)}
            aria-label="Filter berdasarkan Staff"
          >
            <option value="">Semua Staff</option>
            {(filterOptions?.staff || []).map((staff) => (
              <option value={staff.id} key={staff.id}>{staff.nama}</option>
            ))}
          </select>
        </label>
        <label className="evaluator-history-filter">
          <span>Tanggal Evaluasi Dari</span>
          <input
            type="date"
            value={filters.dateFrom}
            onChange={(event) => onFilter("dateFrom", event.target.value)}
          />
        </label>
        <label className="evaluator-history-filter">
          <span>Sampai</span>
          <input
            type="date"
            value={filters.dateTo}
            onChange={(event) => onFilter("dateTo", event.target.value)}
          />
        </label>
        <div className="evaluator-history-filter-actions">
          <button type="button" className="evaluator-history-reset" onClick={onReset}>
            <RotateCcw size={14} /> Reset Filter
          </button>
        </div>
      </div>

      {error && (
        <div className="evaluator-history-error" role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
          <button type="button" onClick={onReload}>Coba lagi</button>
        </div>
      )}

      <div className="evaluator-history-table-wrap">
        <table className="evaluator-history-table">
          <thead>
            <tr>
              <th scope="col">No.</th>
              <th scope="col">Kode Pekerjaan</th>
              <th scope="col">Nama Pekerjaan</th>
              <th scope="col">Staff</th>
              <th scope="col">Tanggal Evaluasi</th>
              <th scope="col">Nilai</th>
              <th scope="col">Status</th>
              <th scope="col">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {loading && rows.length === 0 && (
              <tr><td colSpan="8" className="evaluator-history-table-state">Memuat riwayat evaluasi...</td></tr>
            )}
            {!loading && !error && rows.length === 0 && (
              <tr>
                <td colSpan="8" className="evaluator-history-table-state">
                  <strong>Belum ada riwayat evaluasi.</strong>
                  <span>Evaluasi yang Anda kirim akan tampil di sini.</span>
                </td>
              </tr>
            )}
            {rows.map((row, index) => (
              <tr key={row.id}>
                <td className="evaluator-history-number">{firstItem + index}</td>
                <td><span className="evaluator-history-code">{row.kode_pekerjaan}</span></td>
                <td className="evaluator-history-job">{row.nama_pekerjaan}</td>
                <td>{row.staff_nama || "—"}</td>
                <td>{formatEvaluatorDate(row.tgl_evaluasi)}</td>
                <td><strong className="evaluator-history-score">{formatEvaluatorCount(row.skor_akhir, true)}</strong></td>
                <td><span className="evaluator-history-status">Selesai</span></td>
                <td>
                  <button
                    type="button"
                    className="evaluator-history-detail-button"
                    onClick={() => onViewDetail(row)}
                  >
                    <Eye size={14} /> Lihat Detail
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <footer className="evaluator-history-pagination">
        <div className="evaluator-history-pagination-meta">
          <span>
            Menampilkan <strong>{firstItem}–{lastItem}</strong> dari{" "}
            <strong>{formatEvaluatorCount(total)}</strong> data
          </span>
          <label>
            <span>Baris per halaman</span>
            <select
              value={pageSize}
              onChange={(event) => onPageSize(Number(event.target.value))}
              aria-label="Jumlah baris per halaman"
            >
              {PAGE_SIZES.map((size) => <option value={size} key={size}>{size}</option>)}
            </select>
          </label>
        </div>
        <div className="evaluator-history-page-controls">
          <span>Halaman {currentPage} dari {totalPages}</span>
          <button
            type="button"
            onClick={() => onPage(Math.max(1, currentPage - 1))}
            disabled={loading || currentPage <= 1}
            aria-label="Halaman sebelumnya"
          >
            <ChevronLeft size={17} />
          </button>
          <button
            type="button"
            onClick={() => onPage(Math.min(totalPages, currentPage + 1))}
            disabled={loading || currentPage >= totalPages}
            aria-label="Halaman berikutnya"
          >
            <ChevronRight size={17} />
          </button>
        </div>
      </footer>
    </section>
  );
}
