import { ArrowLeft, ClipboardList } from "lucide-react";
import usePlannerWorkspace from "../components/usePlannerWorkspace";
import "./BuatRencana.css";

export default function BuatRencana() {
  const model = usePlannerWorkspace();

  return (
    <div className="planner-module-view planner-module-create-plan">
      <header className="planner-create-plan-heading">
        <button
          type="button"
          className="planner-create-plan-back"
          onClick={model.closeEditor}
          disabled={model.saving}
        >
          <ArrowLeft size={16} /> Kembali ke Rencana
        </button>
        <div className="planner-create-plan-title">
          <span className="planner-create-plan-icon"><ClipboardList size={22} /></span>
          <div>
            <span className="planner-create-plan-eyebrow">MODUL RENCANA PEKERJAAN</span>
            <h1>Tambah Rencana Pekerjaan</h1>
            <p>Lengkapi informasi dan jadwal perencanaan sebelum menyimpan sebagai draft.</p>
          </div>
        </div>
      </header>

      <section className="planner-panel planner-create-plan-panel">
        <div className="planner-create-plan-section-heading">
          <h2>Informasi Rencana</h2>
          <p>Kolom bertanda <b>*</b> wajib diisi.</p>
        </div>
        <form className="planner-form planner-create-plan-form" onSubmit={model.savePlannerItem}>
          <div className="planner-plan-form-sections">
            {model.planFieldGroups.map((group) => (
              <fieldset className="planner-plan-form-section" key={group.title}>
                <legend>{group.title}</legend>
                <div className="planner-plan-form-grid">
                  {group.fields.map((name) => {
                    const field = model.planFields.find((item) => item.name === name);
                    return field ? model.renderEditorField(field) : null;
                  })}
                </div>
              </fieldset>
            ))}
          </div>
          {model.error && <div className="planner-form-error wide" role="alert">{model.error}</div>}
          <div className="planner-form-actions planner-create-plan-actions wide">
            <button type="button" onClick={model.closeEditor} disabled={model.saving}>
              Batal
            </button>
            <button type="submit" disabled={model.saving}>
              {model.saving ? "Menyimpan..." : "Simpan Draft"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
