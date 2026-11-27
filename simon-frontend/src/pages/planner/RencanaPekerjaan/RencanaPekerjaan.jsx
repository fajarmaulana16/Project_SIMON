import { CalendarDays, ChevronLeft, ChevronRight, ClipboardList, ClipboardCheck, Eye, History, Lightbulb, CalendarRange, Pencil, Plus, RotateCcw, Search, Send, Trash2, X } from "lucide-react";
import usePlannerWorkspace from "../components/usePlannerWorkspace";
import { calendarDayDuration, enumLabel, formatCount, formatDate, formatTableDate, statusLabel } from "../../../utils/plannerFormatters";
import "./RencanaPekerjaan.css";

export default function RencanaPekerjaan() {
  const model = usePlannerWorkspace();
  return (
    <div className="planner-module-view planner-module-plans">

              <>
                {model.planFilters.status === "history" ? (
                  <section className="planner-history-page" id="history">
                    <header className="planner-history-heading">
                      <div className="planner-history-icon"><History size={22} /></div>
                      <div>
                        <span className="planner-history-eyebrow">ARSIP PERENCANAAN</span>
                        <h1>Riwayat Rencana</h1>
                        <p>Rekam jejak rencana dan proses pengajuannya kepada Supervisor.</p>
                      </div>
                    </header>

                    <div className="planner-history-stats" aria-label="Ringkasan status riwayat rencana">
                      <article className="history-stat-total">
                        <span>Total Riwayat Rencana</span>
                        <strong>{model.loading ? "—" : formatCount(model.historyStatusCounts.total)}</strong>
                      </article>
                      <article className="history-stat-approved">
                        <span>Disetujui</span>
                        <strong>{model.loading ? "—" : formatCount(model.historyStatusCounts.approved)}</strong>
                      </article>
                      <article className="history-stat-pending">
                        <span>Menunggu Review</span>
                        <strong>{model.loading ? "—" : formatCount(model.historyStatusCounts.pending)}</strong>
                      </article>
                      <article className="history-stat-revision">
                        <span>Perlu Revisi</span>
                        <strong>{model.loading ? "—" : formatCount(model.historyStatusCounts.revision)}</strong>
                      </article>
                      <article className="history-stat-cancelled">
                        <span>Dibatalkan</span>
                        <strong>{model.loading ? "—" : formatCount(model.historyStatusCounts.cancelled)}</strong>
                      </article>
                    </div>

                    <div className="planner-history-filters">
                      <label className="planner-history-search">
                        <Search size={16} />
                        <input
                          type="search"
                          value={model.historyFilters.query}
                          onChange={(event) => {
                            model.setHistoryFilters((filters) => ({ ...filters, query: event.target.value }));
                            model.setHistoryPage(1);
                          }}
                          placeholder="Cari rencana, judul, atau nomor..."
                          aria-label="Cari rencana, judul, atau nomor"
                        />
                      </label>
                      <label>
                        <span>Status</span>
                        <select
                          value={model.historyFilters.status}
                          onChange={(event) => {
                            model.setHistoryFilters((filters) => ({ ...filters, status: event.target.value }));
                            model.setHistoryPage(1);
                          }}
                        >
                          <option value="all">Semua Status</option>
                          <option value="draft">Draft</option>
                          <option value="menunggu_review">Menunggu Review</option>
                          <option value="disetujui">Disetujui</option>
                          <option value="revisi">Perlu Revisi</option>
                          <option value="berjalan">Berjalan</option>
                          <option value="selesai">Selesai</option>
                          <option value="dibatalkan">Dibatalkan</option>
                        </select>
                      </label>
                      <label>
                        <span>Tahun Rencana</span>
                        <select
                          value={model.historyFilters.year}
                          onChange={(event) => {
                            model.setHistoryFilters((filters) => ({ ...filters, year: event.target.value }));
                            model.setHistoryPage(1);
                          }}
                        >
                          <option value="all">Semua Tahun Rencana</option>
                          {model.historyYearOptions.map((year) => <option key={year} value={year}>{year}</option>)}
                        </select>
                      </label>
                      <label>
                        <span>Dibuat dari</span>
                        <input
                          type="date"
                          value={model.historyFilters.dateFrom}
                          onChange={(event) => {
                            model.setHistoryFilters((filters) => ({ ...filters, dateFrom: event.target.value }));
                            model.setHistoryPage(1);
                          }}
                        />
                      </label>
                      <label>
                        <span>Dibuat sampai</span>
                        <input
                          type="date"
                          value={model.historyFilters.dateTo}
                          onChange={(event) => {
                            model.setHistoryFilters((filters) => ({ ...filters, dateTo: event.target.value }));
                            model.setHistoryPage(1);
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        className="planner-history-reset"
                        onClick={() => {
                          model.setHistoryFilters({
                            query: "",
                            status: "all",
                            year: "all",
                            dateFrom: "",
                            dateTo: "",
                          });
                          model.setHistoryPage(1);
                        }}
                      >
                        <RotateCcw size={14} /> Reset Filter
                      </button>
                    </div>

                    <section className="planner-history-table-panel">
                      <div className="planner-history-table-heading">
                        <div>
                          <h2>Arsip Pengajuan</h2>
                          <p>Daftar rencana beserta rekam status yang tercatat di SIMON.</p>
                        </div>
                        <span>{formatCount(model.filteredHistoryPlans.length)} rencana</span>
                      </div>
                      <div className="planner-history-table-wrap">
                        <table className="planner-history-table">
                          <thead>
                            <tr>
                              <th>No.</th>
                              <th>Nomor Rencana</th>
                              <th>Judul Rencana</th>
                              <th>Tanggal Dibuat</th>
                              <th>Tanggal Dikirim ke Supervisor</th>
                              <th>Tanggal Persetujuan</th>
                              <th>Supervisor</th>
                              <th>Status Terakhir</th>
                              <th>Aksi</th>
                            </tr>
                          </thead>
                          <tbody>
                            {model.loading ? (
                              <tr><td colSpan="9" className="planner-empty">Memuat riwayat rencana...</td></tr>
                            ) : model.filteredHistoryPlans.length === 0 ? (
                              <tr>
                                <td colSpan="9" className="planner-empty planner-history-empty">
                                  {model.dashboard.plans.length === 0
                                    ? "Belum ada riwayat rencana."
                                    : "Tidak ada riwayat yang sesuai dengan filter."}
                                </td>
                              </tr>
                            ) : model.paginatedHistoryPlans.map((plan, index) => (
                              <tr key={plan.id}>
                                <td>{model.historyRangeStart + index}</td>
                                <td className="history-plan-number">{plan.nomor_rencana || "—"}</td>
                                <td className="history-plan-title"><strong>{plan.judul}</strong></td>
                                <td>{formatDate(plan.created_at)}</td>
                                <td>{formatDate(plan.tgl_dikirim_supervisor)}</td>
                                <td>{formatDate(plan.tgl_persetujuan)}</td>
                                <td>{plan.supervisor_nama || "—"}</td>
                                <td><span className={`planner-status status-${plan.status}`}>{statusLabel(plan.status)}</span></td>
                                <td>
                                  <button
                                    type="button"
                                    className="planner-history-detail-button"
                                    onClick={() => model.openHistoryDetails(plan)}
                                  >
                                    <Eye size={14} /> Detail
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {!model.loading && model.filteredHistoryPlans.length > 0 && (
                        <div className="planner-history-pagination">
                          <span>Menampilkan {formatCount(model.historyRangeStart)}–{formatCount(model.historyRangeEnd)} dari {formatCount(model.filteredHistoryPlans.length)} data</span>
                          <div>
                            <button type="button" onClick={() => model.setHistoryPage(model.currentHistoryPage - 1)} disabled={model.currentHistoryPage <= 1} aria-label="Halaman sebelumnya">
                              <ChevronLeft size={15} />
                            </button>
                            <strong>{model.currentHistoryPage}</strong>
                            <button type="button" onClick={() => model.setHistoryPage(model.currentHistoryPage + 1)} disabled={model.currentHistoryPage >= model.historyPageCount} aria-label="Halaman berikutnya">
                              <ChevronRight size={15} />
                            </button>
                          </div>
                        </div>
                      )}
                    </section>
                  </section>
                ) : (
                <>
                <div className="planner-plan-page-heading">
                  <div className="planner-plan-page-title">
                    <div className="planner-plan-page-icon"><ClipboardList size={23} /></div>
                    <div>
                      <h1>Rencana Pekerjaan</h1>
                      <p>Susun rencana pekerjaan, kirim untuk ditinjau, dan pantau statusnya.</p>
                    </div>
                  </div>
                </div>

                <section className="planner-plan-stats" aria-label="Ringkasan rencana pekerjaan">
                  <article className="planner-plan-stat">
                    <span className="plan-stat-icon plan-stat-total"><ClipboardList size={19} /></span>
                    <div><span>Total Rencana</span><strong>{model.loading ? "—" : formatCount(model.summary.total_rencana)}</strong><small>Seluruh rencana pekerjaan</small></div>
                  </article>
                  <article className="planner-plan-stat">
                    <span className="plan-stat-icon plan-stat-draft"><CalendarDays size={19} /></span>
                    <div><span>Rencana Draft</span><strong>{model.loading ? "—" : formatCount(model.summary.rencana_draft)}</strong><small>Perlu ditindaklanjuti</small></div>
                  </article>
                  <article className="planner-plan-stat">
                    <span className="plan-stat-icon plan-stat-approved"><ClipboardCheck size={19} /></span>
                    <div><span>Rencana Disetujui</span><strong>{model.loading ? "—" : formatCount(model.summary.rencana_disetujui)}</strong><small>Siap menjadi acuan pekerjaan</small></div>
                  </article>
                  <article className="planner-plan-stat">
                    <span className="plan-stat-icon plan-stat-complete"><CalendarRange size={19} /></span>
                    <div><span>Rencana Selesai</span><strong>{model.loading ? "—" : formatCount(model.summary.rencana_selesai)}</strong><small>Telah diselesaikan</small></div>
                  </article>
                </section>

                <div className="planner-plan-filters">
                  <label className="planner-plan-search">
                    <Search size={15} />
                    <input
                      type="search"
                      value={model.planQuery}
                      onChange={(event) => {
                        model.setPlanQuery(event.target.value);
                        model.setPlanPage(1);
                      }}
                      placeholder="Cari rencana, judul, PIC, atau nomor..."
                      aria-label="Cari rencana, judul, PIC, atau nomor"
                    />
                  </label>
                  <label>
                    <span>Jenis</span>
                    <select
                      value={model.planFilterDraft.workType}
                      onChange={(event) => model.setPlanFilterDraft((filters) => ({ ...filters, workType: event.target.value }))}
                    >
                      <option value="all">Semua Jenis</option>
                      {(model.dashboard.options.jenisPekerjaanFilter || model.dashboard.options.jenisPekerjaan).map((type) => (
                        <option key={type.id} value={String(type.id)}>
                          {type.nama}{Number(type.aktif) === 0 ? " (legacy)" : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>Prioritas</span>
                    <select
                      value={model.planFilterDraft.priority}
                      onChange={(event) => model.setPlanFilterDraft((filters) => ({ ...filters, priority: event.target.value }))}
                    >
                      <option value="all">Semua Prioritas</option>
                      {model.dashboard.options.prioritas.map((priority) => (
                        <option key={priority.id} value={String(priority.id)}>{priority.nama}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>Fungsi</span>
                    <select
                      value={model.planFilterDraft.function}
                      onChange={(event) => model.setPlanFilterDraft((filters) => ({ ...filters, function: event.target.value }))}
                    >
                      <option value="all">Semua Fungsi</option>
                      {model.dashboard.options.fungsi.map((func) => (
                        <option key={func.id} value={String(func.id)}>{func.nama}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span>Status</span>
                    <select
                      value={model.planFilterDraft.status}
                      onChange={(event) => model.setPlanFilterDraft((filters) => ({ ...filters, status: event.target.value }))}
                    >
                      <option value="all">Semua Status</option>
                      <option value="draft">Draft</option>
                      <option value="menunggu_review">Menunggu Review</option>
                      <option value="revisi">Revisi</option>
                      <option value="disetujui">Disetujui</option>
                      <option value="berjalan">Berjalan</option>
                      <option value="selesai">Selesai</option>
                      <option value="dibatalkan">Dibatalkan</option>
                      <option value="history">Riwayat</option>
                    </select>
                  </label>
                  <label>
                    <span>Tahun Rencana</span>
                    <select
                      value={model.planFilterDraft.year}
                      onChange={(event) => model.setPlanFilterDraft((filters) => ({ ...filters, year: event.target.value }))}
                    >
                      <option value="all">Semua Tahun Rencana</option>
                      {model.planYearOptions.map((year) => <option key={year} value={year}>{year}</option>)}
                    </select>
                  </label>
                  <button
                    type="button"
                    className="planner-plan-filter-button"
                    onClick={() => {
                      model.setPlanFilters({ ...planFilterDraft });
                      model.setPlanPage(1);
                    }}
                  >
                    <Search size={14} /> Filter
                  </button>
                  <button
                    type="button"
                    className="planner-plan-filter-button"
                    onClick={() => {
                      model.setPlanQuery("");
                      model.setPlanFilters({ ...model.DEFAULT_PLAN_FILTERS });
                      model.setPlanFilterDraft({ ...model.DEFAULT_PLAN_FILTERS });
                      model.setPlanPage(1);
                    }}
                  >
                    <RotateCcw size={14} /> Reset Filter
                  </button>
                  <button
                    type="button"
                    className="planner-plan-create-button"
                    onClick={model.openCreate}
                  >
                    <Plus size={15} /> Buat Rencana
                  </button>
                </div>

                <section className="planner-panel planner-plan-panel" id="plans">
                  <div className="planner-plan-table-wrap">
                    <table className="planner-plan-table">
                      <thead>
                        <tr>
                          <th>No</th>
                          <th>Prioritas</th>
                          <th>Rencana</th>
                          <th>Jenis</th>
                          <th>Fungsi</th>
                          <th>Judul</th>
                          <th>Dasar Permintaan</th>
                          <th>Tgl Rencana Mulai</th>
                          <th>Durasi (hari kalender)</th>
                          <th>Tgl Rencana Selesai</th>
                          <th>Tanggal Mulai Draft</th>
                          <th>Durasi (hari kalender) 2</th>
                          <th>Released VP IT</th>
                          <th>Tanggal Masuk BOD</th>
                          <th>Tgl Rilis</th>
                          <th>Nomor</th>
                          <th>Cek Progres</th>
                          <th>Batal</th>
                          <th>PIC</th>
                          <th>Aksi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {model.loading ? (
                          <tr><td colSpan="20" className="planner-empty">Memuat rencana pekerjaan...</td></tr>
                        ) : model.filteredPlans.length === 0 ? (
                          <tr>
                            <td colSpan="20" className="planner-empty">
                              {model.dashboard.plans.length === 0
                                ? "Belum ada rencana pekerjaan."
                                : "Tidak ada rencana yang sesuai dengan pencarian dan filter."}
                            </td>
                          </tr>
                        ) : model.paginatedPlans.map((plan, index) => {
                          const initialPic = model.dashboard.options.staff.find((staff) => String(staff.id) === String(plan.pic_awal_id));
                          return (
                            <tr key={plan.id}>
                              <td>{model.planRangeStart + index}</td>
                              <td><span className={`planner-plan-priority priority-${String(plan.prioritas || "").toLowerCase()}`}>{plan.prioritas || "—"}</span></td>
                              <td>{plan.rencana || enumLabel(plan.tipe_rencana)}</td>
                              <td>{plan.jenis_pekerjaan || "—"}</td>
                              <td>{plan.fungsi || "—"}</td>
                              <td><strong>{plan.judul}</strong></td>
                              <td className="planner-plan-request">{plan.dasar_permintaan || "—"}</td>
                              <td>{formatTableDate(plan.tgl_rencana_mulai)}</td>
                              <td>{formatCount(plan.durasi_hari)}</td>
                              <td>{formatTableDate(plan.tgl_rencana_selesai)}</td>
                              <td>{formatTableDate(plan.tgl_mulai_draft)}</td>
                              <td>{plan.tgl_mulai_draft && plan.tgl_released_vp_it
                                ? calendarDayDuration(plan.tgl_mulai_draft, plan.tgl_released_vp_it)
                                : "—"}</td>
                              <td>{formatTableDate(plan.tgl_released_vp_it)}</td>
                              <td>{formatTableDate(plan.tgl_masuk_bod)}</td>
                              <td>{formatTableDate(plan.tgl_rilis)}</td>
                              <td>{plan.nomor_rencana || "—"}</td>
                              <td>
                                {Number(plan.jumlah_pekerjaan) > 0 ? (
                                  <span className="planner-plan-progress" title={`${formatCount(plan.jumlah_pekerjaan)} pekerjaan terkait`}>
                                    {formatCount(plan.rata_progres)}%
                                  </span>
                                ) : "—"}
                              </td>
                              <td>
                                {plan.status === "dibatalkan"
                                  ? <span className="planner-status status-dibatalkan" title={plan.alasan_batal || "Dibatalkan"}>Dibatalkan</span>
                                  : "—"}
                              </td>
                              <td>{plan.pic_awal_nama || initialPic?.nama || plan.pic_nama || "—"}</td>
                              <td>
                                <div className="planner-plan-actions">
                                  <button type="button" onClick={() => model.openPlanDetails(plan)} aria-label={`Lihat detail ${plan.judul}`} title="Detail"><Eye size={14} /><span>Detail</span></button>
                                  {["draft", "revisi"].includes(plan.status) && (
                                    <button
                                      type="button"
                                      onClick={() => model.submitPlanToSupervisor(plan)}
                                      disabled={model.submittingPlanId === String(plan.id)}
                                      aria-label={`Kirim ${plan.judul} kepada Supervisor`}
                                      title={model.submittingPlanId === String(plan.id) ? "Mengirim..." : "Kirim ke Supervisor"}
                                    >
                                      <Send size={14} /><span>Kirim ke Supervisor</span>
                                    </button>
                                  )}
                                  <button type="button" onClick={() => model.openEdit(plan)} disabled={model.saving || Boolean(model.deleting) || !["draft", "revisi"].includes(plan.status)} aria-label={`Ubah ${plan.judul}`} title="Edit"><Pencil size={14} /><span>Edit</span></button>
                                  {["draft", "revisi"].includes(plan.status) && (
                                    <button type="button" className="danger" onClick={() => model.requestPlanCancellation(plan)} disabled={Boolean(model.cancellingPlanId)} aria-label={`Batalkan ${plan.judul}`} title="Batalkan"><X size={14} /><span>Batal</span></button>
                                  )}
                                  <button type="button" className="danger" onClick={() => model.deletePlannerItem(plan)} disabled={model.saving || Boolean(model.deleting) || !["draft", "revisi"].includes(plan.status)} aria-label={`Hapus ${plan.judul}`} title="Hapus"><Trash2 size={14} /><span>Hapus</span></button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {!model.loading && model.filteredPlans.length > 0 && (
                    <div className="planner-plan-pagination">
                      <span>Menampilkan {formatCount(model.planRangeStart)}–{formatCount(model.planRangeEnd)} dari {formatCount(model.filteredPlans.length)} data</span>
                      <div>
                        <button type="button" onClick={() => model.setPlanPage(model.currentPlanPage - 1)} disabled={model.currentPlanPage <= 1} aria-label="Halaman sebelumnya">
                          <ChevronLeft size={15} />
                        </button>
                        {model.planPageNumbers.map((pageNumber) => (
                          <button
                            type="button"
                            className={model.currentPlanPage === pageNumber ? "active" : ""}
                            key={pageNumber}
                            onClick={() => model.setPlanPage(pageNumber)}
                            aria-label={`Halaman ${pageNumber}`}
                          >
                            {pageNumber}
                          </button>
                        ))}
                        <button type="button" onClick={() => model.setPlanPage(model.currentPlanPage + 1)} disabled={model.currentPlanPage >= model.planPageCount} aria-label="Halaman berikutnya">
                          <ChevronRight size={15} />
                        </button>
                        <span className="planner-plan-page-size">6 / halaman</span>
                      </div>
                    </div>
                  )}
                </section>

                <div className="planner-plan-insight-grid">
                  <section className="planner-panel planner-plan-recent">
                    <div className="planner-panel-heading">
                      <div><h2>Rencana Terbaru</h2><p>Rencana terakhir yang diperbarui</p></div>
                      <button
                        type="button"
                        className="planner-text-link"
                        onClick={() => {
                          model.setPlanFilters({ ...model.DEFAULT_PLAN_FILTERS });
                          model.setPlanFilterDraft({ ...model.DEFAULT_PLAN_FILTERS });
                          model.setPlanQuery("");
                          model.setPlanPage(1);
                        }}
                      >
                        Lihat Semua Rencana <ChevronRight size={14} />
                      </button>
                    </div>
                    <div className="planner-plan-recent-list">
                      {model.loading ? (
                        <div className="planner-empty">Memuat rencana terbaru...</div>
                      ) : model.recentPlans.length === 0 ? (
                        <div className="planner-empty">Belum ada rencana terbaru.</div>
                      ) : model.recentPlans.slice(0, 3).map((plan) => (
                        <button type="button" className="planner-plan-recent-item" key={plan.id} onClick={() => model.openPlanDetails(plan)}>
                          <span className="planner-plan-recent-date">{formatDate(plan.tgl_rencana_mulai)}</span>
                          <span className="planner-plan-recent-copy">
                            <strong>{plan.judul}</strong>
                            <small>{plan.rencana || "Rencana mandiri"}</small>
                          </span>
                          <span className={`planner-status status-${plan.status}`}>{statusLabel(plan.status)}</span>
                        </button>
                      ))}
                    </div>
                  </section>

                  <section className="planner-panel planner-plan-detail-summary">
                    <div className="planner-panel-heading">
                      <div><h2>Detail Rencana</h2><p>Komposisi status dan rekomendasi</p></div>
                      <button type="button" className="planner-text-link" onClick={() => model.goToSection("evaluation")}>
                        Lihat Evaluasi <ChevronRight size={14} />
                      </button>
                    </div>
                    <div className="planner-plan-summary-content">
                      <div className="planner-plan-donut" role="img" aria-label={`Jumlah rencana berdasarkan status: ${model.planStatusTotal}`} style={{ background: model.planStatusDonut }}>
                        <div><strong>{formatCount(model.planStatusTotal)}</strong><span>Total</span></div>
                      </div>
                      <ul className="planner-plan-status-legend">
                        {model.planStatusCounts.map((status) => (
                          <li key={status.key}>
                            <span><i style={{ background: status.color }} />{status.label}</span>
                            <strong>{formatCount(status.count)}</strong>
                          </li>
                        ))}
                      </ul>
                      <article className="planner-plan-recommendation">
                        <h3><Lightbulb size={15} /> Rekomendasi</h3>
                        <p>
                          {model.dashboard.evaluation.summary?.rekomendasi_perencanaan
                            || model.dashboard.evaluation.latest?.rekomendasi
                            || "Belum ada rekomendasi evaluasi untuk rencana yang Anda kelola."}
                        </p>
                      </article>
                    </div>
                  </section>
                </div>
                </>
                )}
              </>
            
    </div>
  );
}
