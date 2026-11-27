import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Building2,
  ChartColumn,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  Filter,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
import "./DashboardAdmin.css";

const API_URL =
  import.meta.env.VITE_API_URL || "http://localhost:3001/api";

const statusInfo = {
  belum_dimulai: { label: "Belum dimulai", color: "slate" },
  berjalan: { label: "Berjalan", color: "blue" },
  tertunda: { label: "Tertunda", color: "orange" },
  menunggu_evaluasi: { label: "Menunggu evaluasi", color: "violet" },
  selesai: { label: "Selesai", color: "green" },
  dibatalkan: { label: "Dibatalkan", color: "red" },
};

const initialDashboard = {
  totalRegulasi: 0,
  totalNonCancelled: 0,
  dalamProses: 0,
  selesai: 0,
  terlambat: 0,
  totalPengguna: 0,
  totalRencana: 0,
  totalEvaluasi: 0,
  menungguVerifikasi: 0,
  statusBreakdown: [],
  divisionSummary: [],
  deadlines: [],
  divisions: [],
  years: [],
};

function formatNumber(value) {
  return Number(value || 0).toLocaleString("id-ID");
}

function formatDate(value) {
  if (!value) return "-";
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? "-"
    : date.toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
}

async function fetchAdminDashboard(token, filters) {
  const params = new URLSearchParams();
  if (filters.divisionId) params.set("divisiId", filters.divisionId);
  if (filters.year) params.set("year", filters.year);
  const query = params.toString();
  const response = await fetch(`${API_URL}/admin/dashboard${query ? `?${query}` : ""}`, {
    headers: { Authorization: `Bearer ${token || ""}` },
  });
  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || "Gagal mengambil data dashboard.");
  }
  return { ...initialDashboard, ...result };
}

export default function DashboardAdmin({ session, token: providedToken }) {
  const token =
    providedToken ||
    session?.token ||
    sessionStorage.getItem("token") ||
    sessionStorage.getItem("simonToken");
  const [dashboard, setDashboard] = useState(initialDashboard);
  const [filters, setFilters] = useState({ divisionId: "", year: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [refreshRevision, setRefreshRevision] = useState(0);
  const adminName = session?.user?.nama || "Administrator";

  useEffect(() => {
    let active = true;
    fetchAdminDashboard(token, filters)
      .then((data) => {
        if (active) setDashboard(data);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || "Tidak dapat terhubung ke server.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token, filters, refreshRevision]);

  const filteredDeadlines = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    if (!normalized) return dashboard.deadlines;
    return dashboard.deadlines.filter((item) =>
      [item.kode, item.nama, item.staff, item.divisi]
        .some((value) => String(value || "").toLowerCase().includes(normalized))
    );
  }, [dashboard.deadlines, search]);

  const completionBase = Math.max(0, Number(dashboard.totalNonCancelled) || 0);
  const completion = completionBase
    ? Math.round((Number(dashboard.selesai || 0) / completionBase) * 100)
    : 0;
  const chartTotal = dashboard.statusBreakdown.reduce(
    (sum, item) => sum + Number(item.total || 0),
    0
  );
  function refreshDashboard() {
    setLoading(true);
    setError("");
    setRefreshRevision((current) => current + 1);
  }

  function updateDashboardFilters(update) {
    setLoading(true);
    setError("");
    update();
  }

  return (
    <div className="admin-dashboard-page">
            <section className="welcome-panel">
              <div>
                <span className="welcome-tag">ADMINISTRATOR</span>
                <h2>Selamat datang, {adminName}</h2>
                <p>Pantau rencana, pelaksanaan, progres, dan evaluasi dalam satu dashboard.</p>
              </div>
              <div className="welcome-icon"><ChartColumn size={46} /></div>
            </section>

            <section className="dashboard-filter-bar" aria-label="Filter dashboard">
              <div className="filter-title"><Filter size={17} /><strong>Filter data</strong></div>
              <label>
                <span>Divisi</span>
                <select
                  value={filters.divisionId}
                  onChange={(event) => updateDashboardFilters(() => setFilters((current) => ({ ...current, divisionId: event.target.value })))}
                >
                  <option value="">Semua Divisi</option>
                  {dashboard.divisions.map((division) => (
                    <option key={division.id} value={division.id}>{division.nama}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Tahun / Periode</span>
                <select
                  value={filters.year}
                  onChange={(event) => updateDashboardFilters(() => setFilters((current) => ({ ...current, year: event.target.value })))}
                >
                  <option value="">Semua Tahun</option>
                  {dashboard.years.map((year) => (
                    <option key={year} value={year}>{year}</option>
                  ))}
                </select>
              </label>
              <button
                className="dashboard-refresh"
                type="button"
                onClick={refreshDashboard}
                disabled={loading}
              >
                <RefreshCw size={15} /> Perbarui
              </button>
            </section>

            {error && (
              <div className="error-panel" role="alert">
                <AlertTriangle size={19} />
                <div>
                  <strong>Data belum dapat dimuat</strong>
                  <p>{error}</p>
                  <button type="button" onClick={refreshDashboard}>
                    Coba lagi
                  </button>
                </div>
              </div>
            )}

            <section className="stats-grid admin-database-stats">
              <article className="stat-card"><div className="stat-top"><span>Total Pengguna</span><div className="stat-icon blue"><Users size={22} /></div></div><h3>{loading ? "..." : formatNumber(dashboard.totalPengguna)}</h3><span className="stat-description">Akun sesuai filter</span></article>
              <article className="stat-card"><div className="stat-top"><span>Total Evaluasi</span><div className="stat-icon green"><CheckCircle2 size={22} /></div></div><h3>{loading ? "..." : formatNumber(dashboard.totalEvaluasi)}</h3><span className="stat-description">Penilaian pekerjaan tercatat</span></article>
              <article className="stat-card"><div className="stat-top"><span>Rencana</span><div className="stat-icon orange"><FileText size={22} /></div></div><h3>{loading ? "..." : formatNumber(dashboard.totalRencana)}</h3><span className="stat-description">Rencana pada periode terpilih</span></article>
              <article className="stat-card"><div className="stat-top"><span>Menunggu Verifikasi</span><div className="stat-icon red"><ClipboardCheck size={22} /></div></div><h3>{loading ? "..." : formatNumber(dashboard.menungguVerifikasi)}</h3><span className="stat-description">Laporan progres menunggu</span></article>
            </section>

            <section className="stats-grid">
              <article className="stat-card"><div className="stat-top"><span>Total Pekerjaan</span><div className="stat-icon blue"><FileText size={22} /></div></div><h3>{loading ? "..." : formatNumber(dashboard.totalRegulasi)}</h3><span className="stat-description">Termasuk pekerjaan dibatalkan</span></article>
              <article className="stat-card"><div className="stat-top"><span>Dalam Proses</span><div className="stat-icon orange"><Clock size={22} /></div></div><h3>{loading ? "..." : formatNumber(dashboard.dalamProses)}</h3><span className="stat-description">Belum dimulai, berjalan, tertunda, evaluasi</span></article>
              <article className="stat-card"><div className="stat-top"><span>Selesai</span><div className="stat-icon green"><CheckCircle2 size={22} /></div></div><h3>{loading ? "..." : formatNumber(dashboard.selesai)}</h3><span className="stat-description">Pekerjaan berstatus selesai</span></article>
              <article className="stat-card"><div className="stat-top"><span>Terlambat</span><div className="stat-icon red"><AlertTriangle size={22} /></div></div><h3>{loading ? "..." : formatNumber(dashboard.terlambat)}</h3><span className="stat-description">Lewat tenggat dan belum selesai</span></article>
            </section>

            <section className="dashboard-grid">
              <article className="content-card progress-card">
                <div className="card-heading">
                  <div><h3>Ringkasan Penyelesaian</h3><p>Persentase dari pekerjaan yang tidak dibatalkan</p></div>
                  <ChartColumn size={21} />
                </div>
                <div className="completion-number">{loading ? "..." : `${completion}%`}</div>
                <div className="progress-track" role="progressbar" aria-valuenow={completion} aria-valuemin={0} aria-valuemax={100}>
                  <div className="progress-value" style={{ width: `${completion}%` }} />
                </div>
                <div className="progress-footer"><span>Pekerjaan selesai</span><strong>{formatNumber(dashboard.selesai)} dari {formatNumber(dashboard.totalNonCancelled)}</strong></div>
                <div className="progress-footer"><span>Masih dalam proses</span><strong>{formatNumber(dashboard.dalamProses)}</strong></div>
                <div className="progress-footer"><span>Perlu tindak lanjut</span><strong className="text-danger">{formatNumber(dashboard.terlambat)}</strong></div>
              </article>

              <article className="content-card status-chart-card">
                <div className="card-heading"><div><h3>Status Monitoring</h3><p>Komposisi pekerjaan pada filter terpilih</p></div><Activity size={20} /></div>
                {loading ? (
                  <div className="chart-empty">Memuat komposisi status...</div>
                ) : chartTotal === 0 ? (
                  <div className="chart-empty">Belum ada data pekerjaan untuk filter ini.</div>
                ) : (
                  <div className="status-chart-list">
                    {dashboard.statusBreakdown.map((item) => {
                      const status = statusInfo[item.status] || { label: item.status, color: "slate" };
                      const value = Number(item.total || 0);
                      const percent = Math.round((value / chartTotal) * 100);
                      return (
                        <div className="status-chart-item" key={item.status}>
                          <div className="status-chart-label">
                            <span className={`status-dot ${status.color}-dot`} />
                            <span>{status.label}</span><strong>{formatNumber(value)}</strong>
                            <small>{percent}%</small>
                          </div>
                          <div className="status-chart-track"><span className={`status-chart-value ${status.color}`} style={{ width: `${percent}%` }} /></div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </article>
            </section>

            <section className="content-card dashboard-section-card">
              <div className="table-heading">
                <div><h3>Ringkasan per Divisi</h3><p>Jumlah dan penyelesaian pekerjaan menurut divisi</p></div>
                <Building2 size={20} />
              </div>
              <div className="table-wrapper">
                <table className="regulation-table dashboard-data-table">
                  <thead><tr><th>Nama Divisi</th><th>Total Pekerjaan</th><th>Selesai</th><th>Berjalan</th><th>Terlambat</th><th>Penyelesaian</th></tr></thead>
                  <tbody>
                    {loading ? <tr><td colSpan="6" className="empty-row">Memuat ringkasan...</td></tr>
                      : dashboard.divisionSummary.length === 0 ? <tr><td colSpan="6" className="empty-row">Belum ada data pekerjaan untuk filter ini.</td></tr>
                        : dashboard.divisionSummary.map((item) => (
                          <tr key={item.divisi_id}>
                            <td><strong>{item.nama_divisi}</strong></td>
                            <td>{formatNumber(item.total_pekerjaan)}</td>
                            <td>{formatNumber(item.pekerjaan_selesai)}</td>
                            <td>{formatNumber(item.pekerjaan_berjalan)}</td>
                            <td><span className={Number(item.pekerjaan_terlambat) ? "dashboard-overdue-count" : ""}>{formatNumber(item.pekerjaan_terlambat)}</span></td>
                            <td>
                              <div className="table-progress">
                                <div className="progress-track"><div className="progress-value" style={{ width: `${Math.min(100, Number(item.persentase_selesai) || 0)}%` }} /></div>
                                <span>{item.persentase_selesai == null ? "0%" : `${Number(item.persentase_selesai)}%`}</span>
                              </div>
                            </td>
                          </tr>
                        ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="content-card regulations-card dashboard-section-card">
              <div className="table-heading">
                <div><h3>Pekerjaan Mendekati Deadline</h3><p>Pekerjaan mendekati tenggat atau sudah terlambat</p></div>
                <div className="table-tools">
                  <div className="search-box"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari pekerjaan / staff..." aria-label="Cari pekerjaan mendekati deadline" /></div>
                </div>
              </div>
              <div className="table-wrapper">
                <table className="regulation-table dashboard-data-table">
                  <thead><tr><th>Pekerjaan</th><th>Staff</th><th>Divisi</th><th>Deadline</th><th>Progres</th><th>Status</th></tr></thead>
                  <tbody>
                    {loading ? <tr><td colSpan="6" className="empty-row">Memuat pekerjaan...</td></tr>
                      : filteredDeadlines.length === 0 ? <tr><td colSpan="6" className="empty-row">Tidak ada pekerjaan mendekati deadline atau terlambat.</td></tr>
                        : filteredDeadlines.map((item) => (
                          <tr key={item.id}>
                            <td><strong>{item.nama || "-"}</strong><span className="dashboard-subtext">{item.kode || "-"}</span></td>
                            <td>{item.staff || "-"}</td><td>{item.divisi || "Belum ditentukan"}</td>
                            <td>{formatDate(item.deadline)}</td>
                            <td>
                              <div className="table-progress">
                                <div className="progress-track"><div className="progress-value" style={{ width: `${Math.min(100, Math.max(0, Number(item.progres) || 0))}%` }} /></div>
                                <span>{formatNumber(item.progres)}%</span>
                              </div>
                            </td>
                            <td><span className={`status-badge ${item.status === "Terlambat" ? "badge-red" : "badge-orange"}`}>{item.status}</span></td>
                          </tr>
                        ))}
                  </tbody>
                </table>
              </div>
            </section>

      <footer className="admin-footer">SIMON — Sistem Informasi Monitoring</footer>
    </div>
  );
}
