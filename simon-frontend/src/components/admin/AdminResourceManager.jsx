import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  BookOpenCheck,
  Briefcase,
  Building2,
  ChartColumn,
  CheckCircle2,
  ClipboardCheck,
  ChevronRight,
  CircleHelp,
  Eye,
  FileCog,
  FileText,
  Flag,
  Layers,
  ListOrdered,
  Network,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  Trash2,
  X,
} from "lucide-react";
import { calendarDayDuration } from "../../utils/plannerFormatters";
import useConfirm from "../../hooks/useConfirm";
import "./AdminResourceManager.css";

const API_URL =
  import.meta.env.VITE_API_URL || "http://localhost:3001/api";

const groups = {
  master: ["roles", "divisi", "fungsi", "jenis_pekerjaan", "prioritas", "tahapan", "kriteria_evaluasi", "media_permintaan"],
  planning: ["rencana_pekerjaan"],
  tasks: ["pekerjaan", "pekerjaan_tahapan"],
  progress: ["progres_log"],
  audit: ["lampiran", "pekerjaan_status_log"],
  evaluations: ["kriteria_evaluasi", "evaluasi_pekerjaan", "evaluasi_nilai"],
  notifications: ["notifikasi"],
  settings: ["pengaturan"],
};

const masterGroups = [
  {
    title: "Organisasi dan Pengguna",
    description: "Atur struktur organisasi dan referensi peran akses SIMON.",
    cards: [
      { resource: "roles", label: "Roles", description: "Peran dan deskripsi akses sistem.", icon: Shield, tone: "blue", unit: "role" },
      { resource: "divisi", label: "Divisi", description: "Unit kerja dan pembagian organisasi.", icon: Building2, tone: "indigo", unit: "divisi" },
    ],
  },
  {
    title: "Referensi Pekerjaan",
    description: "Kelola referensi yang digunakan saat merencanakan dan menjalankan pekerjaan.",
    cards: [
      { resource: "fungsi", label: "Fungsi", description: "Fungsi terkait rencana dan pekerjaan.", icon: Network, tone: "cyan", unit: "fungsi" },
      { resource: "jenis_pekerjaan", label: "Jenis", description: "Klasifikasi pekerjaan yang digunakan pada rencana dan pekerjaan.", icon: Briefcase, tone: "violet", unit: "jenis" },
      { resource: "prioritas", label: "Prioritas", description: "Tingkat prioritas pekerjaan.", icon: Flag, tone: "orange", unit: "tingkat" },
      { resource: "tahapan", label: "Tahapan", description: "Urutan tahapan pelaksanaan pekerjaan.", icon: ListOrdered, tone: "green", unit: "tahapan" },
    ],
  },
  {
    title: "Konfigurasi Sistem",
    description: "Konfigurasi yang memengaruhi evaluasi dan formulir permintaan.",
    cards: [
      { resource: "kriteria_evaluasi", label: "Kriteria Evaluasi", description: "Kriteria dan bobot penilaian.", icon: ChartColumn, tone: "blue", unit: "kriteria" },
      { resource: "media_permintaan", label: "Media Permintaan", description: "Pilihan tetap dari ENUM pada data rencana.", icon: FileText, tone: "slate", unit: "nilai ENUM", fixed: true },
    ],
  },
];

const masterCategoryCount = masterGroups.reduce(
  (total, group) => total + group.cards.length,
  0
);

const mediaResource = {
  label: "Media Permintaan",
  table: "rencana_pekerjaan.media_permintaan (ENUM)",
  key: "value",
  columns: ["value"],
  fields: [{ name: "value", label: "Nilai ENUM", type: "text" }],
  readOnly: true,
  createOnly: true,
  deletable: false,
};

const adminPlanFormGroups = [
  {
    title: "Informasi Perencanaan",
    fields: ["rencana", "prioritas_id", "jenis_id", "fungsi_id", "judul", "dasar_permintaan"],
  },
  {
    title: "Jadwal Perencanaan",
    fields: ["tgl_rencana_mulai", "tgl_rencana_selesai"],
  },
  {
    title: "Penanggung Jawab",
    fields: ["pengelola_id", "pic_awal_id"],
  },
];
const adminPlanVisibleFields = new Set(adminPlanFormGroups.flatMap((group) => group.fields));

function displayValue(value, field, lookups) {
  if (value === null || value === undefined || value === "") return "-";
  if (field?.type === "lookup") {
    const option = (lookups[field.lookup] || []).find(
      (item) => String(item.id) === String(value)
    );
    return option?.label || value;
  }
  if (field?.type === "boolean") return Number(value) === 1 ? "Aktif" : "Nonaktif";
  if (field?.type === "date" && /^\d{4}-\d{2}-\d{2}/.test(String(value))) {
    const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
    return date.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
  }
  if (field?.type === "datetime") {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    }
  }
  if (field?.name === "status") {
    return {
      draft: "Draft",
      aktif: "Aktif",
      menunggu_review: "Menunggu review",
      revisi: "Perlu revisi",
      disetujui: "Disetujui",
      berjalan: "Berjalan",
      selesai: "Selesai",
      dibatalkan: "Dibatalkan",
      arsip: "Arsip",
    }[value] || value;
  }
  if (field?.type === "select") {
    return String(value).replaceAll("_", " ");
  }
  if (typeof value === "string" && value.length > 100) {
    return `${value.slice(0, 97)}...`;
  }
  return String(value);
}

function initialForm(fields, row = null) {
  return Object.fromEntries(fields.map((field) => {
    const value = row ? row[field.name] : field.default;
    if (field.type === "boolean") return [field.name, Boolean(Number(value ?? field.default ?? 0))];
    if (field.type === "date" || field.type === "datetime") {
      return [field.name, value ? String(value).replace(" ", "T").slice(0, field.type === "date" ? 10 : 16) : ""];
    }
    return [field.name, value === null || value === undefined ? "" : String(value)];
  }));
}

function columnLabel(resource, column) {
  const fieldLabel = resource.fields.find((field) => field.name === column)?.label;
  const labels = {
    jumlah_pengguna: "Jumlah Pengguna",
    jumlah_rencana: "Jumlah Rencana",
    jumlah_pekerjaan: "Jumlah Pekerjaan",
    pengelola_nama: "Planner Penanggung Jawab",
    divisi_nama: "Divisi",
    prioritas_nama: "Prioritas",
    jenis_nama: "Jenis",
    fungsi_nama: "Fungsi",
    tahun_rencana: "Tahun Rencana",
    durasi_hari: "Durasi (Hari Kalender)",
    pic_nama: "PIC Awal (Staff)",
  };
  return fieldLabel || labels[column] || column.replaceAll("_", " ");
}

function humanizeStatus(value) {
  const labels = {
    draft: "Draft",
    menunggu_review: "Menunggu review",
    revisi: "Perlu revisi",
    disetujui: "Disetujui",
    berjalan: "Berjalan",
    selesai: "Selesai",
    dibatalkan: "Dibatalkan",
    belum_dimulai: "Belum dimulai",
    tertunda: "Tertunda",
    menunggu_evaluasi: "Menunggu evaluasi",
    menunggu: "Menunggu verifikasi",
    dikembalikan: "Dikembalikan",
  };
  return labels[value] || String(value || "-").replaceAll("_", " ");
}

function statusTone(value) {
  return {
    menunggu_review: "pending",
    menunggu_evaluasi: "pending",
    revisi: "revision",
    tertunda: "revision",
    disetujui: "approved",
    berjalan: "active",
    selesai: "complete",
    dibatalkan: "cancelled",
  }[value] || "draft";
}

export default function AdminResourceManager({ category, token }) {
  const confirm = useConfirm();
  const [metadata, setMetadata] = useState({ resources: {}, lookups: {}, planningCounts: {} });
  const [rows, setRows] = useState([]);
  const [resourceCount, setResourceCount] = useState(0);
  const [masterCounts, setMasterCounts] = useState({});
  const [overviewLoading, setOverviewLoading] = useState(category === "master");
  const [overviewError, setOverviewError] = useState("");
  const [overviewRevision, setOverviewRevision] = useState(0);
  const [selected, setSelected] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [planTable, setPlanTable] = useState({
    query: "",
    page: 1,
    pageSize: 10,
    divisionId: "",
    typeId: "",
    priorityId: "",
    functionId: "",
    status: "",
    year: "",
  });
  const [planDetail, setPlanDetail] = useState(null);
  const [planDetailLoading, setPlanDetailLoading] = useState(false);
  const [planDetailError, setPlanDetailError] = useState("");
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [form, setForm] = useState({});
  const [weightEditing, setWeightEditing] = useState(false);
  const [weightForm, setWeightForm] = useState({});
  const [savingWeights, setSavingWeights] = useState(false);
  const [weightError, setWeightError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState("");
  const [updatingType, setUpdatingType] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const resources = useMemo(() => groups[category] || [], [category]);
  const resource = selected === "media_permintaan"
    ? mediaResource
    : metadata.resources[selected];
  const selectedMasterCard = masterGroups
    .flatMap((group) => group.cards)
    .find((card) => card.resource === selected);
  const DetailIcon = selectedMasterCard?.icon || FileCog;
  const isMasterOverview = category === "master" && !selected;
  const masterRowTotal = Object.values(masterCounts).reduce(
    (total, count) => total + Number(count || 0),
    0
  );
  const detailColumns = resource?.columns
    ? selected === "roles"
      ? [...resource.columns, "jumlah_pengguna"]
      : resource.columns
    : [];
  const hasActions = Boolean(resource && !resource.readOnly &&
    (!resource.createOnly || resource.deletable || resource.editOnly));
  const activeCriteriaTotal = selected === "kriteria_evaluasi"
    ? rows.reduce((total, row) => Number(row.aktif) === 1
      ? total + Number(row.bobot || 0)
      : total, 0)
    : 0;
  const displayedRows = selected === "media_permintaan"
    ? (metadata.mediaOptions || []).map((value, index) => ({ id: index + 1, value }))
    : rows;
  const isPlanningCategory = category === "planning";
  const currentPlanTable = planTable;
  const weightFormTotal = Number(Object.values(weightForm)
    .reduce((total, item) => item.aktif ? total + Number(item.bobot || 0) : total, 0)
    .toFixed(2));
  const request = useCallback(async (path, options = {}) => {
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token || ""}`,
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Permintaan gagal.");
    return data;
  }, [token]);

  async function loadRows(resourceName = selected) {
    if (!resourceName) return;
    setLoading(true);
    setError("");
    try {
      const data = await request(`/admin/data/${resourceName}`);
      const nextRows = data.rows || [];
      setRows(nextRows);
      setResourceCount(Number(data.total ?? nextRows.length));
      return { rows: nextRows, total: Number(data.total ?? nextRows.length) };
    } catch (requestError) {
      setError(requestError instanceof TypeError
        ? "Backend tidak dapat dihubungi. Pastikan server berjalan."
        : requestError.message || "Gagal memuat data.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    async function loadInitialData() {
      setLoading(true);
      setError("");
      try {
        const data = await request("/admin/modules");
        if (!active) return;
        setMetadata(data);
        if (category === "master") {
          setSelected("");
          setMasterCounts(data.counts || {});
          setOverviewError("");
          setOverviewLoading(false);
        } else {
          setSelected((current) =>
            current && resources.includes(current) && data.resources[current]
              ? current
              : resources.find((name) => data.resources[name]) || ""
          );
        }
      } catch (requestError) {
        if (!active) return;
        const message = requestError instanceof TypeError
          ? "Backend tidak dapat dihubungi. Pastikan server berjalan."
          : requestError.message || "Gagal memuat modul Admin.";
        setError(message);
        if (category === "master") {
          setOverviewError(message);
          setOverviewLoading(false);
        }
        setLoading(false);
      }
    }
    loadInitialData();
    return () => {
      active = false;
    };
  }, [category, overviewRevision, request, resources]);

  useEffect(() => {
    if (!selected || selected === "laporan") return;
    if (selected === "media_permintaan") return undefined;

    let active = true;
    request(`/admin/data/${selected}`)
      .then((data) => {
        if (!active) return;
        const nextRows = data.rows || [];
        setRows(nextRows);
        setResourceCount(Number(data.total ?? nextRows.length));
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError instanceof TypeError
            ? "Backend tidak dapat dihubungi. Pastikan server berjalan."
            : requestError.message || "Gagal memuat data.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [request, selected]);

  const filteredRows = useMemo(() => {
    if (isPlanningCategory) {
      const normalized = currentPlanTable.query.trim().toLowerCase();
      return displayedRows.filter((row) => {
        const matchesQuery = !normalized ||
          [row.id, row.rencana, row.judul, row.prioritas_nama,
            row.jenis_nama, row.fungsi_nama, row.pic_nama, row.pengelola_nama, row.divisi_nama]
            .some((value) => String(value || "").toLowerCase().includes(normalized));
        return matchesQuery &&
          (!currentPlanTable.divisionId ||
            String(row.divisi_id) === currentPlanTable.divisionId) &&
          (!currentPlanTable.typeId ||
            String(row.jenis_id) === currentPlanTable.typeId) &&
          (!currentPlanTable.priorityId ||
            String(row.prioritas_id) === currentPlanTable.priorityId) &&
          (!currentPlanTable.functionId ||
            String(row.fungsi_id || "") === currentPlanTable.functionId) &&
          (!currentPlanTable.status ||
            row.status === currentPlanTable.status) &&
          (!currentPlanTable.year ||
            String(row.tahun_rencana) === currentPlanTable.year);
      });
    }
    const normalized = query.trim().toLowerCase();
    if (!normalized) return displayedRows;
    return displayedRows.filter((row) => Object.values(row).some((value) =>
      String(value ?? "").toLowerCase().includes(normalized)
    ));
  }, [currentPlanTable, displayedRows, isPlanningCategory, query]);
  const filteredCount = filteredRows.length;
  const currentPage = isPlanningCategory ? currentPlanTable.page : page;
  const currentPageSize = isPlanningCategory ? currentPlanTable.pageSize : pageSize;
  const totalPages = Math.max(1, Math.ceil(filteredCount / currentPageSize));
  const visibleRows = filteredRows.slice(
    (currentPage - 1) * currentPageSize,
    currentPage * currentPageSize
  );

  function renderCell(row, column) {
    if (column === "status") {
      const tone = {
        draft: "draft",
        aktif: "active",
        menunggu_review: "pending",
        revisi: "revision",
        disetujui: "approved",
        berjalan: "active",
        selesai: "complete",
        dibatalkan: "cancelled",
        arsip: "archived",
      }[row[column]] || "draft";
      return (
        <span className={`admin-project-status is-${tone}`}>
          <span />
          {displayValue(row[column], resource?.fields.find((field) => field.name === column), metadata.lookups)}
        </span>
      );
    }
    if (column === "pengelola_nama" || column === "pic_nama") {
      return row[column] ? (
        <span className="admin-project-person">
          <span className="admin-project-avatar">{String(row[column]).trim().charAt(0).toUpperCase()}</span>
          {row[column]}
        </span>
      ) : "-";
    }
    if (selected === "roles" && column === "jumlah_pengguna") {
      return (
        <span className="admin-data-count-badge">
          {Number(row.jumlah_pengguna || 0).toLocaleString("id-ID")} pengguna
        </span>
      );
    }
    if (selected === "jenis_pekerjaan" &&
        ["jumlah_rencana", "jumlah_pekerjaan"].includes(column)) {
      return (
        <span className="admin-data-count-badge">
          {Number(row[column] || 0).toLocaleString("id-ID")}
        </span>
      );
    }

    const field = resource?.fields.find((item) => item.name === column);
    if (field?.type === "boolean") {
      const active = Number(row[column]) === 1;
      return (
        <span className={`admin-data-status ${active ? "is-active" : "is-inactive"}`}>
          {active ? "Aktif" : "Nonaktif"}
        </span>
      );
    }
    if (column === "bobot") return `${Number(row[column] || 0).toFixed(2)}%`;
    if (column === "urutan") {
      return <span className="admin-data-order-badge">{row[column]}</span>;
    }
    if (column === "target_jumlah" || column === "jumlah_rencana") {
      return <span className="admin-data-count-badge">{Number(row[column] || 0).toLocaleString("id-ID")}</span>;
    }
    return displayValue(row[column], field, metadata.lookups);
  }

  function renderAdminField(field) {
    const plannerDivisionId = metadata.lookups.planner?.find(
      (planner) => String(planner.id) === String(form.pengelola_id)
    )?.divisi_id;
    const responsibleDivisionId = plannerDivisionId;
    const lookupOptions = (metadata.lookups[field.lookup] || [])
      .filter((option) =>
        field.lookup !== "jenis_pekerjaan" ||
        Number(option.aktif) === 1 ||
        Boolean(editing && String(option.id) === String(form[field.name]))
      )
      .filter((option) =>
        field.lookup !== "staff" ||
        selected !== "rencana_pekerjaan" ||
        (responsibleDivisionId && String(option.divisi_id) === String(responsibleDivisionId))
      );
    const dateBounds = selected === "rencana_pekerjaan" && field.type === "date"
      ? field.name === "tgl_rencana_mulai"
        ? { max: form.tgl_rencana_selesai || undefined }
        : { min: form.tgl_rencana_mulai || undefined }
      : {};

    return (
      <label className={field.type === "textarea" ? "wide" : ""} key={field.name}>
        <span>{field.label}{field.required && <b> *</b>}</span>
        {field.type === "textarea" ? (
          <textarea
            name={field.name}
            value={form[field.name] || ""}
            onChange={updateField}
            required={field.required}
            disabled={Boolean(editing && field.immutable)}
          />
        ) : field.type === "boolean" ? (
          <span className="admin-data-checkbox">
            <input
              type="checkbox"
              name={field.name}
              checked={Boolean(form[field.name])}
              onChange={updateField}
              disabled={Boolean(editing && field.immutable)}
            />
            Aktif
          </span>
        ) : field.type === "select" || field.type === "lookup" ? (
          <select
            name={field.name}
            value={form[field.name] || ""}
            onChange={updateField}
            required={field.required}
            disabled={Boolean(editing && field.immutable) ||
              (selected === "rencana_pekerjaan" && field.lookup === "staff" && !responsibleDivisionId)}
          >
            <option value="">
              {selected === "rencana_pekerjaan" && field.lookup === "staff" && !responsibleDivisionId
                ? "Pilih Planner terlebih dahulu"
                : `Pilih ${field.label.toLowerCase()}`}
            </option>
            {field.type === "select"
              ? field.options.map((option) => <option value={option} key={option}>{option.replaceAll("_", " ")}</option>)
              : lookupOptions.map((option) => (
                <option value={option.id} key={option.id}>{option.label}</option>
              ))}
          </select>
        ) : (
          <input
            name={field.name}
            type={field.type === "datetime" ? "datetime-local" : field.type}
            value={form[field.name] || ""}
            onChange={updateField}
            required={field.required}
            maxLength={field.maxLength}
            min={dateBounds.min || field.min}
            max={dateBounds.max || field.max}
            step={field.step}
            disabled={Boolean(editing && field.immutable)}
          />
        )}
      </label>
    );
  }

  function chooseResource(name) {
    setLoading(name !== "media_permintaan");
    setSelected(name);
    if (!isPlanningCategory) {
      setQuery("");
      setPage(1);
    }
    setError("");
    setNotice("");
    setEditing(null);
    setViewing(null);
  }

  function returnToOverview() {
    setSelected("");
    setRows([]);
    setResourceCount(0);
    setQuery("");
    setPage(1);
    setError("");
    setNotice("");
    setEditing(null);
    setViewing(null);
    setForm({});
    setOverviewLoading(true);
    setOverviewError("");
    setOverviewRevision((revision) => revision + 1);
  }

  function refreshMasterOverview() {
    setOverviewLoading(true);
    setOverviewError("");
    setOverviewRevision((revision) => revision + 1);
  }

  function manageMasterResource(name) {
    chooseResource(name);
  }

  function openCreate() {
    setEditing(null);
    const nextForm = initialForm(resource.fields);
    if (selected === "rencana_pekerjaan") {
      delete nextForm.status;
      delete nextForm.alasan_batal;
    }
    setForm(nextForm);
    setError("");
    setNotice("");
  }

  function updatePlanTable(name, value) {
    setPlanTable((current) => ({
      ...current,
      [name]: value,
      page: name === "page" ? value : 1,
    }));
  }

  function resetPlanFilters() {
    setPlanTable((current) => ({
      ...current,
      query: "",
      page: 1,
      divisionId: "",
      typeId: "",
      priorityId: "",
      functionId: "",
      status: "",
      year: "",
    }));
  }

  async function openPlanDetail(row) {
    setViewing(row);
    setPlanDetail(null);
    setPlanDetailError("");
    setPlanDetailLoading(true);
    try {
      setPlanDetail(await request(`/admin/plans/${encodeURIComponent(row.id)}/detail`));
    } catch (requestError) {
      setPlanDetailError(requestError instanceof TypeError
        ? "Backend tidak dapat dihubungi. Pastikan server berjalan."
        : requestError.message || "Gagal memuat detail rencana.");
    } finally {
      setPlanDetailLoading(false);
    }
  }

  function openEdit(row) {
    const keyValue = resource.composite
      ? resource.composite.map((key) => row[key]).join(":")
      : row[resource.key];
    setEditing({ key: keyValue });
    const nextForm = initialForm(resource.fields, row);
    if (selected === "rencana_pekerjaan") {
      delete nextForm.status;
      delete nextForm.alasan_batal;
    }
    setForm(nextForm);
    setError("");
    setNotice("");
  }

  function openWeightEditor() {
    setWeightForm(Object.fromEntries(rows.map((row) => [String(row.id), {
      bobot: String(row.bobot ?? 0),
      aktif: Number(row.aktif) === 1,
    }])));
    setWeightError("");
    setWeightEditing(true);
  }

  function updateWeight(id, name, value) {
    setWeightForm((current) => ({
      ...current,
      [id]: { ...current[id], [name]: value },
    }));
  }

  async function saveWeights(event) {
    event.preventDefault();
    if (weightFormTotal !== 100) {
      setWeightError(`Total bobot kriteria aktif harus tepat 100%. Total saat ini ${weightFormTotal}%.`);
      return;
    }

    setSavingWeights(true);
    setWeightError("");
    try {
      const data = await request("/admin/kriteria-evaluasi/bobot", {
        method: "PUT",
        body: JSON.stringify({
          criteria: rows.map((row) => ({
            id: row.id,
            bobot: Number(weightForm[String(row.id)]?.bobot),
            aktif: Boolean(weightForm[String(row.id)]?.aktif),
          })),
        }),
      });
      setWeightEditing(false);
      setNotice(data.message || "Bobot kriteria berhasil diperbarui.");
      const refreshed = await loadRows(selected);
      if (refreshed) {
        setMasterCounts((current) => ({ ...current, [selected]: refreshed.total }));
      }
    } catch (requestError) {
      setWeightError(requestError instanceof TypeError
        ? "Backend tidak dapat dihubungi. Pastikan server berjalan."
        : requestError.message || "Gagal memperbarui bobot kriteria.");
    } finally {
      setSavingWeights(false);
    }
  }

  function closeForm() {
    if (!saving) {
      setEditing(null);
      setForm({});
    }
  }

  function updateField(event) {
    const { name, value, checked, type } = event.target;
    const nextValue = type === "checkbox" ? checked : value;
    setForm((current) => {
      if (selected === "rencana_pekerjaan" && name === "pengelola_id") {
        const plannerDivisionId = metadata.lookups.planner?.find(
          (planner) => String(planner.id) === String(nextValue)
        )?.divisi_id;
        const currentPic = metadata.lookups.staff?.find(
          (staff) => String(staff.id) === String(current.pic_awal_id)
        );
        if (current.pic_awal_id &&
            (!currentPic || String(currentPic.divisi_id) !== String(plannerDivisionId || ""))) {
          return { ...current, pengelola_id: nextValue, pic_awal_id: "" };
        }
      }
      if (selected === "rencana_pekerjaan" && name === "tgl_rencana_mulai" &&
          current.tgl_rencana_selesai && current.tgl_rencana_selesai < nextValue) {
        return {
          ...current,
          [name]: nextValue,
          tgl_rencana_selesai: "",
        };
      }
      return { ...current, [name]: nextValue };
    });
  }

  async function save(event) {
    event.preventDefault();
    const accepted = await confirm({
      variant: "send",
      title: editing ? "Simpan Perubahan" : `Tambah ${resource?.label || "Data"}`,
      description: editing
        ? "Simpan perubahan data yang telah Anda masukkan?"
        : `Simpan data ${resource?.label?.toLowerCase() || "baru"} ke sistem?`,
      confirmText: editing ? "Ya, Simpan" : "Ya, Tambahkan",
      cancelText: "Batal",
      loadingText: "Menyimpan...",
    });
    if (!accepted) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const path = editing
        ? `/admin/data/${selected}/${encodeURIComponent(editing.key)}`
        : `/admin/data/${selected}`;
      const payload = selected === "rencana_pekerjaan"
        ? Object.fromEntries([...adminPlanVisibleFields].map((name) => [name, form[name]]))
        : form;
      const data = await request(path, {
        method: editing ? "PUT" : "POST",
        body: JSON.stringify(payload),
      });
      setEditing(null);
      setForm({});
      setNotice(data.message || `${resource.label} berhasil disimpan.`);
      setPage(1);
      const refreshed = await loadRows(selected);
      if (category === "master" && refreshed) {
        setMasterCounts((current) => ({ ...current, [selected]: refreshed.total }));
      }
      if (category === "planning" && refreshed) {
        try {
          setMetadata(await request("/admin/modules"));
        } catch (refreshError) {
          setError(refreshError instanceof TypeError
            ? "Data berhasil disimpan, tetapi ringkasan tidak dapat diperbarui karena backend tidak terhubung."
            : `Data berhasil disimpan, tetapi ringkasan gagal diperbarui: ${refreshError.message || "kesalahan server."}`);
        }
      }
    } catch (requestError) {
      setError(requestError instanceof TypeError
        ? "Backend tidak dapat dihubungi. Pastikan server berjalan."
        : requestError.message || "Gagal menyimpan data.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteRow(row) {
    const key = String(row[resource.key]);
    const label = row.nama || row.kode || key;
    const accepted = await confirm({
      variant: "delete",
      title: `Hapus ${resource.label}`,
      description: `Hapus "${label}"? Tindakan ini tidak dapat dibatalkan.`,
      confirmText: "Hapus Data",
      cancelText: "Batal",
    });
    if (!accepted) return;

    setDeleting(key);
    setError("");
    setNotice("");
    try {
      const data = await request(
        `/admin/data/${selected}/${encodeURIComponent(key)}`,
        { method: "DELETE" }
      );
      setNotice(data.message || `${resource.label} berhasil dihapus.`);
      setPage(1);
      const refreshed = await loadRows(selected);
      if (category === "master" && refreshed) {
        setMasterCounts((current) => ({ ...current, [selected]: refreshed.total }));
      }
    } catch (requestError) {
      setError(requestError instanceof TypeError
        ? "Backend tidak dapat dihubungi. Pastikan server berjalan."
        : requestError.message || `Gagal menghapus ${resource.label}.`);
    } finally {
      setDeleting("");
    }
  }

  async function updateJenisStatus(row) {
    const nextActive = Number(row.aktif) !== 1;
    const action = nextActive ? "Aktifkan" : "Nonaktifkan";
    const usage = `${Number(row.jumlah_rencana || 0)} rencana dan ${Number(row.jumlah_pekerjaan || 0)} pekerjaan`;
    const accepted = await confirm({
      variant: nextActive ? "approve" : "warning",
      title: `${action} Jenis Pekerjaan`,
      description: `${action} jenis "${row.nama}"? ${usage} yang ada akan tetap terhubung dan tidak dihapus.`,
      confirmText: nextActive ? "Ya, Aktifkan" : "Ya, Nonaktifkan",
      cancelText: "Batal",
    });
    if (!accepted) return;

    setUpdatingType(String(row.id));
    setError("");
    setNotice("");
    try {
      const data = await request(
        `/admin/data/jenis_pekerjaan/${encodeURIComponent(row.id)}`,
        {
          method: "PUT",
          body: JSON.stringify({
            kode: row.kode,
            nama: row.nama,
            keterangan: row.keterangan,
            aktif: nextActive,
          }),
        }
      );
      setNotice(data.message || `Jenis berhasil ${nextActive ? "diaktifkan" : "dinonaktifkan"}.`);
      await loadRows("jenis_pekerjaan");
    } catch (requestError) {
      setError(requestError instanceof TypeError
        ? "Backend tidak dapat dihubungi. Pastikan server berjalan."
        : requestError.message || `Gagal ${action.toLowerCase()} jenis.`);
    } finally {
      setUpdatingType("");
    }
  }

  const planYearOptions = (metadata.planningYears?.length
    ? metadata.planningYears
    : [...new Set(displayedRows
      .map((row) => row.tahun_rencana)
      .filter((year) => year !== null && year !== undefined && year !== ""))])
    .sort((left, right) => Number(right) - Number(left));

  if (isMasterOverview) {
    return (
      <section className="admin-data admin-master-overview" aria-label="Ringkasan master data">
        <div className="admin-master-header">
          <div className="admin-master-intro">
            <span className="admin-master-eyebrow"><BookOpenCheck size={15} /> PENGELOLAAN REFERENSI</span>
            <h2>Master Data</h2>
            <p>Kelola referensi inti SIMON dalam satu tempat agar data setiap modul tetap konsisten.</p>
          </div>
          <div className="admin-master-summary">
            <div className="admin-master-summary-icon"><Layers size={19} /></div>
            <div><strong>{masterCategoryCount}</strong><span>kategori</span></div>
            <div className="admin-master-summary-divider" />
            <div>
              <strong>{overviewLoading ? "..." : masterRowTotal.toLocaleString("id-ID")}</strong>
              <span>baris data</span>
            </div>
            <button
              className="admin-master-refresh"
              type="button"
              onClick={refreshMasterOverview}
              disabled={overviewLoading}
              aria-label="Perbarui ringkasan Master Data"
              title="Perbarui data"
            >
              <RefreshCw size={16} />
            </button>
          </div>
        </div>

        {overviewError && (
          <div className="admin-data-message error" role="alert">
            <AlertCircle size={17} />
            <span>{overviewError}</span>
            <button className="admin-data-button secondary" type="button" onClick={refreshMasterOverview}>
              <RefreshCw size={14} /> Coba lagi
            </button>
          </div>
        )}

        {masterGroups.map((group) => (
          <section className="admin-master-group" key={group.title}>
            <div className="admin-master-group-heading">
              <div><h3>{group.title}</h3><p>{group.description}</p></div>
              <span>{group.cards.length} kategori</span>
            </div>
            <div className="admin-master-grid">
              {group.cards.map((card) => {
                const Icon = card.icon;
                const count = card.fixed
                  ? metadata.mediaOptions?.length
                  : masterCounts[card.resource];
                return (
                  <article className={`admin-master-card tone-${card.tone}`} key={card.resource}>
                    <div className="admin-master-card-top">
                      <div className="admin-master-icon"><Icon size={21} /></div>
                      {card.fixed && <span className="admin-master-fixed-badge"><BadgeCheck size={13} /> ENUM</span>}
                    </div>
                    <h4>{card.label}</h4>
                    <p className="admin-master-description">{card.description}</p>
                    <div className="admin-master-card-footer">
                      <div className="admin-master-count">
                        <strong>
                          {overviewLoading ? "..." : overviewError ? "-" : count ?? 0}
                        </strong>
                        <span>{card.unit}</span>
                      </div>
                      <button
                        className="admin-master-action"
                        type="button"
                        onClick={() => manageMasterResource(card.resource)}
                        disabled={overviewLoading || Boolean(overviewError)}
                      >
                        Kelola Data <ChevronRight size={16} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ))}
      </section>
    );
  }

  return (
    <section className={`admin-data content-card${category === "master" ? " admin-master-detail" : ""}`}>
      {category === "planning" && selected === "rencana_pekerjaan" && (
        <div className="admin-project-summary" aria-label="Ringkasan rencana pekerjaan">
          <article className="admin-project-summary-card">
            <div className="admin-project-summary-icon is-blue"><FileText size={20} /></div>
            <div><span>Total Rencana</span><strong>{loading ? "..." : Number(metadata.planningCounts?.total || 0).toLocaleString("id-ID")}</strong></div>
          </article>
          <article className="admin-project-summary-card">
            <div className="admin-project-summary-icon is-violet"><ClipboardCheck size={20} /></div>
            <div><span>Menunggu Review</span><strong>{loading ? "..." : Number(metadata.planningCounts?.menunggu_review || 0).toLocaleString("id-ID")}</strong></div>
          </article>
          <article className="admin-project-summary-card">
            <div className="admin-project-summary-icon is-green"><CheckCircle2 size={20} /></div>
            <div><span>Disetujui</span><strong>{loading ? "..." : Number(metadata.planningCounts?.disetujui || 0).toLocaleString("id-ID")}</strong></div>
          </article>
        </div>
      )}

      {category === "master" && resource && (
        <div className="admin-master-detail-header">
          <nav className="admin-master-breadcrumb" aria-label="Breadcrumb">
            <button type="button" onClick={returnToOverview}>Master Data</button>
            <ChevronRight size={14} />
            <span>{resource.label}</span>
          </nav>
          <div className="admin-master-detail-title">
            <div className={`admin-master-icon tone-${selectedMasterCard?.tone || "blue"}`}>
              <DetailIcon size={22} />
            </div>
            <div>
              <span className="admin-master-eyebrow">DATA MASTER</span>
              <h2>{resource.label}</h2>
              <p>{selectedMasterCard?.description || "Kelola referensi SIMON."}</p>
            </div>
            <button className="admin-data-button secondary admin-master-back" type="button" onClick={returnToOverview}>
              <ArrowLeft size={15} /> Kembali
            </button>
          </div>
          <div className="admin-master-detail-summary">
            <div className="admin-detail-stat">
              <span>{selected === "media_permintaan" ? "Nilai tetap" : "Jumlah data"}</span>
              <strong>{loading ? "..." : (selected === "media_permintaan" ? metadata.mediaOptions?.length || 0 : resourceCount).toLocaleString("id-ID")}</strong>
            </div>

            {selected === "prioritas" && (
              <p className="admin-master-inline-note"><Flag size={15} /> ID menjadi tingkat prioritas dan urutan tidak dapat diubah.</p>
            )}
            {selected === "tahapan" && (
              <p className="admin-master-inline-note"><ListOrdered size={15} /> Atur urutan tahapan melalui kolom Urutan.</p>
            )}
            {selected === "kriteria_evaluasi" && (
              <div className={`admin-criteria-total ${Math.abs(activeCriteriaTotal - 100) < 0.005 ? "is-complete" : "is-incomplete"}`}>
                <span>Total bobot aktif</span>
                <strong>{activeCriteriaTotal.toFixed(2)}% <small>/ 100%</small></strong>
              </div>
            )}
            {selected === "media_permintaan" && (
              <p className="admin-master-inline-note"><CircleHelp size={15} /> ENUM tetap di kolom rencana; bukan tabel master CRUD.</p>
            )}
          </div>
        </div>
      )}

      {category !== "master" && resources.length > 1 && (
        <div className="admin-resource-tabs" role="tablist" aria-label="Pilih tabel database">
          {resources.map((name) => {
            const item = metadata.resources[name];
            if (!item) return null;
            return (
              <button
                key={name}
                type="button"
                role="tab"
                aria-selected={selected === name}
                className={selected === name ? "active" : ""}
                onClick={() => chooseResource(name)}
              >
                {name === "rencana_pekerjaan" ? "Rencana Pekerjaan" : item.label}
              </button>
            );
          })}
        </div>
      )}

      {error && <div className="admin-data-message error" role="alert"><AlertCircle size={17} />{error}</div>}
      {notice && <div className="admin-data-message success" role="status">{notice}</div>}

      {resource && (
        <>
          {isPlanningCategory ? (
            <div className="admin-data-toolbar admin-project-toolbar">
              <label className="admin-data-search">
                <Search size={16} />
                <input
                  value={currentPlanTable.query}
                  onChange={(event) => updatePlanTable("query", event.target.value)}
                  placeholder="Cari rencana, judul, PIC, Planner, atau nomor..."
                  aria-label="Cari rencana, judul, PIC, Planner, atau nomor"
                />
              </label>
              <label className="admin-project-filter">
                <span>Divisi</span>
                <select value={currentPlanTable.divisionId} onChange={(event) => updatePlanTable("divisionId", event.target.value)}>
                  <option value="">Semua Divisi</option>
                  {(metadata.lookups.divisi || []).map((division) => <option key={division.id} value={division.id}>{division.label}</option>)}
                </select>
              </label>
              <label className="admin-project-filter">
                <span>Jenis</span>
                <select value={currentPlanTable.typeId} onChange={(event) => updatePlanTable("typeId", event.target.value)}>
                  <option value="">Semua Jenis</option>
                  {(metadata.lookups.jenis_pekerjaan || []).map((type) => <option key={type.id} value={type.id}>{type.label}</option>)}
                </select>
              </label>
              <label className="admin-project-filter">
                <span>Prioritas</span>
                <select value={currentPlanTable.priorityId} onChange={(event) => updatePlanTable("priorityId", event.target.value)}>
                  <option value="">Semua Prioritas</option>
                  {(metadata.lookups.prioritas || []).map((priority) => <option key={priority.id} value={priority.id}>{priority.label}</option>)}
                </select>
              </label>
              <label className="admin-project-filter">
                <span>Fungsi</span>
                <select value={currentPlanTable.functionId} onChange={(event) => updatePlanTable("functionId", event.target.value)}>
                  <option value="">Semua Fungsi</option>
                  {(metadata.lookups.fungsi || []).map((workFunction) => <option key={workFunction.id} value={workFunction.id}>{workFunction.label}</option>)}
                </select>
              </label>
              <label className="admin-project-filter">
                <span>Status</span>
                <select value={currentPlanTable.status} onChange={(event) => updatePlanTable("status", event.target.value)}>
                  <option value="">Semua Status</option>
                  {["draft", "menunggu_review", "revisi", "disetujui", "berjalan", "selesai", "dibatalkan"].map((status) => <option key={status} value={status}>{displayValue(status, { name: "status" })}</option>)}
                </select>
              </label>
              <label className="admin-project-filter">
                <span>Tahun Rencana</span>
                <select value={currentPlanTable.year} onChange={(event) => updatePlanTable("year", event.target.value)}>
                  <option value="">Semua Tahun Rencana</option>
                  {planYearOptions.map((year) => <option key={year} value={year}>{year}</option>)}
                </select>
              </label>
              <button className="admin-data-button secondary" type="button" onClick={resetPlanFilters}>
                <RotateCcw size={14} /> Reset Filter
              </button>
              <label className="admin-data-page-size">
                <span>Baris</span>
                <select value={currentPlanTable.pageSize} onChange={(event) => updatePlanTable("pageSize", Number(event.target.value))}>
                  {[10, 25, 50].map((size) => <option key={size} value={size}>{size}</option>)}
                </select>
              </label>
              {!resource.readOnly && !resource.editOnly && (
                <button className="admin-data-button primary" type="button" onClick={openCreate}>
                  <Plus size={16} /> Tambah Rencana
                </button>
              )}
              <span className="admin-master-result-count">{resourceCount.toLocaleString("id-ID")} data tersedia</span>
            </div>
          ) : (
            <div className="admin-data-toolbar admin-master-data-toolbar">
              <label className="admin-data-search">
                <Search size={16} />
                <input
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setPage(1);
                  }}
                  placeholder={`Cari ${resource.label.toLowerCase()}...`}
                />
              </label>
              {!resource.readOnly && !resource.editOnly && (
                <button className="admin-data-button primary" type="button" onClick={openCreate}>
                  <Plus size={16} /> Tambah {resource.label}
                </button>
              )}
              {selected === "kriteria_evaluasi" && (
                <button className="admin-data-button secondary" type="button" onClick={openWeightEditor}>
                  <ChartColumn size={16} /> Atur Bobot
                </button>
              )}
              <label className="admin-data-page-size">
                <span>Baris</span>
                <select value={pageSize} onChange={(event) => {
                  setPageSize(Number(event.target.value));
                  setPage(1);
                }}>
                  {[10, 25, 50].map((size) => <option key={size} value={size}>{size}</option>)}
                </select>
              </label>
              <span className="admin-master-result-count">
                {(selected === "media_permintaan" ? metadata.mediaOptions?.length || 0 : resourceCount).toLocaleString("id-ID")} data tersedia
              </span>
            </div>
          )}

          {selected === "rencana_pekerjaan" && (
            <p className="admin-plan-note">
              Rencana dikelola secara langsung dan berdiri sendiri.
            </p>
          )}
          {selected === "media_permintaan" && (
            <p className="admin-data-readonly">
              Nilai berikut berasal dari ENUM database. Mengubah daftar pilihan memerlukan migrasi skema dan penyesuaian modul terkait.
            </p>
          )}
          {resource.readOnly && selected !== "media_permintaan" && (
            <p className="admin-data-readonly">
              Data ini merupakan referensi atau riwayat transaksi dan ditampilkan hanya-baca agar jejak serta relasi database tetap terjaga.
            </p>
          )}

          <div className={`admin-data-table-wrap${isPlanningCategory ? " admin-plan-table-wrap" : ""}`}>
            <table className={`admin-data-table${isPlanningCategory ? " admin-plan-table" : ""}`}>
              <thead>
                {isPlanningCategory ? (
                  <tr>
                    <th>No.</th><th>Rencana &amp; Judul</th><th>Divisi</th>
                    <th>Penanggung Jawab</th><th>Prioritas</th><th>Jenis</th>
                    <th>Periode</th><th>Status</th><th>Aksi</th>
                  </tr>
                ) : (
                  <tr>
                    {detailColumns.map((column) => (
                      <th key={column}>{columnLabel(resource, column)}</th>
                    ))}
                    {hasActions && <th>Aksi</th>}
                  </tr>
                )}
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={isPlanningCategory ? 9 : detailColumns.length + (hasActions ? 1 : 0)} className="admin-data-empty">Memuat data...</td></tr>
                ) : filteredRows.length === 0 ? (
                  <tr><td colSpan={isPlanningCategory ? 9 : detailColumns.length + (hasActions ? 1 : 0)} className="admin-data-empty">
                    <span className="admin-master-empty-icon"><Search size={18} /></span>
                    <strong>{isPlanningCategory ? "Data tidak ditemukan" : query ? "Data tidak ditemukan" : "Belum ada data"}</strong>
                    <span>{isPlanningCategory || query ? "Ubah kata kunci atau filter untuk melihat data." : "Data pada kategori ini belum tersedia."}</span>
                  </td></tr>
                ) : visibleRows.map((row, index) => {
                  const isProtected = resource.protectedCodes?.some(
                    (code) => code.toLowerCase() === String(row.kode || "").toLowerCase()
                  ) ?? false;
                  const rowNumber = (currentPage - 1) * currentPageSize + index + 1;

                  if (isPlanningCategory) {
                    return (
                      <tr key={row.id}>
                        <td>{rowNumber}</td>
                        <td className="admin-plan-title-cell" title={row.judul}>
                          <span>{row.rencana || "Rencana legacy"}</span>
                          <strong>{row.judul}</strong>
                        </td>
                        <td title={row.divisi_nama || ""}>{row.divisi_nama || "Divisi belum ditentukan"}</td>
                        <td className="admin-plan-owners-cell">
                          <span><b>Planner</b>{row.pengelola_nama || "-"}</span>
                          <span><b>PIC Awal</b>{row.pic_nama || "-"}</span>
                        </td>
                        <td><span className="admin-project-priority">{row.prioritas_nama || "-"}</span></td>
                        <td>{row.jenis_nama || "-"}</td>
                        <td className="admin-plan-period-cell">
                          <span>{displayValue(row.tgl_rencana_mulai, { type: "date" })}</span>
                          <span aria-hidden="true">–</span>
                          <span>{displayValue(row.tgl_rencana_selesai, { type: "date" })}</span>
                        </td>
                        <td>{renderCell(row, "status")}</td>
                        <td>
                          <div className="admin-data-row-actions">
                            <button className="admin-data-view" type="button" onClick={() => openPlanDetail(row)} aria-label="Detail rencana"><Eye size={14} /> Detail</button>
                            <button
                              className="admin-data-edit"
                              type="button"
                              onClick={() => openEdit(row)}
                              disabled={!["draft", "revisi"].includes(row.status)}
                              title={["draft", "revisi"].includes(row.status)
                                ? "Ubah data rencana"
                                : "Perubahan memerlukan pengembalian rencana ke tahap Revisi"}
                              aria-label="Ubah rencana"
                            >
                              <Pencil size={14} /> Ubah
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr key={resource.composite
                      ? resource.composite.map((key) => row[key]).join(":")
                      : row[resource.key] ?? (page - 1) * pageSize + index}
                    >
                      {detailColumns.map((column) => (
                        <td key={column} title={row[column] == null ? "" : String(row[column])}>
                          {renderCell(row, column)}
                        </td>
                      ))}
                      {hasActions && (
                        <td>
                          <div className="admin-data-row-actions">
                            <button
                              className="admin-data-view"
                              type="button"
                              onClick={() => setViewing(row)}
                              aria-label={`Detail ${resource.label}`}
                            >
                              <Eye size={14} /> Detail
                            </button>
                            {(!resource.createOnly || resource.editOnly) && (
                              <button
                                className="admin-data-edit"
                                type="button"
                                onClick={() => openEdit(row)}
                                aria-label={`Ubah ${resource.label}`}
                              >
                                <Pencil size={14} /> Ubah
                              </button>
                            )}
                            {selected === "jenis_pekerjaan" && (
                              <button
                                className={`admin-data-toggle ${Number(row.aktif) === 1 ? "is-inactive" : "is-active"}`}
                                type="button"
                                onClick={() => updateJenisStatus(row)}
                                disabled={updatingType === String(row.id)}
                              >
                                {updatingType === String(row.id)
                                  ? "Memproses..."
                                  : Number(row.aktif) === 1 ? "Nonaktifkan" : "Aktifkan"}
                              </button>
                            )}
                            {resource.deletable && !isProtected && (
                              <button
                                className="admin-data-delete"
                                type="button"
                                onClick={() => deleteRow(row)}
                                disabled={deleting === String(row[resource.key])}
                                aria-label={`Hapus ${resource.label}`}
                              >
                                <Trash2 size={14} />
                                {deleting === String(row[resource.key]) ? "Menghapus..." : "Hapus"}
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="admin-master-pagination">
            <span>
              Menampilkan {filteredCount === 0 ? 0 : (currentPage - 1) * currentPageSize + 1}–{Math.min(currentPage * currentPageSize, filteredCount)} dari {filteredCount}
            </span>
            <div className="admin-master-page-controls">
              <button type="button" onClick={() => isPlanningCategory ? updatePlanTable("page", Math.max(1, currentPage - 1)) : setPage((current) => Math.max(1, current - 1))} disabled={currentPage <= 1 || loading}>
                Sebelumnya
              </button>
              <span>Halaman {currentPage} / {totalPages}</span>
              <button type="button" onClick={() => isPlanningCategory ? updatePlanTable("page", Math.min(totalPages, currentPage + 1)) : setPage((current) => Math.min(totalPages, current + 1))} disabled={currentPage >= totalPages || loading}>
                Berikutnya
              </button>
            </div>
          </div>
        </>
      )}

      {editing !== null || (editing === null && Object.keys(form).length > 0) ? (
        <div className="admin-data-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeForm();
        }}>
          <section className="admin-data-modal" role="dialog" aria-modal="true" aria-labelledby="admin-data-modal-title">
            <div className="admin-data-modal-heading">
              <div>
                <h2 id="admin-data-modal-title">{editing ? `Ubah ${resource.label}` : `Tambah ${resource.label}`}</h2>
                <p>Perubahan disimpan pada tabel <code>{resource.table || selected}</code>.</p>
              </div>
              <button className="admin-data-close" type="button" onClick={closeForm} aria-label="Tutup" disabled={saving}>
                <X size={19} />
              </button>
            </div>
            <form className={selected === "rencana_pekerjaan" ? "admin-plan-form" : "admin-data-form"} onSubmit={save}>
              {selected === "rencana_pekerjaan" ? (
                adminPlanFormGroups.map((group) => (
                  <fieldset className="admin-plan-form-section" key={group.title}>
                    <legend>{group.title}</legend>
                    <div className="admin-plan-form-fields">
                      {group.fields.map((name) => {
                        const field = resource.fields.find((item) => item.name === name);
                        return field ? renderAdminField(field) : null;
                      })}
                      {group.title === "Jadwal Perencanaan" && (
                        <label className="admin-plan-duration-field">
                          <span>Durasi (Hari Kalender)</span>
                          <input
                            type="text"
                            value={calendarDayDuration(form.tgl_rencana_mulai, form.tgl_rencana_selesai)}
                            readOnly
                            aria-readonly="true"
                          />
                        </label>
                      )}
                    </div>
                  </fieldset>
                ))
              ) : (
                resource.fields
                  .filter((field) => selected !== "kriteria_evaluasi" || !["bobot", "aktif"].includes(field.name))
                  .map(renderAdminField)
              )}
              {selected === "rencana_pekerjaan" && (
                <p className="admin-data-readonly wide">
                  Tanggal diisi manual, durasi dihitung otomatis. Status dan persetujuan tetap mengikuti alur Planner dan Supervisor.
                </p>
              )}
              {selected === "kriteria_evaluasi" && (
                <p className="admin-data-readonly wide">
                  Bobot dan status aktif diatur bersama melalui tombol Atur Bobot agar total bobot aktif tetap tepat 100%.
                </p>
              )}
              {error && <div className="admin-data-message error wide" role="alert">{error}</div>}
              <div className="admin-data-form-actions wide">
                <button className="admin-data-button secondary" type="button" onClick={closeForm} disabled={saving}>Batal</button>
                <button className="admin-data-button primary" type="submit" disabled={saving}>
                  {saving ? "Menyimpan..." : "Simpan perubahan"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {weightEditing && (
        <div className="admin-data-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !savingWeights) setWeightEditing(false);
        }}>
          <section className="admin-data-modal admin-weight-modal" role="dialog" aria-modal="true" aria-labelledby="admin-weight-title">
            <div className="admin-data-modal-heading">
              <div>
                <span className="admin-master-eyebrow">KONFIGURASI EVALUASI</span>
                <h2 id="admin-weight-title">Atur Bobot Kriteria</h2>
                <p>Aktifkan kriteria yang digunakan dan pastikan total bobot aktif tepat 100%.</p>
              </div>
              <button
                className="admin-data-close"
                type="button"
                onClick={() => setWeightEditing(false)}
                aria-label="Tutup"
                disabled={savingWeights}
              >
                <X size={19} />
              </button>
            </div>
            <form onSubmit={saveWeights}>
              <div className="admin-weight-list">
                {rows.map((row) => {
                  const item = weightForm[String(row.id)] || { bobot: "0", aktif: false };
                  return (
                    <div className="admin-weight-row" key={row.id}>
                      <div className="admin-weight-name">
                        <strong>{row.nama}</strong>
                        {row.deskripsi && <span>{row.deskripsi}</span>}
                      </div>
                      <label className="admin-weight-active">
                        <input
                          type="checkbox"
                          checked={Boolean(item.aktif)}
                          onChange={(event) => updateWeight(String(row.id), "aktif", event.target.checked)}
                          disabled={savingWeights}
                        />
                        Aktif
                      </label>
                      <label className="admin-weight-value">
                        <span>Bobot</span>
                        <div>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.01"
                            value={item.bobot}
                            onChange={(event) => updateWeight(String(row.id), "bobot", event.target.value)}
                            disabled={savingWeights}
                            aria-label={`Bobot ${row.nama}`}
                          />
                          <span>%</span>
                        </div>
                      </label>
                    </div>
                  );
                })}
                {rows.length === 0 && <p className="admin-data-readonly">Tambahkan kriteria terlebih dahulu sebelum mengatur bobot.</p>}
              </div>
              <div className={`admin-weight-total ${weightFormTotal === 100 ? "is-complete" : "is-invalid"}`}>
                <span>Total bobot aktif</span>
                <strong>{weightFormTotal.toFixed(2)}% <small>/ 100%</small></strong>
              </div>
              {weightError && <div className="admin-data-message error" role="alert">{weightError}</div>}
              <div className="admin-data-form-actions">
                <button className="admin-data-button secondary" type="button" onClick={() => setWeightEditing(false)} disabled={savingWeights}>
                  Batal
                </button>
                <button className="admin-data-button primary" type="submit" disabled={savingWeights || rows.length === 0 || weightFormTotal !== 100}>
                  {savingWeights ? "Menyimpan..." : "Simpan Bobot"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {viewing && resource && (
        <div className="admin-data-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setViewing(null);
        }}>
          <section className={`admin-data-modal admin-data-detail-modal${selected === "rencana_pekerjaan" ? " admin-plan-detail-modal" : ""}`} role="dialog" aria-modal="true" aria-labelledby="admin-data-detail-title">
              <div className="admin-data-modal-heading">
                <div>
                  <span className="admin-master-eyebrow">
                    {selected === "rencana_pekerjaan" ? "DETAIL RENCANA" : "DETAIL DATA MASTER"}
                  </span>
                  <h2 id="admin-data-detail-title">
                    {selected === "rencana_pekerjaan"
                      ? planDetail?.plan?.judul || viewing.judul
                      : resource.label}
                  </h2>
                  <p>
                    {selected === "rencana_pekerjaan"
                      ? "Informasi rencana, riwayat pemeriksaan, dan pekerjaan operasional terkait."
                      : "Informasi referensi yang tersimpan di database."}
                  </p>
                </div>
                <button className="admin-data-close" type="button" onClick={() => setViewing(null)} aria-label="Tutup">
                  <X size={19} />
                </button>
              </div>
              {selected === "rencana_pekerjaan" ? (
                <>
                  {planDetailLoading && <p className="admin-plan-detail-message">Memuat informasi detail rencana...</p>}
                  {planDetailError && <div className="admin-data-message error" role="alert">{planDetailError}</div>}
                  {planDetail && (
                    <>
                      <dl className="admin-data-detail-list admin-plan-detail-grid">
                        <div><dt>Rencana</dt><dd>{planDetail.plan.rencana || "Rencana legacy"}</dd></div>
                        <div><dt>Divisi</dt><dd>{planDetail.plan.divisi_nama || "-"}</dd></div>
                        <div><dt>Planner Penanggung Jawab</dt><dd>{planDetail.plan.pengelola_nama || "-"}</dd></div>
                        <div><dt>Prioritas</dt><dd>{planDetail.plan.prioritas || "-"}</dd></div>
                        <div><dt>Jenis</dt><dd>{planDetail.plan.jenis_pekerjaan || "-"}</dd></div>
                        <div><dt>Fungsi</dt><dd>{planDetail.plan.fungsi || "-"}</dd></div>
                        <div><dt>PIC Awal</dt><dd>{planDetail.plan.pic_awal_nama || "-"}</dd></div>
                        <div><dt>Tahun Rencana</dt><dd>{planDetail.plan.tahun_rencana || "-"}</dd></div>
                        <div><dt>Tanggal Rencana Mulai</dt><dd>{displayValue(planDetail.plan.tgl_rencana_mulai, { type: "date" })}</dd></div>
                        <div><dt>Tanggal Rencana Selesai</dt><dd>{displayValue(planDetail.plan.tgl_rencana_selesai, { type: "date" })}</dd></div>
                        <div><dt>Durasi</dt><dd>{Number(planDetail.plan.durasi_hari || 0).toLocaleString("id-ID")} hari kalender</dd></div>
                        <div><dt>Status</dt><dd>{renderCell(planDetail.plan, "status")}</dd></div>
                        {planDetail.plan.tahun_plan && (
                          <div><dt>Tahun Plan Legacy</dt><dd>{planDetail.plan.tahun_plan}</dd></div>
                        )}
                        {planDetail.plan.media_permintaan && (
                          <div><dt>Media Permintaan</dt><dd>{planDetail.plan.media_permintaan}</dd></div>
                        )}
                        {planDetail.plan.disetujui_oleh_nama && (
                          <div><dt>Disetujui Oleh</dt><dd>{planDetail.plan.disetujui_oleh_nama}</dd></div>
                        )}
                        <div><dt>Tanggal Dibuat</dt><dd>{displayValue(planDetail.plan.created_at, { type: "datetime" })}</dd></div>
                        <div><dt>Terakhir Diperbarui</dt><dd>{displayValue(planDetail.plan.updated_at, { type: "datetime" })}</dd></div>
                        {planDetail.plan.tgl_disetujui && (
                          <div><dt>Tanggal Disetujui</dt><dd>{displayValue(planDetail.plan.tgl_disetujui, { type: "datetime" })}</dd></div>
                        )}
                        {planDetail.plan.alasan_batal && (
                          <div><dt>Alasan Pembatalan</dt><dd>{planDetail.plan.alasan_batal}</dd></div>
                        )}
                        {planDetail.plan.ruang_lingkup && (
                          <div className="wide"><dt>Ruang Lingkup</dt><dd>{planDetail.plan.ruang_lingkup}</dd></div>
                        )}
                        {planDetail.plan.target && (
                          <div className="wide"><dt>Target</dt><dd>{planDetail.plan.target}</dd></div>
                        )}
                        <div className="wide"><dt>Dasar Permintaan</dt><dd>{planDetail.plan.dasar_permintaan || "-"}</dd></div>
                      </dl>

                      <section className="admin-plan-detail-section">
                        <div className="admin-project-plan-heading">
                          <div><h3>Pekerjaan Terkait</h3><span>{planDetail.jobs.length} pekerjaan</span></div>
                        </div>
                        {planDetail.jobs.length === 0 ? (
                          <p className="admin-plan-detail-message">Belum ada pekerjaan operasional yang dibuat dari rencana ini.</p>
                        ) : (
                          <div className="admin-plan-related-work-list">
                            {planDetail.jobs.map((job) => (
                              <article key={job.id}>
                                <div className="admin-plan-related-work-heading">
                                  <div><strong>{job.nama_pekerjaan}</strong><span>{job.kode} · PIC: {job.staff_nama || "-"}</span></div>
                                  <span className={`admin-project-status is-${statusTone(job.status)}`}><span />{humanizeStatus(job.status)}</span>
                                </div>
                                <div className="admin-plan-related-work-meta">
                                  <span>Deadline: {displayValue(job.deadline, { type: "date" })}</span>
                                  <span>Progres terverifikasi: {Number(job.progres_terverifikasi || 0)}%</span>
                                  <span>Verifikasi progres: {humanizeStatus(job.status_verifikasi_terbaru || "Belum ada progres")}</span>
                                  <span>Supervisor: {job.supervisor_nama || "-"}</span>
                                </div>
                                {job.catatan_verifikasi_terbaru && (
                                  <p className="admin-plan-verification-note">{job.catatan_verifikasi_terbaru}</p>
                                )}
                              </article>
                            ))}
                          </div>
                        )}
                      </section>

                      <section className="admin-plan-detail-section">
                        <div className="admin-project-plan-heading">
                          <div><h3>Riwayat Status dan Pemeriksaan</h3><span>{planDetail.history.length} catatan</span></div>
                        </div>
                        {planDetail.history.length === 0 ? (
                          <p className="admin-plan-detail-message">Belum ada catatan perubahan status.</p>
                        ) : (
                          <ol className="admin-plan-status-history">
                            {planDetail.history.map((entry) => (
                              <li key={entry.id}>
                                <div>
                                  <strong>{entry.status_lama ? `${humanizeStatus(entry.status_lama)} → ` : ""}{humanizeStatus(entry.status_baru)}</strong>
                                  <span>{entry.diubah_oleh || "Pengguna tidak tersedia"} · {displayValue(entry.created_at, { type: "datetime" })}</span>
                                  {entry.catatan && <p>{entry.catatan}</p>}
                                </div>
                              </li>
                            ))}
                          </ol>
                        )}
                      </section>
                    </>
                  )}
                  <div className="admin-data-form-actions">
                    <button className="admin-data-button secondary" type="button" onClick={() => setViewing(null)}>Tutup</button>
                    <button
                      className="admin-data-button primary"
                      type="button"
                      onClick={() => { setViewing(null); openEdit(viewing); }}
                      disabled={!["draft", "revisi"].includes(viewing.status)}
                    >
                      <Pencil size={14} /> Ubah Rencana
                    </button>
                  </div>
                  <p className="admin-data-readonly">Admin hanya dapat mengubah Draft atau Revisi. Rencana yang telah dikirim atau disetujui harus melalui pengembalian ke tahap Revisi; status persetujuan tetap dikelola Supervisor.</p>
                </>
              ) : (
                <>
                  <dl className="admin-data-detail-list">
                    {detailColumns.map((column) => (
                      <div key={column}>
                        <dt>{columnLabel(resource, column)}</dt>
                        <dd>{column === "keterangan" ? viewing[column] || "-" : renderCell(viewing, column)}</dd>
                      </div>
                    ))}
                  </dl>
                  {selected === "roles" && (
                    <p className="admin-data-readonly">Kode dan nama role dilindungi agar konfigurasi otorisasi sistem tetap konsisten.</p>
                  )}
                  <div className="admin-data-form-actions">
                    <button className="admin-data-button secondary" type="button" onClick={() => setViewing(null)}>Tutup</button>
                  </div>
                </>
              )}
          </section>
        </div>
      )}
    </section>
  );
}
