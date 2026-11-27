import { useState } from "react";
import { FileArchive, History } from "lucide-react";
import LampiranTab from "./components/LampiranTab";
import RiwayatStatusTab from "./components/RiwayatStatusTab";
import "./LampiranRiwayat.css";

export default function LampiranRiwayat({ token }) {
  const [activeTab, setActiveTab] = useState("attachments");

  return (
    <section className="audit-page">
      <header className="audit-page-heading">
        <div>
          <span className="audit-eyebrow">Dokumentasi & audit pekerjaan</span>
          <h2>Lampiran &amp; Riwayat</h2>
          <p>Telusuri dokumen pendukung dan catatan perubahan status pekerjaan.</p>
        </div>
      </header>

      <div className="audit-tabs" role="tablist" aria-label="Lampiran dan riwayat">
        <button
          type="button"
          role="tab"
          id="audit-tab-attachments"
          aria-controls="audit-panel-attachments"
          aria-selected={activeTab === "attachments"}
          className={activeTab === "attachments" ? "is-active" : ""}
          onClick={() => setActiveTab("attachments")}
        >
          <FileArchive size={17} />
          Lampiran
        </button>
        <button
          type="button"
          role="tab"
          id="audit-tab-history"
          aria-controls="audit-panel-history"
          aria-selected={activeTab === "history"}
          className={activeTab === "history" ? "is-active" : ""}
          onClick={() => setActiveTab("history")}
        >
          <History size={17} />
          Riwayat Status
        </button>
      </div>

      <div
        id={`audit-panel-${activeTab === "attachments" ? "attachments" : "history"}`}
        role="tabpanel"
        aria-labelledby={activeTab === "attachments" ? "audit-tab-attachments" : "audit-tab-history"}
        className="audit-tab-panel"
      >
        {activeTab === "attachments"
          ? <LampiranTab token={token} />
          : <RiwayatStatusTab token={token} />}
      </div>
    </section>
  );
}
