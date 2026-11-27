import { useEffect, useState } from "react";
import { Filter, RefreshCw, RotateCcw, Search } from "lucide-react";
import {
  downloadStaffProgressAttachment,
  fetchStaffProgressHistory,
} from "../../../services/staff/staffApi";
import ProgressHistoryDetail from "../../../components/staff/ProgressHistoryDetail";
import ProgressHistoryTable from "../../../components/staff/ProgressHistoryTable";
import "./RiwayatProgres.css";

const EMPTY_FILTERS = {
  search: "",
  statusPekerjaan: "all",
  tanggalMulai: "",
  tanggalAkhir: "",
};

export default function RiwayatProgres({ token }) {
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [jobs, setJobs] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedJobId, setSelectedJobId] = useState(null);
  const [downloadError, setDownloadError] = useState("");

  useEffect(() => {
    let active = true;
    fetchStaffProgressHistory(token, { ...filters, page, pageSize })
      .then((data) => {
        if (!active) return;
        setJobs(data.jobs || []);
        setTotal(Number(data.total) || 0);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || "Gagal memuat daftar riwayat pekerjaan.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [token, filters, page, pageSize, reloadKey]);

  function updateFilter(name, value) {
    setLoading(true);
    setError("");
    setFilters((current) => ({ ...current, [name]: value }));
    setPage(1);
  }

  function resetFilters() {
    setLoading(true);
    setError("");
    setFilters(EMPTY_FILTERS);
    setPage(1);
  }

  function changePage(nextPage) {
    setLoading(true);
    setError("");
    setPage(nextPage);
  }

  function changePageSize(size) {
    setLoading(true);
    setError("");
    setPageSize(size);
    setPage(1);
  }

  function retryHistory() {
    setLoading(true);
    setError("");
    setReloadKey((value) => value + 1);
  }

  async function downloadAttachment(attachment) {
    setDownloadError("");
    try {
      const blob = await downloadStaffProgressAttachment(token, attachment.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = attachment.nama_file || "lampiran";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (requestError) {
      setDownloadError(requestError.message || "Gagal mengunduh lampiran.");
    }
  }

  const hasActiveFilters = Boolean(
    filters.search || filters.statusPekerjaan !== "all" ||
    filters.tanggalMulai || filters.tanggalAkhir
  );

  if (selectedJobId !== null) {
    return (
      <ProgressHistoryDetail
        token={token}
        taskId={selectedJobId}
        downloadError={downloadError}
        onBack={() => {
          setSelectedJobId(null);
          setDownloadError("");
        }}
        onDownloadAttachment={downloadAttachment}
      />
    );
  }

  return (
    <section className="staff-module-page staff-history-page">
      

      <section className="staff-history-filter-card" aria-labelledby="staff-history-filter-title">
        <div className="staff-history-filter-heading">
          <Filter size={17} aria-hidden="true" />
          <h2 id="staff-history-filter-title">Filter Data</h2>
        </div>
        <div className="staff-history-filters">
          <label>
            <span>Cari pekerjaan</span>
            <span className="staff-history-input-with-icon">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                value={filters.search}
                onChange={(event) => updateFilter("search", event.target.value)}
                placeholder="Cari nama atau kode pekerjaan..."
              />
            </span>
          </label>
          <label>
            <span>Status Pekerjaan</span>
            <select
              value={filters.statusPekerjaan}
              onChange={(event) => updateFilter("statusPekerjaan", event.target.value)}
            >
              <option value="all">Semua Status</option>
              <option value="belum_dimulai">Belum dimulai</option>
              <option value="berjalan">Berjalan</option>
              <option value="tertunda">Tertunda</option>
              <option value="menunggu_evaluasi">Menunggu evaluasi</option>
              <option value="selesai">Selesai</option>
              <option value="dibatalkan">Dibatalkan</option>
            </select>
          </label>
          <label>
            <span>Tanggal Mulai Dari</span>
            <input
              type="date"
              max={filters.tanggalAkhir || undefined}
              value={filters.tanggalMulai}
              onChange={(event) => updateFilter("tanggalMulai", event.target.value)}
            />
          </label>
          <label>
            <span>Tanggal Mulai Sampai</span>
            <input
              type="date"
              min={filters.tanggalMulai || undefined}
              value={filters.tanggalAkhir}
              onChange={(event) => updateFilter("tanggalAkhir", event.target.value)}
            />
          </label>
          <button type="button" className="staff-history-reset" onClick={resetFilters}>
            <RotateCcw size={15} />
            Reset Filter
          </button>
        </div>
      </section>

      <ProgressHistoryTable
        jobs={jobs}
        total={total}
        hasActiveFilters={hasActiveFilters}
        page={page}
        pageSize={pageSize}
        loading={loading}
        error={error}
        onRetry={retryHistory}
        onPageChange={changePage}
        onPageSizeChange={changePageSize}
        onView={(job) => {
          setDownloadError("");
          setSelectedJobId(String(job.id));
        }}
      />
    </section>
  );
}
