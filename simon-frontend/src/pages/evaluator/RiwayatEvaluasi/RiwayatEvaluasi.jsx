import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  MessageSquareText,
  RefreshCw,
  Star,
} from "lucide-react";
import { fetchEvaluatorHistory } from "../../../services/evaluator/evaluatorApi";
import { formatEvaluatorCount } from "../../../utils/evaluator/evaluatorFormatters";
import RiwayatEvaluasiTable from "../../../components/evaluator/RiwayatEvaluasiTable";
import DetailRiwayatEvaluasi from "../../../components/evaluator/DetailRiwayatEvaluasi";
import "./RiwayatEvaluasi.css";

const EMPTY_RESULT = {
  summary: {
    total_evaluasi: 0,
    evaluasi_selesai: 0,
    rata_rata_nilai: 0,
    rekomendasi_perbaikan: 0,
  },
  rows: [],
  total: 0,
  pagination: { page: 1, pageSize: 10, totalPages: 1 },
  filters: { staff: [], statuses: [{ value: "selesai", label: "Selesai" }] },
};

const INITIAL_FILTERS = {
  search: "",
  status: "all",
  staffId: "",
  dateFrom: "",
  dateTo: "",
};

const SUMMARY_CARDS = [
  { key: "total_evaluasi", title: "Total Evaluasi", icon: ClipboardList, tone: "blue" },
  { key: "evaluasi_selesai", title: "Evaluasi Selesai", icon: CheckCircle2, tone: "green" },
  { key: "rata_rata_nilai", title: "Rata-rata Nilai", icon: Star, tone: "indigo", decimal: true },
  { key: "rekomendasi_perbaikan", title: "Rekomendasi Perbaikan", icon: MessageSquareText, tone: "amber" },
];

export default function RiwayatEvaluasi({ token }) {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [result, setResult] = useState(EMPTY_RESULT);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedEvaluation, setSelectedEvaluation] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const data = await fetchEvaluatorHistory(token, {
          ...filters,
          page,
          pageSize,
        }, controller.signal);
        if (!controller.signal.aborted) {
          setResult(data);
          setError("");
        }
      } catch (requestError) {
        if (!controller.signal.aborted) {
          setResult(EMPTY_RESULT);
          setError(requestError instanceof TypeError
            ? "Tidak dapat terhubung ke backend. Pastikan server berjalan."
            : requestError.message || "Gagal memuat riwayat evaluasi.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, filters.search ? 250 : 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [filters, page, pageSize, refreshKey, token]);

  function updateFilter(name, value) {
    setLoading(true);
    setError("");
    setPage(1);
    setFilters((current) => ({ ...current, [name]: value }));
  }

  function resetFilters() {
    setLoading(true);
    setError("");
    setPage(1);
    setFilters(INITIAL_FILTERS);
  }

  function updatePage(nextPage) {
    setLoading(true);
    setError("");
    setPage(nextPage);
  }

  function updatePageSize(nextPageSize) {
    setLoading(true);
    setError("");
    setPage(1);
    setPageSize(nextPageSize);
  }

  function reload() {
    setLoading(true);
    setError("");
    setRefreshKey((current) => current + 1);
  }

  return (
    <section className="evaluator-history-page" aria-labelledby="evaluator-history-heading">
      

      <section className="evaluator-history-summary" aria-label="Ringkasan evaluasi Anda">
        {SUMMARY_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <article className="evaluator-history-summary-card" key={card.key}>
              <span className={`evaluator-history-summary-icon is-${card.tone}`}><Icon size={18} /></span>
              <div>
                <span>{card.title}</span>
                <strong>
                  {error || (loading && result.summary.total_evaluasi === 0)
                    ? "—"
                    : formatEvaluatorCount(result.summary[card.key], card.decimal)}
                </strong>
              </div>
            </article>
          );
        })}
      </section>

      <RiwayatEvaluasiTable
        rows={result.rows}
        total={result.total}
        filters={filters}
        filterOptions={result.filters}
        pagination={result.pagination}
        pageSize={pageSize}
        loading={loading}
        error={error}
        onFilter={updateFilter}
        onReset={resetFilters}
        onPage={updatePage}
        onPageSize={updatePageSize}
        onReload={reload}
        onViewDetail={setSelectedEvaluation}
      />

      {selectedEvaluation && (
        <DetailRiwayatEvaluasi
          token={token}
          evaluation={selectedEvaluation}
          onClose={() => setSelectedEvaluation(null)}
        />
      )}
    </section>
  );
}
