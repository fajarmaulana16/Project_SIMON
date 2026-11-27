import { useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Eye,
  MessageSquareText,
  Search,
  X,
} from "lucide-react";
import usePlannerWorkspace from "../components/usePlannerWorkspace";
import { fetchPlannerEvaluationDetail } from "../../../services/plannerApi";
import { formatCount, formatDate } from "../../../utils/plannerFormatters";
import "./EvaluasiRekomendasi.css";

const PAGE_SIZE = 8;
const INITIAL_FILTERS = {
  year: "all",
  minimumScore: "",
  maximumScore: "",
  workType: "all",
};

function formatScore(value) {
  if (value === null || value === undefined || value === "") return "—";
  return Number(value).toLocaleString("id-ID", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

function evaluationYear(item) {
  const year = String(item.tgl_evaluasi || "").slice(0, 4);
  return /^\d{4}$/.test(year) ? year : "";
}

function evaluationPlanLabel(item) {
  return item.nama_rencana
    || (item.rencana_id ? `Rencana #${item.rencana_id}` : "Tidak terkait rencana");
}

export default function EvaluasiRekomendasi() {
  const model = usePlannerWorkspace();
  const results = model.dashboard.evaluation.results;
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState({ ...INITIAL_FILTERS });
  const [page, setPage] = useState(1);
  const [selectedEvaluation, setSelectedEvaluation] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  const yearOptions = useMemo(() => [...new Set(
    results.map(evaluationYear).filter(Boolean)
  )].sort((first, second) => Number(second) - Number(first)), [results]);
  const typeOptions = useMemo(() => [...new Map(
    results
      .filter((item) => item.jenis_id && item.jenis_pekerjaan)
      .map((item) => [String(item.jenis_id), item.jenis_pekerjaan])
  )].map(([id, name]) => ({ id, name }))
    .sort((first, second) => first.name.localeCompare(second.name, "id")), [results]);

  const minimumScore = filters.minimumScore === "" ? null : Number(filters.minimumScore);
  const maximumScore = filters.maximumScore === "" ? null : Number(filters.maximumScore);
  const invalidScoreRange = (minimumScore !== null
      && (!Number.isFinite(minimumScore) || minimumScore < 0 || minimumScore > 100))
    || (maximumScore !== null
      && (!Number.isFinite(maximumScore) || maximumScore < 0 || maximumScore > 100))
    || (minimumScore !== null && maximumScore !== null && minimumScore > maximumScore);

  const filteredResults = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("id");
    if (invalidScoreRange) return [];
    return results.filter((item) => {
      const score = Number(item.skor_akhir);
      return (filters.year === "all" || evaluationYear(item) === filters.year)
        && (minimumScore === null || score >= minimumScore)
        && (maximumScore === null || score <= maximumScore)
        && (filters.workType === "all" || String(item.jenis_id) === filters.workType)
        && (!normalizedQuery || [
          item.nama_pekerjaan,
          item.staff_nama,
          item.nama_rencana,
        ].some((value) => String(value || "").toLocaleLowerCase("id").includes(normalizedQuery)));
    });
  }, [filters, invalidScoreRange, maximumScore, minimumScore, query, results]);

  const pageCount = Math.max(1, Math.ceil(filteredResults.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const rangeStart = filteredResults.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0;
  const rangeEnd = Math.min(currentPage * PAGE_SIZE, filteredResults.length);
  const paginatedResults = filteredResults.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );
  const evaluationCount = Number(model.dashboard.evaluation.jumlah_dievaluasi) || 0;
  const recommendationCount = Number(model.dashboard.evaluation.jumlah_rekomendasi) || 0;

  function updateFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  }

  function resetFilters() {
    setQuery("");
    setFilters({ ...INITIAL_FILTERS });
    setPage(1);
  }

  async function openDetail(item) {
    setSelectedEvaluation(item);
    setDetail(null);
    setDetailError("");
    setDetailLoading(true);
    try {
      setDetail(await fetchPlannerEvaluationDetail(model.session?.token, item.id));
    } catch (requestError) {
      setDetailError(
        requestError instanceof TypeError
          ? "Tidak dapat terhubung ke backend."
          : requestError.message || "Gagal memuat detail hasil evaluasi."
      );
    } finally {
      setDetailLoading(false);
    }
  }

  function closeDetail() {
    setSelectedEvaluation(null);
    setDetail(null);
    setDetailError("");
  }

  return (
    <div className="planner-module-view planner-module-evaluation">
      <section className="planner-panel planner-evaluation-panel" id="evaluation">
        <div className="planner-panel-heading">
          <div>
            <h2>Evaluasi &amp; Rekomendasi</h2>
            <p>Lihat hasil penilaian pekerjaan yang tersimpan untuk divisi Anda.</p>
          </div>
          <ClipboardCheck size={19} />
        </div>

        <div className="planner-evaluation-metrics">
          <article>
            <span className="evaluation-metric-icon evaluation-metric-score"><ClipboardCheck size={18} /></span>
            <div>
              <span>Rata-rata Nilai Evaluasi</span>
              <strong>
                {model.loading || !evaluationCount
                  ? "—"
                  : `${formatScore(model.dashboard.evaluation.rata_rata)} / 100`}
              </strong>
              <small>Rata-rata hasil evaluasi terbaru tiap pekerjaan</small>
            </div>
          </article>
          <article>
            <span className="evaluation-metric-icon evaluation-metric-count"><ClipboardCheck size={18} /></span>
            <div>
              <span>Pekerjaan Dievaluasi</span>
              <strong>{model.loading ? "—" : formatCount(evaluationCount)}</strong>
              <small>Jumlah pekerjaan dengan hasil evaluasi tersimpan</small>
            </div>
          </article>
          <article>
            <span className="evaluation-metric-icon evaluation-metric-recommendation"><MessageSquareText size={18} /></span>
            <div>
              <span>Memiliki Rekomendasi</span>
              <strong>{model.loading ? "—" : formatCount(recommendationCount)}</strong>
              <small>Rekomendasi evaluasi yang tidak kosong</small>
            </div>
          </article>
        </div>

        <div className="planner-evaluation-filter-panel">
          <label className="planner-evaluation-search">
            <Search size={15} />
            <input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              placeholder="Cari pekerjaan, Staff, atau rencana..."
              aria-label="Cari judul pekerjaan, nama Staff, atau nama Rencana"
            />
          </label>
          <label>
            <span>Tahun Evaluasi</span>
            <select value={filters.year} onChange={(event) => updateFilter("year", event.target.value)}>
              <option value="all">Semua Tahun</option>
              {yearOptions.map((year) => <option key={year} value={year}>{year}</option>)}
            </select>
          </label>
          <label>
            <span>Jenis Pekerjaan</span>
            <select value={filters.workType} onChange={(event) => updateFilter("workType", event.target.value)}>
              <option value="all">Semua Jenis</option>
              {typeOptions.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Nilai minimum</span>
            <input
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={filters.minimumScore}
              onChange={(event) => updateFilter("minimumScore", event.target.value)}
              aria-label="Nilai minimum"
            />
          </label>
          <label>
            <span>Nilai maksimum</span>
            <input
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={filters.maximumScore}
              onChange={(event) => updateFilter("maximumScore", event.target.value)}
              aria-label="Nilai maksimum"
            />
          </label>
          <button type="button" className="planner-evaluation-reset" onClick={resetFilters}>
            Reset Filter
          </button>
        </div>

        <section className="planner-evaluation-results">
          <div className="planner-evaluation-results-heading">
            <div>
              <h3>Hasil Evaluasi Pekerjaan</h3>
              <p>Menampilkan hasil evaluasi terbaru untuk setiap pekerjaan.</p>
            </div>
            <span>{formatCount(filteredResults.length)} hasil</span>
          </div>
          {invalidScoreRange && (
            <p className="planner-evaluation-filter-error" role="alert">
              Rentang nilai harus berada pada 0–100 dan nilai minimum tidak boleh melebihi maksimum.
            </p>
          )}
          <div className="planner-evaluation-table-wrap">
            <table className="planner-evaluation-table">
              <thead>
                <tr>
                  <th>No.</th>
                  <th>Pekerjaan</th>
                  <th>Rencana</th>
                  <th>Staff</th>
                  <th>Tanggal Evaluasi</th>
                  <th>Nilai Akhir</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {model.loading ? (
                  <tr><td colSpan="7" className="planner-empty">Memuat hasil evaluasi...</td></tr>
                ) : model.error ? (
                  <tr><td colSpan="7" className="planner-empty">Hasil evaluasi tidak dapat dimuat. Periksa pesan kesalahan pada halaman.</td></tr>
                ) : !model.dashboard.evaluation.resultsAvailable ? (
                  <tr><td colSpan="7" className="planner-empty">API belum menyediakan daftar hasil evaluasi. Perbarui backend Planner untuk menampilkan data ini.</td></tr>
                ) : filteredResults.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="planner-empty planner-evaluation-empty">
                      {results.length === 0
                        ? "Belum ada hasil evaluasi pekerjaan di divisi Anda."
                        : "Tidak ada hasil evaluasi yang sesuai dengan pencarian atau filter."}
                    </td>
                  </tr>
                ) : paginatedResults.map((item, index) => (
                  <tr key={item.id}>
                    <td>{rangeStart + index}</td>
                    <td className="evaluation-work-title">{item.nama_pekerjaan || "—"}</td>
                    <td>{evaluationPlanLabel(item)}</td>
                    <td>{item.staff_nama || "—"}</td>
                    <td>{formatDate(item.tgl_evaluasi)}</td>
                    <td><span className="planner-evaluation-score">{formatScore(item.skor_akhir)}</span></td>
                    <td>
                      <button
                        type="button"
                        className="planner-evaluation-detail-button"
                        onClick={() => openDetail(item)}
                      >
                        <Eye size={14} /> Detail
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!model.loading && filteredResults.length > 0 && (
            <div className="planner-evaluation-pagination">
              <span>Menampilkan {formatCount(rangeStart)}–{formatCount(rangeEnd)} dari {formatCount(filteredResults.length)} hasil</span>
              <div>
                <button
                  type="button"
                  onClick={() => setPage(currentPage - 1)}
                  disabled={currentPage <= 1}
                  aria-label="Halaman sebelumnya"
                >
                  <ChevronLeft size={16} />
                </button>
                <strong>{currentPage} / {pageCount}</strong>
                <button
                  type="button"
                  onClick={() => setPage(currentPage + 1)}
                  disabled={currentPage >= pageCount}
                  aria-label="Halaman berikutnya"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </section>
        <p className="planner-readonly-note">Hasil evaluasi bersifat hanya-baca. Penilaian dan rekomendasi dikelola oleh Evaluator.</p>
      </section>

      {selectedEvaluation && (
        <div
          className="planner-modal-backdrop planner-evaluation-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDetail();
          }}
        >
          <section
            className="planner-modal planner-evaluation-detail-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="planner-evaluation-detail-title"
          >
            <div className="planner-modal-heading">
              <div>
                <span className="planner-evaluation-detail-eyebrow">HASIL EVALUASI</span>
                <h2 id="planner-evaluation-detail-title">
                  {detail?.evaluation?.nama_pekerjaan || selectedEvaluation.nama_pekerjaan}
                </h2>
                <p>{evaluationPlanLabel(detail?.evaluation || selectedEvaluation)}</p>
              </div>
              <button type="button" className="planner-modal-close" onClick={closeDetail} aria-label="Tutup detail evaluasi">
                <X size={18} />
              </button>
            </div>
            {detailLoading ? (
              <p className="planner-evaluation-detail-message">Memuat rincian evaluasi...</p>
            ) : detailError ? (
              <p className="planner-evaluation-detail-message is-error" role="alert">{detailError}</p>
            ) : detail && (
              <>
                <section className="planner-evaluation-detail-section">
                  <h3>Informasi Pekerjaan</h3>
                  <dl className="planner-evaluation-detail-grid">
                    <div><dt>Judul Pekerjaan</dt><dd>{detail.evaluation.nama_pekerjaan || "—"}</dd></div>
                    <div><dt>Rencana Asal</dt><dd>{evaluationPlanLabel(detail.evaluation)}</dd></div>
                    <div><dt>Staff Penanggung Jawab</dt><dd>{detail.evaluation.staff_nama || "—"}</dd></div>
                    <div><dt>Divisi</dt><dd>{detail.evaluation.divisi_nama || "—"}</dd></div>
                    <div><dt>Tanggal Mulai</dt><dd>{formatDate(detail.evaluation.tgl_mulai)}</dd></div>
                    <div><dt>Deadline</dt><dd>{formatDate(detail.evaluation.deadline)}</dd></div>
                    <div><dt>Tanggal Penyelesaian</dt><dd>{formatDate(detail.evaluation.tgl_selesai_aktual)}</dd></div>
                  </dl>
                </section>
                <section className="planner-evaluation-detail-section">
                  <h3>Informasi Evaluasi</h3>
                  <dl className="planner-evaluation-detail-grid">
                    <div><dt>Evaluator</dt><dd>{detail.evaluation.evaluator_nama || "—"}</dd></div>
                    <div><dt>Tanggal Evaluasi</dt><dd>{formatDate(detail.evaluation.tgl_evaluasi)}</dd></div>
                    <div><dt>Nilai Akhir</dt><dd>{formatScore(detail.evaluation.skor_akhir)} / 100</dd></div>
                    <div><dt>Evaluasi Ke</dt><dd>{formatCount(detail.evaluation.evaluasi_ke)}</dd></div>
                  </dl>
                </section>
                <section className="planner-evaluation-detail-section">
                  <h3>Rincian Penilaian</h3>
                  {detail.criteria.length === 0 ? (
                    <p className="planner-evaluation-detail-message">Rincian kriteria belum tersimpan untuk hasil evaluasi ini.</p>
                  ) : (
                    <>
                      <div className="planner-evaluation-criteria-table-wrap">
                        <table className="planner-evaluation-criteria-table">
                          <thead>
                            <tr><th>Kriteria</th><th>Nilai</th><th>Bobot saat ini</th><th>Catatan Penilaian</th></tr>
                          </thead>
                          <tbody>
                            {detail.criteria.map((criterion) => (
                              <tr key={criterion.nama}>
                                <td>
                                  <strong>{criterion.nama}</strong>
                                  {criterion.deskripsi && <small>{criterion.deskripsi}</small>}
                                </td>
                                <td>{formatScore(criterion.skor)}</td>
                                <td>{criterion.bobot === null ? "—" : `${formatScore(criterion.bobot)}%`}</td>
                                <td>{criterion.catatan || "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <p className="planner-evaluation-weight-note">
                        Bobot diambil dari master kriteria saat ini; bobot pada saat evaluasi tidak disimpan sebagai snapshot.
                      </p>
                    </>
                  )}
                </section>
                <section className="planner-evaluation-detail-section planner-evaluation-notes">
                  <h3>Catatan dan Rekomendasi</h3>
                  <article>
                    <h4>Catatan Evaluator</h4>
                    <p>{detail.evaluation.catatan || "Tidak ada catatan yang tersimpan."}</p>
                  </article>
                  <article>
                    <h4>Rekomendasi Perbaikan</h4>
                    <p>{detail.evaluation.rekomendasi || "Tidak ada rekomendasi yang tersimpan."}</p>
                  </article>
                </section>
              </>
            )}
            <div className="planner-form-actions planner-evaluation-detail-actions">
              <button type="button" onClick={closeDetail}>Tutup</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
