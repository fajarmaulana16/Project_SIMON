import { useEffect, useMemo, useState } from "react";
import {
  Eye,
  KeyRound,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import "./UserManagement.css";
import useConfirm from "../../../hooks/useConfirm";

const API_URL =
  import.meta.env.VITE_API_URL || "http://localhost:3001/api";

const emptyForm = {
  nama: "",
  username: "",
  email: "",
  roleId: "",
  divisiId: "",
  supervisorId: "",
  password: "",
  aktif: true,
};

const initialPagination = { page: 1, pageSize: 10, total: 0, totalPages: 1 };

function toForm(user) {
  return {
    nama: user.nama || "",
    username: user.username || "",
    email: user.email || "",
    roleId: String(user.role_id),
    divisiId: user.divisi_id ? String(user.divisi_id) : "",
    supervisorId:
      user.role_kode === "supervisor" || !user.supervisor_id
        ? ""
        : String(user.supervisor_id),
    password: "",
    aktif: Number(user.aktif) === 1,
  };
}

async function requestUsers(token, filters) {
  const params = new URLSearchParams({
    page: String(filters.page),
    pageSize: String(filters.pageSize),
    status: filters.status,
  });
  if (filters.search.trim()) params.set("search", filters.search.trim());
  if (filters.roleId) params.set("roleId", filters.roleId);
  if (filters.divisionId) params.set("divisionId", filters.divisionId);

  const response = await fetch(`${API_URL}/admin/users?${params}`, {
    headers: { Authorization: `Bearer ${token || ""}` },
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Gagal mengambil data pengguna.");
  }
  return data;
}

function formatDateTime(value) {
  if (!value) return "Belum pernah";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "-"
    : date.toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
}

export default function UserManagement({ token, currentUserId }) {
  const confirm = useConfirm();
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [divisions, setDivisions] = useState([]);
  const [divisionFilters, setDivisionFilters] = useState([]);
  const [supervisors, setSupervisors] = useState([]);
  const [pagination, setPagination] = useState(initialPagination);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [divisionFilter, setDivisionFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingUserId, setDeletingUserId] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingUser, setEditingUser] = useState(null);
  const [detailUser, setDetailUser] = useState(null);
  const [resettingUser, setResettingUser] = useState(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetPasswordConfirm, setResetPasswordConfirm] = useState("");
  const [resetError, setResetError] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [refreshRevision, setRefreshRevision] = useState(0);

  useEffect(() => {
    let active = true;
    requestUsers(token, {
      page,
      pageSize,
      search: query,
      roleId: roleFilter,
      divisionId: divisionFilter,
      status: statusFilter,
    })
      .then((data) => {
        if (!active) return;
        setUsers(data.users || []);
        setRoles(data.roles || []);
        setDivisions(data.divisions || []);
        setDivisionFilters(data.divisionFilters || data.divisions || []);
        setSupervisors(data.supervisors || []);
        setPagination(data.pagination || initialPagination);
        if (data.pagination?.page && data.pagination.page !== page) {
          setPage(data.pagination.page);
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError instanceof TypeError
            ? "Server tidak dapat dihubungi. Periksa koneksi backend."
            : requestError.message || "Gagal mengambil data pengguna.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token, page, pageSize, query, roleFilter, divisionFilter, statusFilter, refreshRevision]);

  const selectedRole = roles.find((role) => String(role.id) === form.roleId);
  const selectedRoleCode = selectedRole?.kode || "";
  const divisionRequired = ["planner", "supervisor", "staff"].includes(selectedRoleCode);
  const supervisorRequired = selectedRoleCode === "staff";
  const availableSupervisors = useMemo(
    () => supervisors.filter((supervisor) =>
      form.divisiId && String(supervisor.divisi_id) === String(form.divisiId)
    ),
    [supervisors, form.divisiId]
  );

  function updateFilters(update) {
    setLoading(true);
    setError("");
    setPage(1);
    update();
  }

  function refreshUsers() {
    setLoading(true);
    setError("");
    setRefreshRevision((current) => current + 1);
  }

  function openCreateForm() {
    const defaultRole = roles.find((role) => role.kode === "staff");
    setEditingUser(null);
    setForm({ ...emptyForm, roleId: defaultRole ? String(defaultRole.id) : "" });
    setError("");
    setNotice("");
  }

  function openEditForm(user) {
    setEditingUser(user);
    setForm(toForm(user));
    setError("");
    setNotice("");
  }

  function closeForm() {
    if (!saving) {
      setEditingUser(null);
      setForm(emptyForm);
    }
  }

  function updateField(event) {
    const { name, value, checked, type } = event.target;
    if (name === "divisiId") {
      setForm((current) => ({ ...current, divisiId: value, supervisorId: "" }));
      return;
    }
    if (name === "roleId") {
      const newRole = roles.find((role) => String(role.id) === value);
      setForm((current) => ({
        ...current,
        roleId: value,
        supervisorId: newRole?.kode === "supervisor" ? "" : current.supervisorId,
      }));
      return;
    }
    setForm((current) => ({
      ...current,
      [name]: type === "checkbox" ? checked : value,
    }));
  }

  async function saveUser(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);

    const payload = {
      nama: form.nama.trim(),
      username: form.username.trim(),
      email: form.email.trim(),
      roleId: Number(form.roleId),
      divisiId: form.divisiId || null,
      supervisorId: form.supervisorId || null,
      aktif: form.aktif,
    };
    if (!editingUser || form.password) payload.password = form.password;

    try {
      const response = await fetch(
        editingUser
          ? `${API_URL}/admin/users/${editingUser.id}`
          : `${API_URL}/admin/users`,
        {
          method: editingUser ? "PUT" : "POST",
          headers: {
            Authorization: `Bearer ${token || ""}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Gagal menyimpan pengguna.");

      setEditingUser(null);
      setForm(emptyForm);
      setNotice(data.message || "Data pengguna berhasil disimpan.");
      setPage(1);
      refreshUsers();
    } catch (requestError) {
      setError(requestError instanceof TypeError
        ? "Server tidak dapat dihubungi. Periksa koneksi backend."
        : requestError.message || "Gagal menyimpan pengguna.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleUserStatus(user) {
    const nextActive = Number(user.aktif) !== 1;
    const accepted = await confirm({
      variant: nextActive ? "approve" : "warning",
      title: `${nextActive ? "Aktifkan" : "Nonaktifkan"} Akun`,
      description: `${nextActive ? "Aktifkan" : "Nonaktifkan"} akun ${user.nama}?`,
      confirmText: nextActive ? "Ya, Aktifkan" : "Ya, Nonaktifkan",
      cancelText: "Batal",
    });
    if (!accepted) return;

    setError("");
    setNotice("");
    setSaving(true);
    try {
      const response = await fetch(`${API_URL}/admin/users/${user.id}/status`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token || ""}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ aktif: nextActive }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Status pengguna gagal diperbarui.");
      setNotice(data.message || "Status pengguna berhasil diperbarui.");
      refreshUsers();
    } catch (requestError) {
      setError(requestError instanceof TypeError
        ? "Server tidak dapat dihubungi. Periksa koneksi backend."
        : requestError.message || "Status pengguna gagal diperbarui.");
    } finally {
      setSaving(false);
    }
  }

  async function submitPasswordReset(event) {
    event.preventDefault();
    if (resetPassword !== resetPasswordConfirm) {
      setResetError("Konfirmasi password tidak sama.");
      return;
    }
    setResetError("");
    setNotice("");
    setSaving(true);
    try {
      const response = await fetch(
        `${API_URL}/admin/users/${resettingUser.id}/reset-password`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token || ""}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ password: resetPassword }),
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Gagal mereset password.");
      setResettingUser(null);
      setResetPassword("");
      setResetPasswordConfirm("");
      setResetError("");
      setNotice(data.message || "Password pengguna berhasil direset.");
    } catch (requestError) {
      setResetError(requestError instanceof TypeError
        ? "Server tidak dapat dihubungi. Periksa koneksi backend."
        : requestError.message || "Gagal mereset password.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteUser(user) {
    if (Number(user.can_delete) !== 1 || user.role_kode === "admin") return;
    const accepted = await confirm({
      variant: "delete",
      title: "Hapus Akun",
      description: `Hapus akun "${user.nama}" dari daftar? Akun akan dinonaktifkan, sementara pekerjaan dan seluruh histori tetap disimpan.`,
      confirmText: "Hapus Akun",
      cancelText: "Batal",
    });
    if (!accepted) return;

    setError("");
    setNotice("");
    setDeletingUserId(user.id);
    try {
      const response = await fetch(`${API_URL}/admin/users/${user.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token || ""}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Gagal menghapus pengguna.");
      setNotice(data.message || "Pengguna berhasil dihapus.");
      if (users.length === 1 && page > 1) setPage((current) => current - 1);
      else refreshUsers();
    } catch (requestError) {
      setError(requestError instanceof TypeError
        ? "Server tidak dapat dihubungi. Periksa koneksi backend."
        : requestError.message || "Gagal menghapus pengguna.");
    } finally {
      setDeletingUserId(null);
    }
  }

  async function restoreUser(user) {
    if (user.role_kode === "admin" || !user.deleted_at) return;
    const accepted = await confirm({
      variant: "approve",
      title: "Pulihkan Akun",
      description: `Pulihkan akun "${user.nama}"? Akun akan tetap nonaktif sampai Anda mengaktifkannya kembali.`,
      confirmText: "Ya, Pulihkan",
      cancelText: "Batal",
    });
    if (!accepted) return;

    setError("");
    setNotice("");
    setDeletingUserId(user.id);
    try {
      const response = await fetch(`${API_URL}/admin/users/${user.id}/restore`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token || ""}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Gagal memulihkan akun.");
      setNotice(data.message || "Akun berhasil dipulihkan.");
      if (users.length === 1 && page > 1) setPage((current) => current - 1);
      else refreshUsers();
    } catch (requestError) {
      setError(requestError instanceof TypeError
        ? "Server tidak dapat dihubungi. Periksa koneksi backend."
        : requestError.message || "Gagal memulihkan akun.");
    } finally {
      setDeletingUserId(null);
    }
  }

  return (
    <section className="users-management content-card">
      <div className="users-heading">
        <div>
          <div className="users-title"><ShieldCheck size={21} /><h2>Manajemen Pengguna</h2></div>
          <p>Kelola akun, role, divisi, status akses, dan hubungan supervisor.</p>
        </div>
        <div className="users-heading-actions">
          <button
            className="users-button users-button-primary"
            type="button"
            onClick={openCreateForm}
            disabled={saving || deletingUserId !== null}
          >
            <Plus size={17} /> Tambah pengguna
          </button>
        </div>
      </div>

      {error && <div className="users-message users-message-error" role="alert">{error}</div>}
      {notice && <div className="users-message users-message-success" role="status">{notice}</div>}

      <div className="users-toolbar">
        <label className="users-search">
          <Search size={17} />
          <input
            value={query}
            onChange={(event) => updateFilters(() => setQuery(event.target.value))}
            placeholder="Cari nama, username, atau email..."
            aria-label="Cari pengguna"
          />
        </label>
        <select
          value={roleFilter}
          onChange={(event) => updateFilters(() => setRoleFilter(event.target.value))}
          aria-label="Filter berdasarkan role"
        >
          <option value="">Semua role</option>
          {roles.map((role) => <option key={role.id} value={role.id}>{role.nama}</option>)}
        </select>
        <select
          value={divisionFilter}
          onChange={(event) => updateFilters(() => setDivisionFilter(event.target.value))}
          aria-label="Filter berdasarkan divisi"
        >
          <option value="">Semua divisi</option>
          {divisionFilters.map((division) => (
            <option key={division.id} value={division.id}>{division.nama}</option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(event) => updateFilters(() => setStatusFilter(event.target.value))}
          aria-label="Filter berdasarkan status"
        >
          <option value="all">Semua status</option>
          <option value="active">Aktif</option>
          <option value="inactive">Nonaktif</option>
          <option value="deleted">Terhapus</option>
        </select>
      </div>

      <div className="users-results-bar">
        <span>{loading ? "Memuat data pengguna..." : `${pagination.total.toLocaleString("id-ID")} pengguna`}</span>
        <label>
          Baris per halaman
          <select
            value={pageSize}
            onChange={(event) => {
              const nextPageSize = Number(event.target.value);
              updateFilters(() => {
                setPageSize(nextPageSize);
                setPage(1);
              });
            }}
          >
            {[10, 25, 50].map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
      </div>

      <div className="users-table-wrap">
        <table className="users-table">
          <thead>
            <tr>
              <th>Nama / Akun</th><th>Role</th><th>Divisi</th><th>Supervisor</th>
              <th>Status</th><th>Login terakhir</th><th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td className="users-empty" colSpan="7">Memuat data pengguna...</td></tr>
            ) : users.length === 0 ? (
              <tr><td className="users-empty" colSpan="7">Tidak ada pengguna yang sesuai dengan filter.</td></tr>
            ) : users.map((user) => (
              <tr key={user.id}>
                <td>
                  <strong>{user.nama}</strong>
                  <span className="users-subtext">{user.username}</span>
                  {user.email && <span className="users-subtext">{user.email}</span>}
                </td>
                <td><span className="users-role-badge">{user.role_nama}</span></td>
                <td>{user.divisi_nama || "-"}</td>
                <td>{user.supervisor_nama || "-"}</td>
                <td>
                  <span className={`users-status ${user.deleted_at ? "is-deleted" : Number(user.aktif) === 1 ? "is-active" : "is-inactive"}`}>
                    {user.deleted_at ? "Terhapus" : Number(user.aktif) === 1 ? "Aktif" : "Nonaktif"}
                  </span>
                </td>
                <td>{formatDateTime(user.last_login_at)}</td>
                <td>
                  <div className="users-row-actions">
                    <button className="users-action-detail" type="button" onClick={() => setDetailUser(user)} aria-label={`Detail ${user.nama}`} title="Detail">
                      <Eye size={15} />
                    </button>
                    {user.deleted_at ? (
                      user.role_kode !== "admin" && (
                        <button
                          className="users-action-restore"
                          type="button"
                          onClick={() => restoreUser(user)}
                          disabled={saving || deletingUserId !== null}
                          aria-label={`Pulihkan ${user.nama}`}
                          title="Pulihkan akun (tetap nonaktif)"
                        >
                          <RotateCcw size={14} />
                          {deletingUserId === user.id ? "Memulihkan..." : ""}
                        </button>
                      )
                    ) : (
                      <>
                        <button className="users-action-edit" type="button" onClick={() => openEditForm(user)} disabled={saving} aria-label={`Ubah ${user.nama}`} title="Ubah">
                          <Pencil size={14} />
                        </button>
                        <button className="users-action-reset" type="button" onClick={() => { setResettingUser(user); setResetPassword(""); setResetPasswordConfirm(""); setResetError(""); setError(""); }} disabled={saving} aria-label={`Reset password ${user.nama}`} title="Reset password">
                          <KeyRound size={14} />
                        </button>
                        <button
                          className={`users-action-toggle ${Number(user.aktif) === 1 ? "deactivate" : "activate"}`}
                          type="button"
                          onClick={() => toggleUserStatus(user)}
                          disabled={saving || deletingUserId !== null || String(user.id) === String(currentUserId)}
                          title={String(user.id) === String(currentUserId) ? "Akun yang sedang digunakan tidak dapat diubah statusnya" : undefined}
                        >
                          {Number(user.aktif) === 1 ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                        {user.role_kode !== "admin" && (
                          <button
                            className="users-action-delete"
                            type="button"
                            onClick={() => deleteUser(user)}
                            disabled={saving || deletingUserId !== null || Number(user.can_delete) !== 1 || String(user.id) === String(currentUserId)}
                            title={String(user.id) === String(currentUserId) ? "Akun yang sedang digunakan tidak dapat dihapus" : user.delete_block_reason || "Hapus pengguna; histori tetap disimpan"}
                            aria-label={`Hapus pengguna ${user.nama}`}
                          >
                            <Trash2 size={14} />
                            {deletingUserId === user.id ? "Menghapus..." : ""}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="users-pagination">
        <span>
          {pagination.total === 0
            ? "Tidak ada data"
            : `Menampilkan ${(pagination.page - 1) * pagination.pageSize + 1}–${Math.min(pagination.page * pagination.pageSize, pagination.total)} dari ${pagination.total.toLocaleString("id-ID")}`}
        </span>
        <div>
          <button type="button" className="users-button users-button-secondary" onClick={() => { setLoading(true); setPage((current) => Math.max(1, current - 1)); }} disabled={loading || page <= 1}>Sebelumnya</button>
          <strong>Halaman {pagination.page} dari {pagination.totalPages}</strong>
          <button type="button" className="users-button users-button-secondary" onClick={() => { setLoading(true); setPage((current) => Math.min(pagination.totalPages, current + 1)); }} disabled={loading || page >= pagination.totalPages}>Berikutnya</button>
        </div>
      </div>

      {editingUser !== null || (!editingUser && form.roleId) ? (
        <div className="users-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeForm();
        }}>
          <section className="users-modal" role="dialog" aria-modal="true" aria-labelledby="users-modal-title">
            <div className="users-modal-heading">
              <div><h2 id="users-modal-title">{editingUser ? "Ubah pengguna" : "Tambah pengguna"}</h2><p>Pengaturan akses disimpan pada akun SIMON.</p></div>
              <button className="users-close-button" type="button" onClick={closeForm} aria-label="Tutup formulir" disabled={saving}><X size={20} /></button>
            </div>
            <form className="users-form" onSubmit={saveUser}>
              <label>Nama lengkap<input name="nama" value={form.nama} onChange={updateField} maxLength={100} required /></label>
              <label>Username<input name="username" value={form.username} onChange={updateField} minLength={3} maxLength={50} required /></label>
              <label>Email <span>Opsional</span><input name="email" type="email" value={form.email} onChange={updateField} maxLength={150} /></label>
              <label>Role
                <select name="roleId" value={form.roleId} onChange={updateField} required>
                  <option value="" disabled>Pilih role</option>
                  {roles.map((role) => <option key={role.id} value={role.id}>{role.nama}</option>)}
                </select>
              </label>
              <label>
                Divisi {divisionRequired ? <b className="users-required">*</b> : <span>Opsional sesuai aturan role</span>}
                <select name="divisiId" value={form.divisiId} onChange={updateField} required={divisionRequired}>
                  <option value="">Tidak ditentukan</option>
                  {divisions.map((division) => <option key={division.id} value={division.id}>{division.nama} ({division.kode})</option>)}
                </select>
              </label>
              {selectedRoleCode !== "supervisor" && (
                <label>
                  Supervisor {supervisorRequired ? <b className="users-required">*</b> : <span>Opsional jika diatur saat ini</span>}
                  <select name="supervisorId" value={form.supervisorId} onChange={updateField} required={supervisorRequired}>
                    <option value="">Tidak ditentukan</option>
                    {availableSupervisors.map((supervisor) => (
                      <option key={supervisor.id} value={supervisor.id}>{supervisor.nama} (@{supervisor.username})</option>
                    ))}
                  </select>
                  {form.divisiId && availableSupervisors.length === 0 && <small className="users-field-hint">Tidak ada Supervisor aktif pada divisi ini.</small>}
                </label>
              )}
              <label>
                Password {editingUser ? <span>Kosongkan jika tidak diubah</span> : <b className="users-required">*</b>}
                <input name="password" type="password" value={form.password} onChange={updateField} minLength={8} maxLength={128} autoComplete="new-password" required={!editingUser} />
              </label>
              <label className="users-checkbox"><input name="aktif" type="checkbox" checked={form.aktif} onChange={updateField} />Akun aktif dan dapat login</label>
              <div className="users-form-actions">
                <button className="users-button users-button-secondary" type="button" onClick={closeForm} disabled={saving}>Batal</button>
                <button className="users-button users-button-primary" type="submit" disabled={saving}>{saving ? "Menyimpan..." : "Simpan pengguna"}</button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {detailUser && (
        <div className="users-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setDetailUser(null);
        }}>
          <section className="users-modal users-detail-modal" role="dialog" aria-modal="true" aria-labelledby="users-detail-title">
            <div className="users-modal-heading">
              <div><h2 id="users-detail-title">Detail Pengguna</h2><p>Informasi akun dan status akses.</p></div>
              <button className="users-close-button" type="button" onClick={() => setDetailUser(null)} aria-label="Tutup detail"><X size={20} /></button>
            </div>
            <div className="users-detail-profile"><span><UserRound size={24} /></span><div><strong>{detailUser.nama}</strong><small>{detailUser.role_nama}</small></div></div>
            <dl className="users-detail-grid">
              <div><dt>Username</dt><dd>{detailUser.username || "-"}</dd></div>
              <div><dt>Email</dt><dd>{detailUser.email || "-"}</dd></div>
              <div><dt>Role</dt><dd>{detailUser.role_nama || "-"}</dd></div>
              <div><dt>Divisi</dt><dd>{detailUser.divisi_nama || "-"}</dd></div>
              <div><dt>Supervisor</dt><dd>{detailUser.supervisor_nama || "-"}</dd></div>
              <div><dt>Status akun</dt><dd><span className={`users-status ${detailUser.deleted_at ? "is-deleted" : Number(detailUser.aktif) === 1 ? "is-active" : "is-inactive"}`}>{detailUser.deleted_at ? "Terhapus" : Number(detailUser.aktif) === 1 ? "Aktif" : "Nonaktif"}</span></dd></div>
              <div><dt>Login terakhir</dt><dd>{formatDateTime(detailUser.last_login_at)}</dd></div>
              <div><dt>Akun dibuat</dt><dd>{formatDateTime(detailUser.created_at)}</dd></div>
            </dl>
          </section>
        </div>
      )}

      {resettingUser && (
        <div className="users-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !saving) setResettingUser(null);
        }}>
          <section className="users-modal users-reset-modal" role="dialog" aria-modal="true" aria-labelledby="users-reset-title">
            <div className="users-modal-heading">
              <div><h2 id="users-reset-title">Reset Password</h2><p>Atur password baru untuk {resettingUser.nama}.</p></div>
              <button className="users-close-button" type="button" onClick={() => setResettingUser(null)} aria-label="Tutup reset password" disabled={saving}><X size={20} /></button>
            </div>
            <form className="users-form users-reset-form" onSubmit={submitPasswordReset}>
              {resetError && <div className="users-message users-message-error users-reset-error" role="alert">{resetError}</div>}
              <label>Password baru<input type="password" value={resetPassword} onChange={(event) => setResetPassword(event.target.value)} minLength={8} maxLength={128} autoComplete="new-password" required /></label>
              <label>Konfirmasi password<input type="password" value={resetPasswordConfirm} onChange={(event) => setResetPasswordConfirm(event.target.value)} minLength={8} maxLength={128} autoComplete="new-password" required /></label>
              <div className="users-form-actions">
                <button className="users-button users-button-secondary" type="button" onClick={() => setResettingUser(null)} disabled={saving}>Batal</button>
                <button className="users-button users-button-primary" type="submit" disabled={saving}>{saving ? "Menyimpan..." : "Reset password"}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}
