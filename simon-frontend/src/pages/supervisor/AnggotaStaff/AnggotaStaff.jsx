import { useMemo, useState } from "react";
import { BriefcaseBusiness, RotateCcw, Search, Users } from "lucide-react";
import { formatCount } from "../../../utils/supervisorFormatters";
import "./AnggotaStaff.css";

const PAGE_SIZE = 5;

function initials(name) {
  return String(name || "Staff")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();
}

export default function AnggotaStaff({ team, loading, onOpenStaff }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [tab, setTab] = useState("list");
  const [page, setPage] = useState(1);

  const members = useMemo(() => team.map((member) => ({
    ...member,
    aktif: Number(member.aktif) === 1,
  })), [team]);

  const filteredMembers = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("id-ID");
    return members.filter((member) => {
      const statusMatch = !status ||
        (status === "aktif" && member.aktif) ||
        (status === "nonaktif" && !member.aktif);
      const searchMatch = !query || [
        member.nama,
        member.username,
        member.divisi,
      ].some((value) => String(value || "").toLocaleLowerCase("id-ID").includes(query));
      return statusMatch && searchMatch;
    });
  }, [members, search, status]);

  const pageCount = Math.max(1, Math.ceil(filteredMembers.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visibleMembers = filteredMembers.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const activeCount = members.filter((member) => member.aktif).length;
  const inactiveCount = members.length - activeCount;
  const staffInCharge = members.filter(
    (member) => Number(member.pekerjaan_aktif || 0) > 0
  ).length;
  const activeAssignments = members.reduce(
    (total, member) => total + Number(member.pekerjaan_aktif || 0),
    0
  );

  function resetFilters() {
    setSearch("");
    setStatus("");
    setPage(1);
  }

  return (
    <div className="supervisor-module-view supervisor-module-team">
      <section className="team-summary-stats" aria-label="Ringkasan anggota staff">
        <article className="team-summary-card">
          <div className="team-summary-icon team-summary-icon-blue"><Users size={21} /></div>
          <div><strong>{loading ? "—" : formatCount(members.length)}</strong><span>Total Staff</span></div>
          <div className="team-summary-decoration team-summary-decoration-blue" />
        </article>
        <article className="team-summary-card">
          <div className="team-summary-icon team-summary-icon-green"><BriefcaseBusiness size={21} /></div>
          <div><strong>{loading ? "—" : formatCount(staffInCharge)}</strong><span>Staff Dalam Pengawasan</span></div>
          <div className="team-summary-decoration team-summary-decoration-green" />
        </article>
      </section>

      <section className="team-panel planner-panel sd-panel">
        <div className="team-controls">
          <label className="team-search">
            <Search size={16} />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Cari nama staff..."
              aria-label="Cari nama staff"
            />
          </label>
          <select value={status} onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }} aria-label="Filter status staff">
            <option value="">Semua Status</option>
            <option value="aktif">Aktif</option>
            <option value="nonaktif">Nonaktif</option>
          </select>
          <button type="button" className="team-reset" onClick={resetFilters} disabled={!search && !status}>
            <RotateCcw size={14} />Reset Filter
          </button>
        </div>

        <div className="team-tabs" role="tablist" aria-label="Tampilan anggota staff">
          <button type="button" role="tab" aria-selected={tab === "list"} className={tab === "list" ? "active" : ""} onClick={() => setTab("list")}>
            <Users size={16} />Daftar Staff ({formatCount(members.length)})
          </button>
          <button type="button" role="tab" aria-selected={tab === "summary"} className={tab === "summary" ? "active" : ""} onClick={() => setTab("summary")}>
            <BriefcaseBusiness size={16} />Ringkasan Tim
          </button>
        </div>

        {loading ? (
          <div className="sd-empty">Memuat anggota tim...</div>
        ) : members.length === 0 ? (
          <div className="sd-empty">Belum ada Staff yang ditautkan ke akun Anda.</div>
        ) : tab === "summary" ? (
          <div className="team-summary-list">
            <article><span>Staff aktif</span><strong>{formatCount(activeCount)}</strong></article>
            <article><span>Staff nonaktif</span><strong>{formatCount(inactiveCount)}</strong></article>
            <article><span>Pekerjaan aktif</span><strong>{formatCount(activeAssignments)}</strong></article>
            <article><span>Pekerjaan terlambat</span><strong>{formatCount(members.reduce((total, member) => total + Number(member.pekerjaan_terlambat || 0), 0))}</strong></article>
          </div>
        ) : filteredMembers.length === 0 ? (
          <div className="sd-empty">Tidak ada Staff yang sesuai dengan pencarian atau filter.</div>
        ) : (
          <>
            <div className="team-table-wrap">
              <table className="team-table">
                <thead>
                  <tr>
                    <th>No</th>
                    <th>Nama Staff</th>
                    <th>Divisi</th>
                    <th>Status</th>
                    <th>Jumlah Pekerjaan</th>
                    <th>Progres Rata-rata</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleMembers.map((member, index) => (
                    <tr key={member.id}>
                      <td>{formatCount((currentPage - 1) * PAGE_SIZE + index + 1)}</td>
                      <td>
                        <div className="team-member-name">
                          <span className="team-avatar">{initials(member.nama)}</span>
                          <strong>{member.nama}</strong>
                        </div>
                      </td>
                      <td>{member.divisi || "-"}</td>
                      <td>
                        <span className={`team-status ${member.aktif ? "active" : "inactive"}`}>
                          <i />{member.aktif ? "Aktif" : "Nonaktif"}
                        </span>
                      </td>
                      <td><strong>{formatCount(member.total_pekerjaan)}</strong></td>
                      <td>
                        <strong className="team-progress-value">{formatCount(member.rata_progres || 0)}%</strong>
                        <div className="team-progress-track" role="progressbar" aria-valuenow={Number(member.rata_progres || 0)} aria-valuemin={0} aria-valuemax={100}>
                          <span style={{ width: `${Math.min(100, Math.max(0, Number(member.rata_progres || 0)))}%` }} />
                        </div>
                      </td>
                      <td>
                        <button type="button" className="team-detail-button" onClick={() => onOpenStaff?.(member)}>
                          <span aria-hidden="true">◉</span>Detail
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="team-pagination">
              <span>Menampilkan {formatCount((currentPage - 1) * PAGE_SIZE + 1)}–{formatCount(Math.min(currentPage * PAGE_SIZE, filteredMembers.length))} dari {formatCount(filteredMembers.length)}</span>
              <div>
                <button type="button" onClick={() => setPage(currentPage - 1)} disabled={currentPage === 1}>‹</button>
                {Array.from({ length: pageCount }, (_, index) => index + 1).slice(Math.max(0, currentPage - 2), Math.max(3, currentPage + 1)).map((number) => (
                  <button type="button" key={number} className={number === currentPage ? "active" : ""} onClick={() => setPage(number)}>{number}</button>
                ))}
                <button type="button" onClick={() => setPage(currentPage + 1)} disabled={currentPage === pageCount}>›</button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
