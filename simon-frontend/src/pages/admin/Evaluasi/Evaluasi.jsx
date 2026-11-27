import { useState } from "react";
import { ClipboardCheck, Eye } from "lucide-react";
import PenugasanEvaluatorTab from "../../../components/admin/evaluasi/PenugasanEvaluatorTab";
import HasilEvaluasiTab from "../../../components/admin/evaluasi/HasilEvaluasiTab";
import "./Evaluasi.css";

export default function Evaluasi({ token }) {
  const [activeTab, setActiveTab] = useState("assignments");

  return (
    <section className="admin-evaluation-page">
      <div className="admin-evaluation-tabs" role="tablist" aria-label="Modul Evaluasi">
        <button
          type="button"
          role="tab"
          id="admin-evaluation-tab-assignments"
          aria-controls="admin-evaluation-panel-assignments"
          aria-selected={activeTab === "assignments"}
          className={activeTab === "assignments" ? "is-active" : ""}
          onClick={() => setActiveTab("assignments")}
        >
          <ClipboardCheck size={17} />
          Penugasan Evaluator
        </button>
        <button
          type="button"
          role="tab"
          id="admin-evaluation-tab-results"
          aria-controls="admin-evaluation-panel-results"
          aria-selected={activeTab === "results"}
          className={activeTab === "results" ? "is-active" : ""}
          onClick={() => setActiveTab("results")}
        >
          <Eye size={17} />
          Hasil Evaluasi
        </button>
      </div>

      <div
        id="admin-evaluation-panel-assignments"
        role="tabpanel"
        tabIndex={0}
        aria-labelledby="admin-evaluation-tab-assignments"
        hidden={activeTab !== "assignments"}
      >
        {activeTab === "assignments" && <PenugasanEvaluatorTab token={token} />}
      </div>
      <div
        id="admin-evaluation-panel-results"
        role="tabpanel"
        tabIndex={0}
        aria-labelledby="admin-evaluation-tab-results"
        hidden={activeTab !== "results"}
      >
        {activeTab === "results" && <HasilEvaluasiTab token={token} />}
      </div>
    </section>
  );
}
