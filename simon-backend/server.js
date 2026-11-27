
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import multer from "multer";
import { pool } from "./db.js";

dotenv.config();

const app = express();
const progressUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter(req, file, callback) {
    const allowedTypes = new Map([
      [".pdf", ["application/pdf"]],
      [".docx", ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"]],
      [".xlsx", ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"]],
      [".jpg", ["image/jpeg"]],
      [".jpeg", ["image/jpeg"]],
      [".png", ["image/png"]],
    ]);
    const extension = path.extname(file.originalname).toLowerCase();
    const allowedMimeTypes = allowedTypes.get(extension);
    if (!allowedMimeTypes?.includes(file.mimetype)) {
      return callback(new Error("Format lampiran harus PDF, DOCX, XLSX, JPG, atau PNG."));
    }
    return callback(null, true);
  },
});
const backendDirectory = path.dirname(fileURLToPath(import.meta.url));
const progressUploadDirectory = path.join(backendDirectory, "uploads", "progress");

function parseProgressUpload(req, res, next) {
  progressUpload.single("lampiran")(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError) {
      return res.status(400).json({
        message: error.code === "LIMIT_FILE_SIZE"
          ? "Ukuran lampiran maksimal 10 MB."
          : "Lampiran tidak valid atau melebihi batas yang diizinkan."
      });
    }
    return res.status(400).json({ message: error.message });
  });
}

const frontendOrigins = (process.env.FRONTEND_URL || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim());

app.use(cors({
  origin(origin, callback) {
    const isViteLoopbackOrigin =
      typeof origin === "string" &&
      /^http:\/\/(localhost|127\.0\.0\.1|\[::1\]):517[3-9]$/.test(origin);

    if (!origin || frontendOrigins.includes(origin) || isViteLoopbackOrigin) {
      return callback(null, true);
    }

    return callback(null, false);
  }
}));
app.use(express.json());

app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", database: "connected" });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      status: "error",
      message: "Database tidak dapat dihubungi"
    });
  }
});

async function requireAdmin(req, res, next) {
  const authorization = req.get("Authorization") || "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!token) {
    return res.status(401).json({ message: "Token autentikasi diperlukan." });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (!payload || typeof payload !== "object" || !payload.id) {
      return res.status(401).json({ message: "Token autentikasi tidak valid." });
    }

    const [users] = await pool.execute(
      `SELECT u.id
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.id = ? AND u.aktif = 1 AND u.deleted_at IS NULL AND r.kode = 'admin'
       LIMIT 1`,
      [payload.id]
    );

    if (!users.length) {
      return res.status(403).json({
        message: "Akses hanya tersedia untuk administrator aktif."
      });
    }

    req.adminUserId = Number(users[0].id);
    return next();
  } catch (error) {
    if (
      error.name === "JsonWebTokenError" ||
      error.name === "TokenExpiredError"
    ) {
      return res.status(401).json({ message: "Token autentikasi tidak valid atau kedaluwarsa." });
    }

    console.error("Admin authorization error:", error);
    return res.status(500).json({
      message: "Terjadi kesalahan saat memeriksa hak akses administrator."
    });
  }
}

async function requirePlanner(req, res, next) {
  const authorization = req.get("Authorization") || "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!token) {
    return res.status(401).json({ message: "Token autentikasi diperlukan." });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (!payload || typeof payload !== "object" || !payload.id) {
      return res.status(401).json({ message: "Token autentikasi tidak valid." });
    }

    const [users] = await pool.execute(
      `SELECT u.id, u.divisi_id
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.id = ? AND u.aktif = 1 AND u.deleted_at IS NULL AND r.kode = 'planner'
       LIMIT 1`,
      [payload.id]
    );

    if (!users.length) {
      return res.status(403).json({
        message: "Akses hanya tersedia untuk planner aktif."
      });
    }

    if (!users[0].divisi_id) {
      return res.status(403).json({
        message: "Akun Planner harus ditetapkan ke divisi terlebih dahulu."
      });
    }

    req.plannerUserId = Number(users[0].id);
    req.plannerDivisionId = Number(users[0].divisi_id);
    return next();
  } catch (error) {
    if (
      error.name === "JsonWebTokenError" ||
      error.name === "TokenExpiredError"
    ) {
      return res.status(401).json({
        message: "Token autentikasi tidak valid atau kedaluwarsa."
      });
    }

    console.error("Planner authorization error:", error);
    return res.status(500).json({
      message: "Terjadi kesalahan saat memeriksa hak akses planner."
    });
  }
}

async function requireStaff(req, res, next) {
  const authorization = req.get("Authorization") || "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!token) {
    return res.status(401).json({ message: "Token autentikasi diperlukan." });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (!payload || typeof payload !== "object" || !payload.id) {
      return res.status(401).json({ message: "Token autentikasi tidak valid." });
    }

    const [users] = await pool.execute(
      `SELECT u.id
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.id = ? AND u.aktif = 1 AND u.deleted_at IS NULL AND r.kode = 'staff'
       LIMIT 1`,
      [payload.id]
    );

    if (!users.length) {
      return res.status(403).json({
        message: "Akses hanya tersedia untuk staff aktif."
      });
    }

    req.staffUserId = Number(users[0].id);
    return next();
  } catch (error) {
    if (
      error.name === "JsonWebTokenError" ||
      error.name === "TokenExpiredError"
    ) {
      return res.status(401).json({
        message: "Token autentikasi tidak valid atau kedaluwarsa."
      });
    }

    console.error("Staff authorization error:", error);
    return res.status(500).json({
      message: "Terjadi kesalahan saat memeriksa hak akses staff."
    });
  }
}

async function requireSupervisor(req, res, next) {
  const authorization = req.get("Authorization") || "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!token) {
    return res.status(401).json({ message: "Token autentikasi diperlukan." });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (!payload || typeof payload !== "object" || !payload.id) {
      return res.status(401).json({ message: "Token autentikasi tidak valid." });
    }

    const [users] = await pool.execute(
      `SELECT u.id, u.divisi_id
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.id = ? AND u.aktif = 1 AND u.deleted_at IS NULL AND r.kode = 'supervisor'
       LIMIT 1`,
      [payload.id]
    );

    if (!users.length) {
      return res.status(403).json({
        message: "Akses hanya tersedia untuk supervisor aktif."
      });
    }

    if (!users[0].divisi_id) {
      return res.status(403).json({
        message: "Akun Supervisor harus ditetapkan ke divisi terlebih dahulu."
      });
    }

    req.supervisorUserId = Number(users[0].id);
    req.supervisorDivisionId = Number(users[0].divisi_id);
    return next();
  } catch (error) {
    if (
      error.name === "JsonWebTokenError" ||
      error.name === "TokenExpiredError"
    ) {
      return res.status(401).json({
        message: "Token autentikasi tidak valid atau kedaluwarsa."
      });
    }

    console.error("Supervisor authorization error:", error);
    return res.status(500).json({
      message: "Terjadi kesalahan saat memeriksa hak akses supervisor."
    });
  }
}

async function requireEvaluator(req, res, next) {
  const authorization = req.get("Authorization") || "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!token) {
    return res.status(401).json({ message: "Token autentikasi diperlukan." });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (!payload || typeof payload !== "object" || !payload.id) {
      return res.status(401).json({ message: "Token autentikasi tidak valid." });
    }

    const [users] = await pool.execute(
      `SELECT u.id
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.id = ? AND u.aktif = 1 AND u.deleted_at IS NULL AND r.kode = 'evaluator'
       LIMIT 1`,
      [payload.id]
    );

    if (!users.length) {
      return res.status(403).json({
        message: "Akses hanya tersedia untuk evaluator aktif."
      });
    }

    req.evaluatorUserId = Number(users[0].id);
    return next();
  } catch (error) {
    if (
      error.name === "JsonWebTokenError" ||
      error.name === "TokenExpiredError"
    ) {
      return res.status(401).json({
        message: "Token autentikasi tidak valid atau kedaluwarsa."
      });
    }

    console.error("Evaluator authorization error:", error);
    return res.status(500).json({
      message: "Terjadi kesalahan saat memeriksa hak akses evaluator."
    });
  }
}

function parseNullableId(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : NaN;
}

function validEmail(value) {
  return typeof value === "string" &&
    value.length <= 150 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function validDateOnly(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function calendarDayDuration(startDate, endDate) {
  if (!validDateOnly(startDate) || !validDateOnly(endDate) || endDate < startDate) {
    return null;
  }
  return Math.max(1, Math.floor(
    (Date.parse(`${endDate}T00:00:00.000Z`) -
      Date.parse(`${startDate}T00:00:00.000Z`)) / 86400000
  ));
}

async function hasManualRencanaColumn() {
  const [columns] = await pool.execute(
    `SELECT 1
     FROM information_schema.columns
     WHERE table_schema = DATABASE()
       AND table_name = 'rencana_pekerjaan'
       AND column_name = 'rencana'
     LIMIT 1`
  );
  return columns.length > 0;
}

async function hasJobEvaluatorColumn(database = pool) {
  const [columns] = await database.execute(
    `SELECT 1
     FROM information_schema.columns
     WHERE table_schema = DATABASE()
       AND table_name = 'pekerjaan'
       AND column_name = 'evaluator_id'
     LIMIT 1`
  );
  return columns.length > 0;
}

async function hasEvaluationScoreSnapshotColumns(database = pool) {
  const [columns] = await database.execute(
    `SELECT COUNT(*) AS available
     FROM information_schema.columns
     WHERE table_schema = DATABASE()
       AND table_name = 'evaluasi_nilai'
       AND column_name IN ('kriteria_nama_snapshot', 'bobot_snapshot')`
  );
  return Number(columns[0]?.available) === 2;
}

const adminResources = {
  divisi: {
    label: "Divisi",
    table: "divisi",
    key: "id",
    columns: ["id", "kode", "nama", "aktif"],
    fields: [
      { name: "kode", label: "Kode", type: "text", required: true, maxLength: 20 },
      { name: "nama", label: "Nama divisi", type: "text", required: true, maxLength: 150 },
      { name: "aktif", label: "Aktif", type: "boolean", default: 1 }
    ],
    deletable: true
  },
  fungsi: {
    label: "Fungsi",
    table: "fungsi",
    key: "id",
    columns: ["id", "nama", "aktif"],
    fields: [
      { name: "nama", label: "Nama fungsi", type: "text", required: true, maxLength: 150 },
      { name: "aktif", label: "Aktif", type: "boolean", default: 1 }
    ],
    deletable: true
  },
  jenis_pekerjaan: {
    label: "Jenis",
    table: "jenis_pekerjaan",
    key: "id",
    columns: ["id", "kode", "nama", "keterangan", "aktif", "jumlah_rencana", "jumlah_pekerjaan"],
    fields: [
      { name: "kode", label: "Kode", type: "text", required: true, maxLength: 30 },
      { name: "nama", label: "Nama jenis", type: "text", required: true, maxLength: 150 },
      { name: "keterangan", label: "Keterangan", type: "textarea", maxLength: 255 },
      { name: "aktif", label: "Aktif", type: "boolean", default: 1 }
    ],
    deletable: false
  },
  tahapan: {
    label: "Tahapan",
    table: "tahapan",
    key: "id",
    columns: ["id", "kode", "nama", "urutan", "aktif"],
    fields: [
      { name: "kode", label: "Kode", type: "text", required: true, maxLength: 30 },
      { name: "nama", label: "Nama tahapan", type: "text", required: true, maxLength: 100 },
      { name: "urutan", label: "Urutan", type: "number", required: true, min: 1, max: 255 },
      { name: "aktif", label: "Aktif", type: "boolean", default: 1 }
    ],
    deletable: true
  },
  prioritas: {
    label: "Prioritas",
    table: "prioritas",
    key: "id",
    columns: ["id", "nama"],
    fields: [
      { name: "id", label: "ID prioritas", type: "number", required: true, integer: true, min: 1, max: 255, immutable: true },
      { name: "nama", label: "Nama prioritas", type: "text", required: true, maxLength: 50 }
    ],
    deletable: true
  },
  roles: {
    label: "Role",
    table: "roles",
    key: "id",
    columns: ["id", "kode", "nama", "deskripsi"],
    fields: [
      { name: "kode", label: "Kode role", type: "text", required: true, maxLength: 20, immutable: true },
      { name: "nama", label: "Nama role", type: "text", required: true, maxLength: 100, immutable: true },
      { name: "deskripsi", label: "Deskripsi", type: "textarea", maxLength: 255 }
    ],
    editOnly: true,
    deletable: false,
    protectedCodes: ["admin", "planner", "supervisor", "staff", "evaluator"]
  },
  pengaturan: {
    label: "Pengaturan Sistem",
    table: "pengaturan",
    key: "kunci",
    columns: ["kunci", "nilai", "keterangan", "updated_at"],
    fields: [
      { name: "kunci", label: "Kunci", type: "text", required: true, maxLength: 50, immutable: true },
      { name: "nilai", label: "Nilai", type: "text", required: true, maxLength: 255 },
      { name: "keterangan", label: "Keterangan", type: "text", maxLength: 255 }
    ]
  },
  rencana_pekerjaan: {
    label: "Rencana Pekerjaan",
    table: "rencana_pekerjaan",
    key: "id",
    columns: ["id", "rencana", "judul", "prioritas_nama", "jenis_nama", "fungsi_nama", "dasar_permintaan", "tahun_rencana", "tgl_rencana_mulai", "tgl_rencana_selesai", "durasi_hari", "pic_nama", "pengelola_id", "pengelola_nama", "divisi_nama", "status"],
    fields: [
      { name: "pengelola_id", label: "Planner Penanggung Jawab", type: "lookup", lookup: "planner", required: true },
      { name: "rencana", label: "Rencana", type: "text", required: true, maxLength: 255 },
      { name: "rencana_asal_id", label: "Rencana asal", type: "lookup", lookup: "rencana_pekerjaan" },
      { name: "tipe_rencana", label: "Tipe rencana", type: "select", required: true, options: ["plan", "extra", "special"], default: "plan" },
      { name: "tahun_plan", label: "Tahun plan", type: "number", integer: true, min: 2000, max: 2200 },
      { name: "jangka", label: "Jangka", type: "select", required: true, options: ["jangka_pendek", "bulanan", "tahunan"], default: "tahunan" },
      { name: "jenis_id", label: "Jenis", type: "lookup", lookup: "jenis_pekerjaan", required: true },
      { name: "fungsi_id", label: "Fungsi", type: "lookup", lookup: "fungsi" },
      { name: "prioritas_id", label: "Prioritas", type: "lookup", lookup: "prioritas", required: true },
      { name: "judul", label: "Judul", type: "text", required: true, maxLength: 500 },
      { name: "ruang_lingkup", label: "Ruang lingkup", type: "textarea" },
      { name: "target", label: "Target", type: "textarea" },
      { name: "dasar_permintaan", label: "Dasar Permintaan", type: "textarea" },
      { name: "media_permintaan", label: "Media permintaan", type: "select", options: ["email", "surat", "whatsapp", "lisan", "rapat", "hardcopy", "lainnya"] },
      { name: "tgl_rencana_mulai", label: "Tanggal Rencana Mulai", type: "date", required: true },
      { name: "tgl_rencana_selesai", label: "Tanggal Rencana Selesai", type: "date", required: true },
      { name: "durasi_hari", label: "Durasi (hari)", type: "number", integer: true, min: 1, max: 65535 },
      { name: "pic_awal_id", label: "PIC Awal", type: "lookup", lookup: "staff" },
      { name: "status", label: "Status", type: "select", options: ["draft", "menunggu_review", "revisi", "disetujui", "berjalan", "selesai", "dibatalkan"], default: "draft", immutable: true },
      { name: "alasan_batal", label: "Alasan batal", type: "text", maxLength: 255 }
    ],
    createdByField: "pengelola_id"
  },
  pekerjaan: {
    label: "Pekerjaan",
    table: "pekerjaan",
    key: "id",
    columns: ["id", "kode", "nama_pekerjaan", "penanggung_jawab_id", "supervisor_id", "deadline", "progres_terverifikasi", "status"],
    fields: [
      { name: "kode", label: "Kode pekerjaan", type: "text", required: true, maxLength: 30 },
      { name: "rencana_id", label: "Rencana", type: "lookup", lookup: "rencana_pekerjaan" },
      { name: "pekerjaan_induk_id", label: "Pekerjaan induk", type: "lookup", lookup: "pekerjaan" },
      { name: "jenis_id", label: "Jenis", type: "lookup", lookup: "jenis_pekerjaan", required: true },
      { name: "fungsi_id", label: "Fungsi", type: "lookup", lookup: "fungsi" },
      { name: "divisi_id", label: "Divisi", type: "lookup", lookup: "divisi" },
      { name: "prioritas_id", label: "Prioritas", type: "lookup", lookup: "prioritas", required: true },
      { name: "nama_pekerjaan", label: "Nama pekerjaan", type: "text", required: true, maxLength: 500 },
      { name: "deskripsi", label: "Deskripsi", type: "textarea" },
      { name: "dasar_permintaan", label: "Dasar permintaan", type: "textarea" },
      { name: "media_permintaan", label: "Media permintaan", type: "select", options: ["email", "surat", "whatsapp", "lisan", "rapat", "hardcopy", "lainnya"] },
      { name: "penanggung_jawab_id", label: "Penanggung jawab", type: "lookup", lookup: "staff", required: true },
      { name: "supervisor_id", label: "Supervisor", type: "lookup", lookup: "supervisor", required: true },
      { name: "tgl_mulai", label: "Tanggal mulai", type: "date", required: true },
      { name: "deadline", label: "Tenggat", type: "date", required: true },
      { name: "status", label: "Status", type: "select", required: true, options: ["belum_dimulai", "berjalan", "tertunda", "menunggu_evaluasi", "selesai", "dibatalkan"], default: "belum_dimulai" },
      { name: "alasan_batal", label: "Alasan batal", type: "text", maxLength: 255 },
      { name: "nomor_dokumen", label: "Nomor dokumen", type: "text", maxLength: 100 }
    ],
    createdBy: true,
    tracksStatus: true,
    readOnly: true,
    deletable: false
  },
  pekerjaan_tahapan: {
    label: "Tahapan Pekerjaan",
    table: "pekerjaan_tahapan",
    key: "id",
    columns: ["id", "pekerjaan_id", "tahapan_id", "tanggal", "catatan"],
    fields: [
      { name: "pekerjaan_id", label: "Pekerjaan", type: "lookup", lookup: "pekerjaan", required: true },
      { name: "tahapan_id", label: "Tahapan", type: "lookup", lookup: "tahapan", required: true },
      { name: "tanggal", label: "Tanggal", type: "date", required: true },
      { name: "catatan", label: "Catatan", type: "text", maxLength: 255 }
    ]
  },
  progres_log: {
    label: "Progres & Verifikasi",
    table: "progres_log",
    key: "id",
    columns: ["id", "pekerjaan_id", "tanggal_update", "nilai_progres", "diperbarui_oleh", "status_verifikasi", "diverifikasi_oleh", "tgl_verifikasi"],
    fields: [
      { name: "status_verifikasi", label: "Status verifikasi", type: "select", required: true, options: ["menunggu", "disetujui", "dikembalikan"] },
      { name: "catatan_verifikasi", label: "Catatan verifikasi", type: "textarea" }
    ],
    readOnly: true
  },
  lampiran: {
    label: "Lampiran",
    table: "lampiran",
    key: "id",
    columns: ["id", "pekerjaan_id", "progres_log_id", "nama_file", "mime_type", "ukuran_byte", "diunggah_oleh", "created_at"],
    fields: [],
    readOnly: true
  },
  pekerjaan_status_log: {
    label: "Riwayat Status",
    table: "pekerjaan_status_log",
    key: "id",
    columns: ["id", "pekerjaan_id", "status_lama", "status_baru", "alasan", "diubah_oleh", "created_at"],
    fields: [],
    readOnly: true
  },
  rencana_status_log: {
    label: "Riwayat Status Rencana",
    table: "rencana_status_log",
    key: "id",
    columns: ["id", "rencana_id", "status_lama", "status_baru", "catatan", "diubah_oleh", "created_at"],
    fields: [],
    readOnly: true
  },
  kriteria_evaluasi: {
    label: "Kriteria Evaluasi",
    table: "kriteria_evaluasi",
    key: "id",
    columns: ["id", "nama", "deskripsi", "bobot", "aktif"],
    fields: [
      { name: "nama", label: "Nama kriteria", type: "text", required: true, maxLength: 150 },
      { name: "deskripsi", label: "Deskripsi", type: "text", maxLength: 255 },
      { name: "bobot", label: "Bobot (%)", type: "number", required: true, min: 0, max: 100, step: "0.01", default: 0, immutable: true },
      { name: "aktif", label: "Aktif", type: "boolean", default: 0, immutable: true }
    ],
    deletable: false
  },
  evaluasi_pekerjaan: {
    label: "Evaluasi Pekerjaan",
    table: "evaluasi_pekerjaan",
    key: "id",
    columns: ["id", "pekerjaan_id", "evaluasi_ke", "evaluator_id", "skor_akhir", "tgl_evaluasi", "catatan", "rekomendasi"],
    readOnly: true,
    fields: [
      { name: "pekerjaan_id", label: "Pekerjaan", type: "lookup", lookup: "pekerjaan", required: true },
      { name: "evaluasi_ke", label: "Evaluasi ke", type: "number", required: true, min: 1, max: 255, default: 1 },
      { name: "evaluator_id", label: "Evaluator", type: "lookup", lookup: "evaluator", required: true },
      { name: "skor_akhir", label: "Skor akhir", type: "number", required: true, min: 0, max: 100, step: "0.01" },
      { name: "catatan", label: "Catatan", type: "textarea" },
      { name: "rekomendasi", label: "Rekomendasi", type: "textarea" },
      { name: "tgl_evaluasi", label: "Tanggal evaluasi", type: "date", required: true }
    ]
  },
  evaluasi_nilai: {
    label: "Nilai Kriteria Evaluasi",
    table: "evaluasi_nilai",
    key: "id",
    columns: ["evaluasi_id", "kriteria_id", "skor", "catatan"],
    readOnly: true,
    fields: [
      { name: "evaluasi_id", label: "Evaluasi", type: "lookup", lookup: "evaluasi_pekerjaan", required: true },
      { name: "kriteria_id", label: "Kriteria", type: "lookup", lookup: "kriteria_evaluasi", required: true },
      { name: "skor", label: "Skor", type: "number", required: true, min: 0, max: 100, step: "0.01" },
      { name: "catatan", label: "Catatan", type: "text", maxLength: 255 }
    ],
    composite: ["evaluasi_id", "kriteria_id"]
  },
  notifikasi: {
    label: "Notifikasi",
    table: "notifikasi",
    key: "id",
    columns: ["id", "user_id", "tipe", "pesan", "pekerjaan_id", "rencana_id", "dibaca_at", "created_at"],
    fields: [
      { name: "user_id", label: "Penerima", type: "lookup", lookup: "users", required: true },
      { name: "pekerjaan_id", label: "Pekerjaan", type: "lookup", lookup: "pekerjaan" },
      { name: "rencana_id", label: "Rencana", type: "lookup", lookup: "rencana_pekerjaan" },
      { name: "tipe", label: "Tipe", type: "select", required: true, options: ["lewat_deadline", "mendekati_deadline", "perlu_verifikasi", "progres_dikembalikan", "menunggu_evaluasi", "rencana_baru"] },
      { name: "pesan", label: "Pesan", type: "text", required: true, maxLength: 255 },
      { name: "dibaca_at", label: "Waktu dibaca", type: "datetime" }
    ]
  }
};

const adminLookups = {
  planner: `SELECT u.id, CONCAT(u.nama, ' — ', d.nama) AS label, u.divisi_id
            FROM users u
            JOIN roles r ON r.id = u.role_id
            JOIN divisi d ON d.id = u.divisi_id
            WHERE r.kode = 'planner' AND u.aktif = 1 AND u.deleted_at IS NULL
            ORDER BY d.nama, u.nama`,
  rencana_pekerjaan: "SELECT id, CONCAT(id, ' — ', judul) AS label FROM rencana_pekerjaan ORDER BY id DESC LIMIT 500",
  pekerjaan: "SELECT id, CONCAT(kode, ' — ', nama_pekerjaan) AS label FROM pekerjaan ORDER BY id DESC LIMIT 500",
  jenis_pekerjaan: "SELECT id, CONCAT(kode, ' — ', nama) AS label, aktif FROM jenis_pekerjaan ORDER BY aktif DESC, nama",
  fungsi: "SELECT id, nama AS label FROM fungsi WHERE aktif = 1 ORDER BY nama",
  divisi: "SELECT id, CONCAT(kode, ' — ', nama) AS label FROM divisi WHERE aktif = 1 ORDER BY nama",
  prioritas: "SELECT id, nama AS label FROM prioritas ORDER BY id",
  tahapan: "SELECT id, CONCAT(urutan, ' — ', nama) AS label FROM tahapan WHERE aktif = 1 ORDER BY urutan",
  staff: `SELECT u.id, CONCAT(u.nama, ' — ', u.username) AS label, u.divisi_id FROM users u
          JOIN roles r ON r.id = u.role_id WHERE r.kode = 'staff' AND u.aktif = 1
            AND u.deleted_at IS NULL ORDER BY u.nama`,
  supervisor: `SELECT u.id, CONCAT(u.nama, ' — ', u.username) AS label FROM users u
                JOIN roles r ON r.id = u.role_id WHERE r.kode = 'supervisor' AND u.aktif = 1 ORDER BY u.nama`,
  evaluator: `SELECT u.id, CONCAT(u.nama, ' — ', u.username) AS label FROM users u
               JOIN roles r ON r.id = u.role_id WHERE r.kode = 'evaluator' AND u.aktif = 1 ORDER BY u.nama`,
  users: `SELECT u.id, CONCAT(u.nama, ' — ', u.username) AS label FROM users u
          WHERE u.aktif = 1 ORDER BY u.nama`,
  evaluasi_pekerjaan: `SELECT id, CONCAT('Evaluasi #', id, ' — ', skor_akhir) AS label
                       FROM evaluasi_pekerjaan ORDER BY id DESC LIMIT 500`,
  kriteria_evaluasi: "SELECT id, CONCAT(nama, ' — ', bobot, '%') AS label FROM kriteria_evaluasi WHERE aktif = 1 ORDER BY nama"
};

app.get("/api/admin/dashboard", requireAdmin, async (req, res) => {
  const divisionId = parseNullableId(req.query.divisiId);
  const year = parseNullableId(req.query.year);
  if (Number.isNaN(divisionId) || Number.isNaN(year) ||
      (year !== null && (year < 2000 || year > 2200))) {
    return res.status(400).json({ message: "Filter divisi atau tahun tidak valid." });
  }

  const taskFilters = "(? IS NULL OR pk.divisi_id = ?) AND (? IS NULL OR YEAR(pk.tgl_mulai) = ?)";
  const taskParams = [divisionId, divisionId, year, year];
  try {
    const [[work]] = await pool.execute(
      `SELECT
         COUNT(*) AS totalRegulasi,
         COALESCE(SUM(pk.status IN ('belum_dimulai','berjalan','tertunda','menunggu_evaluasi')),0) AS dalamProses,
         COALESCE(SUM(pk.status = 'selesai'),0) AS selesai,
         COALESCE(SUM(pk.status NOT IN ('selesai','dibatalkan') AND pk.deadline < CURDATE()),0) AS terlambat,
         COALESCE(SUM(pk.status <> 'dibatalkan'),0) AS totalNonCancelled,
         COALESCE(SUM(pk.status = 'belum_dimulai'),0) AS belumDimulai,
         COALESCE(SUM(pk.status = 'berjalan'),0) AS berjalan,
         COALESCE(SUM(pk.status = 'tertunda'),0) AS tertunda,
         COALESCE(SUM(pk.status = 'menunggu_evaluasi'),0) AS menungguEvaluasi,
         COALESCE(SUM(pk.status = 'dibatalkan'),0) AS dibatalkan
       FROM pekerjaan pk
       WHERE ${taskFilters}`,
      taskParams
    );

    const [[counts]] = await pool.execute(
      `SELECT
         (SELECT COUNT(*)
          FROM users u
          WHERE u.deleted_at IS NULL
            AND (? IS NULL OR u.divisi_id = ?)
            AND (? IS NULL OR YEAR(u.created_at) = ?)) AS totalPengguna,
         (SELECT COUNT(*)
          FROM rencana_pekerjaan rp
          JOIN users plan_owner ON plan_owner.id = rp.dibuat_oleh
          WHERE (? IS NULL OR plan_owner.divisi_id = ?)
            AND (? IS NULL OR YEAR(rp.tgl_rencana_mulai) = ?)) AS totalRencana,
         (SELECT COUNT(*)
          FROM evaluasi_pekerjaan ep
          JOIN pekerjaan pk ON pk.id = ep.pekerjaan_id
          WHERE (? IS NULL OR pk.divisi_id = ?)
            AND (? IS NULL OR YEAR(ep.tgl_evaluasi) = ?)) AS totalEvaluasi,
         (SELECT COUNT(*)
          FROM progres_log pl
          JOIN pekerjaan pk ON pk.id = pl.pekerjaan_id
          WHERE pl.status_verifikasi = 'menunggu'
            AND (? IS NULL OR pk.divisi_id = ?)
            AND (? IS NULL OR YEAR(pl.tanggal_update) = ?)) AS menungguVerifikasi`,
      [
        divisionId, divisionId, year, year,
        divisionId, divisionId, year, year,
        divisionId, divisionId, year, year,
        divisionId, divisionId, year, year
      ]
    );

    const [divisions] = await pool.execute(
      "SELECT id, nama FROM divisi WHERE aktif = 1 ORDER BY nama"
    );
    const [years] = await pool.execute(
      `SELECT DISTINCT tahun
       FROM (
         SELECT YEAR(tgl_mulai) AS tahun FROM pekerjaan
         UNION ALL SELECT YEAR(tgl_rencana_mulai) AS tahun
                    FROM rencana_pekerjaan
         UNION ALL SELECT YEAR(created_at) AS tahun FROM users WHERE deleted_at IS NULL
         UNION ALL SELECT YEAR(tgl_evaluasi) AS tahun FROM evaluasi_pekerjaan
       ) available_years
       WHERE tahun IS NOT NULL
       ORDER BY tahun DESC`
    );
    const [divisionSummary] = await pool.execute(
      `SELECT
         COALESCE(d.id, 0) AS divisi_id,
         COALESCE(d.nama, 'Belum ditentukan') AS nama_divisi,
         COUNT(*) AS total_pekerjaan,
         COALESCE(SUM(pk.status = 'selesai'), 0) AS pekerjaan_selesai,
         COALESCE(SUM(pk.status IN ('belum_dimulai','berjalan','tertunda','menunggu_evaluasi')), 0) AS pekerjaan_berjalan,
         COALESCE(SUM(pk.status NOT IN ('selesai','dibatalkan') AND pk.deadline < CURDATE()), 0) AS pekerjaan_terlambat,
         ROUND(
           100 * SUM(pk.status = 'selesai') /
             NULLIF(SUM(pk.status <> 'dibatalkan'), 0),
           1
         ) AS persentase_selesai
       FROM pekerjaan pk
       LEFT JOIN divisi d ON d.id = pk.divisi_id
       WHERE ${taskFilters}
       GROUP BY d.id, d.nama
       ORDER BY nama_divisi`,
      taskParams
    );

    const [[deadlineSettings]] = await pool.execute(
      "SELECT CAST(nilai AS UNSIGNED) AS batas_hari FROM pengaturan WHERE kunci = 'batas_hari_perhatian' LIMIT 1"
    );
    if (!deadlineSettings) {
      throw new Error("Pengaturan batas_hari_perhatian tidak ditemukan.");
    }

    const [deadlines] = await pool.execute(
      `SELECT
         pk.id,
         pk.kode,
         pk.nama_pekerjaan AS nama,
         staff.nama AS staff,
         d.nama AS divisi,
         pk.deadline,
         pk.progres_terverifikasi AS progres,
         CASE
           WHEN pk.deadline < CURDATE() THEN 'Terlambat'
           ELSE 'Mendekati deadline'
         END AS status
       FROM pekerjaan pk
       JOIN users staff ON staff.id = pk.penanggung_jawab_id
       LEFT JOIN divisi d ON d.id = pk.divisi_id
       WHERE pk.status NOT IN ('selesai','dibatalkan')
         AND (pk.deadline < CURDATE()
              OR DATEDIFF(pk.deadline, CURDATE()) BETWEEN 0 AND ?)
         AND ${taskFilters}
       ORDER BY pk.deadline ASC, pk.id DESC
       LIMIT 100`,
      [Number(deadlineSettings.batas_hari), ...taskParams]
    );

    const [recentRegulations] = await pool.execute(
      `SELECT
         pk.id,
         pk.kode,
         pk.nama_pekerjaan AS nama,
         d.nama AS divisi,
         pk.progres_terverifikasi AS progres,
         CASE
           WHEN pk.status NOT IN ('selesai','dibatalkan') AND pk.deadline < CURDATE() THEN 'Terlambat'
           WHEN pk.status = 'selesai' THEN 'Selesai'
           ELSE pk.status
         END AS status
       FROM pekerjaan pk
       LEFT JOIN divisi d ON d.id = pk.divisi_id
       WHERE ${taskFilters}
       ORDER BY pk.updated_at DESC, pk.id DESC
       LIMIT 8`,
      taskParams
    );

    const statusBreakdown = [
      { status: "belum_dimulai", total: work.belumDimulai },
      { status: "berjalan", total: work.berjalan },
      { status: "tertunda", total: work.tertunda },
      { status: "menunggu_evaluasi", total: work.menungguEvaluasi },
      { status: "selesai", total: work.selesai },
      { status: "dibatalkan", total: work.dibatalkan }
    ];

    return res.json({
      ...work,
      ...counts,
      statusBreakdown,
      divisionSummary,
      deadlines,
      recentRegulations,
      divisions,
      years: years.map((item) => item.tahun)
    });
  } catch (error) {
    console.error("Admin dashboard error:", error);
    return res.status(500).json({ message: "Gagal mengambil ringkasan dashboard Admin." });
  }
});

async function savePlannerResource(req, res, resourceName, creating) {
  const resource = adminResources[resourceName];
  const itemId = creating ? null : Number(req.params.id);
  if (!resource || resourceName !== "rencana_pekerjaan") {
    return res.status(404).json({ message: "Data Planner tidak ditemukan." });
  }
  if (!creating && (!Number.isSafeInteger(itemId) || itemId < 1)) {
    return res.status(400).json({ message: "ID data tidak valid." });
  }
  if (resourceName === "rencana_pekerjaan") {
    let columnAvailable;
    try {
      columnAvailable = await hasManualRencanaColumn();
    } catch (error) {
      console.error("Planner schema capability check error:", error);
      return res.status(500).json({ message: "Gagal memeriksa skema rencana pekerjaan." });
    }
    if (!columnAvailable) {
      return res.status(503).json({
        message: "Penyimpanan field Rencana belum tersedia. Migration penambahan kolom Rencana perlu diterapkan oleh Admin sistem."
      });
    }
  }

  const requestBody = resourceName === "rencana_pekerjaan"
    ? { ...req.body, status: creating ? "draft" : req.body?.status || "draft" }
    : req.body;
  if (resourceName === "rencana_pekerjaan") {
    const planLabel = typeof requestBody.rencana === "string"
      ? requestBody.rencana.trim()
      : "";
    if (!planLabel || planLabel.length > 255) {
      return res.status(400).json({
        message: "Rencana wajib diisi (maksimal 255 karakter)."
      });
    }
    requestBody.rencana = planLabel;
    const duration = calendarDayDuration(
      requestBody.tgl_rencana_mulai,
      requestBody.tgl_rencana_selesai
    );
    if (!duration || duration > 65535) {
      return res.status(400).json({
        message: "Tanggal rencana selesai harus sama dengan atau setelah tanggal mulai."
      });
    }
    requestBody.durasi_hari = duration;
  }
  const plannerResource = resourceName === "rencana_pekerjaan"
    ? {
      ...resource,
      fields: resource.fields
        .filter((field) => field.name !== "pengelola_id")
        .map((field) => field.name === "rencana"
          ? { ...field, required: true }
          : field)
    }
    : resource;
  const parsed = parseAdminResourceValues(plannerResource, requestBody, creating);
  if (parsed.error) return res.status(400).json({ message: parsed.error });
  const values = parsed.values;
  if (creating) values.dibuat_oleh = req.plannerUserId;

  let connection;
  let existingPlanTypeId = null;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    if (!creating) {
      const [divisionRows] = await connection.execute(
        `SELECT rp.id, rp.status, rp.jenis_id
         FROM rencana_pekerjaan rp
         JOIN users plan_owner ON plan_owner.id = rp.dibuat_oleh
         WHERE rp.id = ? AND plan_owner.divisi_id = ?
         FOR UPDATE`,
        [itemId, req.plannerDivisionId]
      );
      if (!divisionRows.length) {
        await connection.rollback();
        return res.status(404).json({ message: "Data tidak ditemukan." });
      }
      existingPlanTypeId = Number(divisionRows[0].jenis_id);
      if (!["draft", "revisi"].includes(divisionRows[0].status)) {
        await connection.rollback();
        return res.status(409).json({
          message: "Rencana hanya dapat diubah saat berstatus Draft atau Revisi."
        });
      }
      values.status = divisionRows[0].status;
    }
    if (creating) values.status = "draft";

    const [typeRows] = await connection.execute(
      `SELECT id
       FROM jenis_pekerjaan
       WHERE id = ? AND (aktif = 1 OR id = ?)
       LIMIT 1
       FOR UPDATE`,
      [values.jenis_id, creating ? 0 : existingPlanTypeId]
    );
    if (!typeRows.length) {
      await connection.rollback();
      return res.status(400).json({
        message: "Pilih jenis yang aktif."
      });
    }

    if (values.pic_awal_id !== null) {
      const [staff] = await connection.execute(
        `SELECT u.id
         FROM users u
         JOIN roles r ON r.id = u.role_id
         WHERE u.id = ? AND u.aktif = 1 AND u.deleted_at IS NULL
           AND r.kode = 'staff' AND u.divisi_id = ?
         LIMIT 1`,
        [values.pic_awal_id, req.plannerDivisionId]
      );
      if (!staff.length) {
        await connection.rollback();
        return res.status(400).json({
          message: "PIC awal harus merupakan Staff aktif dari divisi Anda."
        });
      }
    }
    if (values.rencana_asal_id !== null && values.rencana_asal_id !== undefined) {
      const [originPlans] = await connection.execute(
        `SELECT origin.id
         FROM rencana_pekerjaan rp
         JOIN users origin ON origin.id = rp.dibuat_oleh
         WHERE rp.id = ? AND origin.divisi_id = ?
         LIMIT 1`,
        [values.rencana_asal_id, req.plannerDivisionId]
      );
      if (!originPlans.length) {
        await connection.rollback();
        return res.status(400).json({
          message: "Rencana asal tidak ditemukan pada divisi Anda."
        });
      }
    }

    let id = itemId;
    if (creating) {
      const fields = Object.keys(values);
      const [result] = await connection.execute(
        `INSERT INTO \`${resource.table}\`
          (${fields.map((field) => `\`${field}\``).join(", ")})
         VALUES (${fields.map(() => "?").join(", ")})`,
        fields.map((field) => values[field])
      );
      id = result.insertId;
      if (resourceName === "rencana_pekerjaan") {
        await connection.execute(
          `INSERT INTO rencana_status_log
             (rencana_id, status_lama, status_baru, diubah_oleh)
           VALUES (?, NULL, 'draft', ?)`,
          [id, req.plannerUserId]
        );
      }
    } else {
      const fields = Object.keys(values).filter((field) =>
        field !== "dibuat_oleh" &&
        !resource.fields.find((item) => item.name === field)?.immutable
      );
      const [result] = await connection.execute(
        `UPDATE \`${resource.table}\`
         SET ${fields.map((field) => `\`${field}\` = ?`).join(", ")}
         WHERE id = ?`,
        [...fields.map((field) => values[field]), itemId]
      );
      if (result.affectedRows === 0) {
        const [existingRows] = await connection.execute(
          `SELECT id FROM \`${resource.table}\`
           WHERE id = ? LIMIT 1`,
          [itemId]
        );
        if (!existingRows.length) {
          await connection.rollback();
          return res.status(404).json({ message: "Data tidak ditemukan." });
        }
      }
    }

    await connection.commit();
    return res.status(creating ? 201 : 200).json({
      message: `${resource.label} berhasil ${creating ? "ditambahkan" : "diperbarui"}.`,
      id
    });
  } catch (error) {
    if (connection) await connection.rollback();
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "Data rencana dengan nilai tersebut sudah digunakan." });
    }
    if (error.code === "ER_NO_REFERENCED_ROW_2" || error.code === "ER_NO_REFERENCED_ROW") {
      return res.status(400).json({
        message: "Relasi data tidak valid atau data terkait tidak ditemukan."
      });
    }
    if (error.code === "ER_ROW_IS_REFERENCED_2" || error.code === "ER_ROW_IS_REFERENCED") {
      return res.status(409).json({
        message: `${resource.label} masih memiliki relasi dengan data lain dan tidak dapat diperbarui.`
      });
    }
    console.error(`Planner ${resource.label} save error:`, error);
    return res.status(500).json({ message: `Gagal menyimpan ${resource.label}.` });
  } finally {
    if (connection) connection.release();
  }
}

async function deletePlannerResource(req, res, resourceName) {
  const resource = adminResources[resourceName];
  const itemId = Number(req.params.id);
  if (!resource || resourceName !== "rencana_pekerjaan") {
    return res.status(404).json({ message: "Data Planner tidak ditemukan." });
  }
  if (!Number.isSafeInteger(itemId) || itemId < 1) {
    return res.status(400).json({ message: "ID data tidak valid." });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [plans] = await connection.execute(
      `SELECT rp.status
       FROM rencana_pekerjaan rp
       JOIN users plan_owner ON plan_owner.id = rp.dibuat_oleh
       WHERE rp.id = ? AND plan_owner.divisi_id = ?
       FOR UPDATE`,
      [itemId, req.plannerDivisionId]
    );
    if (!plans.length) {
      await connection.rollback();
      return res.status(404).json({ message: "Data tidak ditemukan." });
    }
    if (!["draft", "revisi"].includes(plans[0].status)) {
      await connection.rollback();
      return res.status(409).json({
        message: "Rencana hanya dapat dihapus saat berstatus Draft atau Revisi."
      });
    }

    const [result] = await connection.execute(
      `DELETE FROM \`${resource.table}\` WHERE id = ?`,
      [itemId]
    );
    if (result.affectedRows === 0) {
      await connection.rollback();
      return res.status(404).json({ message: "Data tidak ditemukan." });
    }
    await connection.commit();
    return res.json({ message: `${resource.label} berhasil dihapus.` });
  } catch (error) {
    if (connection) await connection.rollback();
    if (error.code === "ER_ROW_IS_REFERENCED_2" || error.code === "ER_ROW_IS_REFERENCED") {
      return res.status(409).json({
        message: `${resource.label} masih digunakan oleh data lain dan tidak dapat dihapus.`
      });
    }
    console.error(`Planner ${resource.label} delete error:`, error);
    return res.status(500).json({ message: `Gagal menghapus ${resource.label}.` });
  } finally {
    if (connection) connection.release();
  }
}

app.post("/api/planner/plans", requirePlanner, (req, res) =>
  savePlannerResource(req, res, "rencana_pekerjaan", true)
);
app.put("/api/planner/plans/:id", requirePlanner, (req, res) =>
  savePlannerResource(req, res, "rencana_pekerjaan", false)
);
app.delete("/api/planner/plans/:id", requirePlanner, (req, res) =>
  deletePlannerResource(req, res, "rencana_pekerjaan")
);

app.post("/api/planner/plans/:id/submit", requirePlanner, async (req, res) => {
  const planId = Number(req.params.id);
  if (!Number.isSafeInteger(planId) || planId < 1) {
    return res.status(400).json({ message: "ID rencana tidak valid." });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [plans] = await connection.execute(
      `SELECT rp.id, rp.status, rp.dibuat_oleh, rp.tipe_rencana,
              rp.tahun_plan, rp.jangka, rp.jenis_id, rp.prioritas_id, rp.judul,
              rp.tgl_rencana_mulai, rp.durasi_hari, rp.ruang_lingkup, rp.target,
              rp.tgl_rencana_selesai, rp.dasar_permintaan
       FROM rencana_pekerjaan rp
       JOIN users plan_owner ON plan_owner.id = rp.dibuat_oleh
       WHERE rp.id = ? AND plan_owner.divisi_id = ?
       FOR UPDATE`,
      [planId, req.plannerDivisionId]
    );
    if (!plans.length) {
      await connection.rollback();
      return res.status(404).json({ message: "Rencana tidak ditemukan pada divisi Anda." });
    }

    const plan = plans[0];
    if (!["draft", "revisi"].includes(plan.status)) {
      await connection.rollback();
      return res.status(409).json({
        message: "Hanya rencana Draft atau Revisi yang dapat dikirim untuk ditinjau."
      });
    }

    const requiredValues = [
      ["Tipe rencana", plan.tipe_rencana],
      ["Jangka", plan.jangka],
      ["Jenis", plan.jenis_id],
      ["Prioritas", plan.prioritas_id],
      ["Judul", plan.judul],
      ["Tanggal rencana mulai", plan.tgl_rencana_mulai],
      ["Tanggal rencana selesai", plan.tgl_rencana_selesai],
      ["Durasi", plan.durasi_hari],
    ];
    const missingValue = requiredValues.find(([, value]) =>
      value === null || value === undefined || String(value).trim() === ""
    );
    if (missingValue) {
      await connection.rollback();
      return res.status(400).json({
        message: `${missingValue[0]} wajib dilengkapi sebelum rencana dikirim.`
      });
    }
    if (!Number.isInteger(Number(plan.durasi_hari)) || Number(plan.durasi_hari) < 1) {
      await connection.rollback();
      return res.status(400).json({ message: "Durasi rencana harus lebih dari 0 hari." });
    }

    const [supervisors] = await connection.execute(
      `SELECT u.id
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.divisi_id = ? AND u.aktif = 1 AND r.kode = 'supervisor'
       ORDER BY u.id`,
      [req.plannerDivisionId]
    );
    if (!supervisors.length) {
      await connection.rollback();
      return res.status(409).json({
        message: "Belum ada Supervisor aktif pada divisi Anda untuk menerima rencana."
      });
    }

    await connection.execute(
      "UPDATE rencana_pekerjaan SET status = 'menunggu_review' WHERE id = ?",
      [planId]
    );
    await connection.execute(
      `INSERT INTO rencana_status_log
         (rencana_id, status_lama, status_baru, diubah_oleh)
       VALUES (?, ?, 'menunggu_review', ?)`,
      [planId, plan.status, req.plannerUserId]
    );
    const notification = `Rencana "${plan.judul}" menunggu pemeriksaan Supervisor.`.slice(0, 255);
    for (const supervisor of supervisors) {
      await connection.execute(
        `INSERT INTO notifikasi (user_id, rencana_id, tipe, pesan)
         VALUES (?, ?, 'rencana_baru', ?)`,
        [supervisor.id, planId, notification]
      );
    }

    await connection.commit();
    return res.json({ message: "Rencana berhasil dikirim kepada Supervisor." });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Planner plan submission error:", error);
    return res.status(500).json({ message: "Gagal mengirim rencana kepada Supervisor." });
  } finally {
    if (connection) connection.release();
  }
});

app.post("/api/planner/plans/:id/cancel", requirePlanner, async (req, res) => {
  const planId = Number(req.params.id);
  const reason = typeof req.body?.alasan_batal === "string"
    ? req.body.alasan_batal.trim()
    : "";
  if (!Number.isSafeInteger(planId) || planId < 1) {
    return res.status(400).json({ message: "ID rencana tidak valid." });
  }
  if (!reason || reason.length > 255) {
    return res.status(400).json({
      message: "Alasan pembatalan wajib diisi (maksimal 255 karakter)."
    });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [plans] = await connection.execute(
      `SELECT rp.id, rp.status
       FROM rencana_pekerjaan rp
       JOIN users plan_owner ON plan_owner.id = rp.dibuat_oleh
       WHERE rp.id = ? AND plan_owner.divisi_id = ?
       FOR UPDATE`,
      [planId, req.plannerDivisionId]
    );
    if (!plans.length) {
      await connection.rollback();
      return res.status(404).json({ message: "Rencana tidak ditemukan pada divisi Anda." });
    }
    if (!["draft", "revisi"].includes(plans[0].status)) {
      await connection.rollback();
      return res.status(409).json({
        message: "Hanya rencana Draft atau Revisi yang dapat dibatalkan oleh Planner."
      });
    }

    await connection.execute(
      "UPDATE rencana_pekerjaan SET status = 'dibatalkan', alasan_batal = ? WHERE id = ?",
      [reason, planId]
    );
    await connection.execute(
      `INSERT INTO rencana_status_log
         (rencana_id, status_lama, status_baru, catatan, diubah_oleh)
       VALUES (?, ?, 'dibatalkan', ?, ?)`,
      [planId, plans[0].status, reason, req.plannerUserId]
    );
    await connection.commit();
    return res.json({ message: "Rencana berhasil dibatalkan." });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Planner plan cancellation error:", error);
    return res.status(500).json({ message: "Gagal membatalkan rencana." });
  } finally {
    if (connection) connection.release();
  }
});

async function getPlanHistory(req, res, planId, divisionId) {
  if (!Number.isSafeInteger(planId) || planId < 1) {
    return res.status(400).json({ message: "ID rencana tidak valid." });
  }
  try {
    const [plans] = await pool.execute(
      `SELECT rp.id
       FROM rencana_pekerjaan rp
       JOIN users plan_owner ON plan_owner.id = rp.dibuat_oleh
       WHERE rp.id = ? AND plan_owner.divisi_id = ?
       LIMIT 1`,
      [planId, divisionId]
    );
    if (!plans.length) {
      return res.status(404).json({ message: "Rencana tidak ditemukan pada divisi Anda." });
    }
    const [history] = await pool.execute(
      `SELECT log.id, log.status_lama, log.status_baru, log.catatan,
              log.created_at, actor.nama AS diubah_oleh
       FROM rencana_status_log log
       LEFT JOIN users actor ON actor.id = log.diubah_oleh
       WHERE log.rencana_id = ?
       ORDER BY log.created_at DESC, log.id DESC`,
      [planId]
    );
    return res.json({ history });
  } catch (error) {
    console.error("Plan status history error:", error);
    return res.status(500).json({ message: "Gagal mengambil riwayat rencana." });
  }
}

async function getPlanDetail(req, res, planId, divisionId) {
  if (!Number.isSafeInteger(planId) || planId < 1) {
    return res.status(400).json({ message: "ID rencana tidak valid." });
  }

  try {
    const evaluatorColumnAvailable = await hasJobEvaluatorColumn();
    const manualRencanaExpression = await hasManualRencanaColumn()
      ? "rp.rencana"
      : "NULL";
    const divisionFilter = divisionId === null
      ? ""
      : "AND plan_owner.divisi_id = ?";
    const params = divisionId === null
      ? [planId]
      : [planId, divisionId];
    const [plans] = await pool.execute(
      `SELECT
         rp.id,
         ${manualRencanaExpression} AS rencana,
         rp.tipe_rencana,
         rp.tahun_plan,
         YEAR(rp.tgl_rencana_mulai) AS tahun_rencana,
         rp.jenis_id,
         rp.fungsi_id,
         rp.prioritas_id,
         rp.judul,
         rp.ruang_lingkup,
         rp.target,
         rp.dasar_permintaan,
         rp.media_permintaan,
         rp.tgl_rencana_mulai,
         rp.durasi_hari,
         rp.tgl_rencana_selesai,
         rp.pic_awal_id,
         rp.status,
         rp.alasan_batal,
         rp.tgl_disetujui,
         rp.created_at,
         rp.updated_at,
         jp.nama AS jenis_pekerjaan,
         f.nama AS fungsi,
         p.nama AS prioritas,
         d.nama AS divisi_nama,
         plan_owner.nama AS pengelola_nama,
         plan_owner.nama AS planner_nama,
         initial_pic.nama AS pic_awal_nama,
         approver.nama AS disetujui_oleh_nama
       FROM rencana_pekerjaan rp
       JOIN users plan_owner ON plan_owner.id = rp.dibuat_oleh
       JOIN jenis_pekerjaan jp ON jp.id = rp.jenis_id
       LEFT JOIN fungsi f ON f.id = rp.fungsi_id
       JOIN prioritas p ON p.id = rp.prioritas_id
       LEFT JOIN divisi d ON d.id = plan_owner.divisi_id
       LEFT JOIN users initial_pic ON initial_pic.id = rp.pic_awal_id
       LEFT JOIN users approver ON approver.id = rp.disetujui_oleh
       WHERE rp.id = ? ${divisionFilter}
       LIMIT 1`,
      params
    );

    if (!plans.length) {
      return res.status(404).json({
        message: divisionId === null
          ? "Rencana tidak ditemukan."
          : "Rencana tidak ditemukan pada divisi Anda."
      });
    }

    const [history] = await pool.execute(
      `SELECT log.id, log.status_lama, log.status_baru, log.catatan,
              log.created_at, actor.nama AS diubah_oleh
       FROM rencana_status_log log
       LEFT JOIN users actor ON actor.id = log.diubah_oleh
       WHERE log.rencana_id = ?
       ORDER BY log.created_at DESC, log.id DESC`,
      [planId]
    );
    const jobDivisionFilter = divisionId === null
      ? ""
      : "AND pk.divisi_id = ?";
    const jobParams = divisionId === null
      ? [planId]
      : [planId, divisionId];
    const [jobs] = await pool.execute(
      `SELECT
         pk.id,
         pk.kode,
         pk.nama_pekerjaan,
         pk.tgl_mulai,
         pk.deadline,
         pk.progres_terakhir,
         pk.progres_terverifikasi,
         pk.status,
         staff.nama AS staff_nama,
         supervisor.nama AS supervisor_nama,
         latest_progress.nilai_progres AS progres_terbaru,
         latest_progress.status_verifikasi AS status_verifikasi_terbaru,
         latest_progress.catatan_verifikasi AS catatan_verifikasi_terbaru,
         latest_progress.tgl_verifikasi AS tgl_verifikasi_terbaru
       FROM pekerjaan pk
       LEFT JOIN users staff ON staff.id = pk.penanggung_jawab_id
       LEFT JOIN users supervisor ON supervisor.id = pk.supervisor_id
       LEFT JOIN (
         SELECT progress.pekerjaan_id, progress.nilai_progres,
                progress.status_verifikasi, progress.catatan_verifikasi,
                progress.tgl_verifikasi
         FROM progres_log progress
         JOIN (
           SELECT pekerjaan_id, MAX(id) AS latest_id
           FROM progres_log
           GROUP BY pekerjaan_id
         ) latest_ids ON latest_ids.latest_id = progress.id
       ) latest_progress ON latest_progress.pekerjaan_id = pk.id
       WHERE pk.rencana_id = ? ${jobDivisionFilter}
       ORDER BY pk.deadline ASC, pk.id ASC`,
      jobParams
    );

    const completedJobCount = jobs.filter((job) => job.status === "selesai").length;
    const activeJobCount = jobs.filter((job) =>
      ["berjalan", "tertunda", "menunggu_evaluasi"].includes(job.status)
    ).length;
    const executionStatus = jobs.length === 0
      ? "belum_dibuatkan"
      : completedJobCount === jobs.length
        ? "selesai"
        : activeJobCount > 0
          ? "sedang_berjalan"
          : "sudah_dibuatkan";

    return res.json({
      plan: {
        ...plans[0],
        jumlah_pekerjaan: jobs.length,
        status_pelaksanaan: executionStatus
      },
      history,
      jobs
    });
  } catch (error) {
    console.error("Plan detail error:", error);
    return res.status(500).json({ message: "Gagal mengambil detail rencana." });
  }
}

app.get("/api/planner/plans/:id/history", requirePlanner, (req, res) =>
  getPlanHistory(req, res, Number(req.params.id), req.plannerDivisionId)
);

app.get("/api/planner/plans/:id/detail", requirePlanner, (req, res) =>
  getPlanDetail(req, res, Number(req.params.id), req.plannerDivisionId)
);

app.get("/api/supervisor/plans/:id/history", requireSupervisor, (req, res) =>
  getPlanHistory(req, res, Number(req.params.id), req.supervisorDivisionId)
);

app.get("/api/supervisor/plans/:id/detail", requireSupervisor, (req, res) =>
  getPlanDetail(req, res, Number(req.params.id), req.supervisorDivisionId)
);

app.get("/api/supervisor/history", requireSupervisor, async (req, res) => {
  const page = Number(req.query.page ?? 1);
  const pageSize = Number(req.query.pageSize ?? 10);
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const status = typeof req.query.status === "string" ? req.query.status : "";
  const evaluationStatus = typeof req.query.evaluationStatus === "string"
    ? req.query.evaluationStatus
    : "";
  const staffId = parseNullableId(req.query.staffId);
  const dateFrom = typeof req.query.dateFrom === "string" ? req.query.dateFrom : "";
  const dateTo = typeof req.query.dateTo === "string" ? req.query.dateTo : "";

  if (!Number.isSafeInteger(page) || page < 1 || page > 1000000 ||
      ![10, 25, 50].includes(pageSize) ||
      search.length > 100 ||
      Number.isNaN(staffId) ||
      (status && !["selesai", "menunggu_evaluasi", "dibatalkan"].includes(status)) ||
      (evaluationStatus && !["belum_dievaluasi", "sudah_dievaluasi"].includes(evaluationStatus)) ||
      (dateFrom && !validDateOnly(dateFrom)) ||
      (dateTo && !validDateOnly(dateTo)) ||
      (dateFrom && dateTo && dateFrom > dateTo)) {
    return res.status(400).json({ message: "Filter riwayat pekerjaan tidak valid." });
  }

  const historyRowsSql = `SELECT
      pk.id,
      pk.kode,
      pk.nama_pekerjaan,
      pk.penanggung_jawab_id AS staff_id,
      staff.nama AS staff_nama,
      pk.tgl_mulai,
      pk.deadline,
      pk.status,
      CASE
        WHEN pk.status = 'dibatalkan' THEN DATE(terminal_status.tanggal_dibatalkan)
        WHEN pk.status = 'menunggu_evaluasi' THEN
          COALESCE(pk.tgl_selesai_aktual, DATE(terminal_status.tanggal_menunggu_evaluasi))
        ELSE COALESCE(pk.tgl_selesai_aktual, DATE(terminal_status.tanggal_selesai))
      END AS tanggal_akhir,
      pk.progres_terverifikasi AS progres_akhir,
      latest_evaluation.skor_akhir AS skor_evaluasi,
      latest_evaluation.tgl_evaluasi,
      CASE
        WHEN latest_evaluation.id IS NULL THEN 'belum_dievaluasi'
        ELSE 'sudah_dievaluasi'
      END AS status_evaluasi
    FROM pekerjaan pk
    JOIN users staff ON staff.id = pk.penanggung_jawab_id
    LEFT JOIN (
      SELECT
        log.pekerjaan_id,
        MAX(CASE WHEN log.status_baru = 'selesai' THEN log.created_at END) AS tanggal_selesai,
        MAX(CASE WHEN log.status_baru = 'dibatalkan' THEN log.created_at END) AS tanggal_dibatalkan,
        MAX(CASE WHEN log.status_baru = 'menunggu_evaluasi' THEN log.created_at END) AS tanggal_menunggu_evaluasi
      FROM pekerjaan_status_log log
      GROUP BY log.pekerjaan_id
    ) terminal_status
      ON terminal_status.pekerjaan_id = pk.id
    LEFT JOIN evaluasi_pekerjaan latest_evaluation
      ON latest_evaluation.id = (
        SELECT evaluation.id
        FROM evaluasi_pekerjaan evaluation
        WHERE evaluation.pekerjaan_id = pk.id
        ORDER BY evaluation.evaluasi_ke DESC, evaluation.id DESC
        LIMIT 1
      )
    WHERE pk.supervisor_id = ?
      AND pk.status IN ('selesai', 'menunggu_evaluasi', 'dibatalkan')`;
  const baseParameters = [req.supervisorUserId];
  const filterConditions = [];
  const filterParameters = [];

  if (search) {
    filterConditions.push(
      "CONVERT(LOWER(CONCAT_WS(' ', archived.nama_pekerjaan, archived.kode, archived.staff_nama)) USING utf8mb4) COLLATE utf8mb4_general_ci LIKE CONVERT(? USING utf8mb4) COLLATE utf8mb4_general_ci"
    );
    filterParameters.push(`%${search.toLocaleLowerCase("id-ID")}%`);
  }
  if (staffId !== null) {
    filterConditions.push("archived.staff_id = ?");
    filterParameters.push(staffId);
  }
  if (status) {
    filterConditions.push("archived.status = ?");
    filterParameters.push(status);
  }
  if (evaluationStatus) {
    filterConditions.push("archived.status_evaluasi = ?");
    filterParameters.push(evaluationStatus);
  }
  if (dateFrom) {
    filterConditions.push("archived.tanggal_akhir >= ?");
    filterParameters.push(dateFrom);
  }
  if (dateTo) {
    filterConditions.push("archived.tanggal_akhir <= ?");
    filterParameters.push(dateTo);
  }
  const filterSql = filterConditions.length
    ? `WHERE ${filterConditions.join(" AND ")}`
    : "";

  try {
    const [[stats]] = await pool.execute(
      `SELECT
         COUNT(*) AS total,
         COALESCE(SUM(archived.status = 'selesai'), 0) AS selesai,
         COALESCE(SUM(archived.status = 'dibatalkan'), 0) AS dibatalkan,
         COALESCE(SUM(archived.status_evaluasi = 'sudah_dievaluasi'), 0) AS sudah_dievaluasi
       FROM (${historyRowsSql}) archived
       ${filterSql}`,
      [...baseParameters, ...filterParameters]
    );
    const [staffOptions] = await pool.execute(
      `SELECT DISTINCT staff.id, staff.nama
       FROM pekerjaan pk
       JOIN users staff ON staff.id = pk.penanggung_jawab_id
       WHERE pk.supervisor_id = ?
         AND pk.status IN ('selesai', 'menunggu_evaluasi', 'dibatalkan')
       ORDER BY staff.nama`,
      [req.supervisorUserId]
    );
    const total = Number(stats.total);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const currentPage = Math.min(page, totalPages);
    const offset = (currentPage - 1) * pageSize;
    const [tasks] = await pool.execute(
      `SELECT archived.*
       FROM (${historyRowsSql}) archived
       ${filterSql}
       ORDER BY archived.tanggal_akhir DESC, archived.id DESC
       LIMIT ? OFFSET ?`,
      [...baseParameters, ...filterParameters, pageSize, offset]
    );

    return res.json({
      tasks,
      stats: {
        total: Number(stats.total),
        selesai: Number(stats.selesai),
        dibatalkan: Number(stats.dibatalkan),
        sudah_dievaluasi: Number(stats.sudah_dievaluasi)
      },
      staffOptions,
      pagination: { page: currentPage, pageSize, total, totalPages }
    });
  } catch (error) {
    console.error("Supervisor history list error:", error);
    return res.status(500).json({ message: "Gagal memuat riwayat pekerjaan." });
  }
});

app.get("/api/supervisor/tasks/:id/detail", requireSupervisor, async (req, res) => {
  const taskId = Number(req.params.id);
  if (!Number.isSafeInteger(taskId) || taskId < 1) {
    return res.status(400).json({ message: "ID pekerjaan tidak valid." });
  }

  try {
    const planNameExpression = await hasManualRencanaColumn()
      ? "rp.rencana"
      : "NULL";
    const [tasks] = await pool.execute(
      `SELECT
         pk.id,
         pk.kode,
         pk.nama_pekerjaan,
         pk.rencana_id,
         ${planNameExpression} AS nama_rencana,
         rp.tipe_rencana,
         rp.judul AS judul_rencana,
         rp.rencana,
         rp.tgl_rencana_mulai,
         rp.tgl_rencana_selesai,
         rp.durasi_hari,
         rp.ruang_lingkup,
         rp.target,
         rp.dasar_permintaan,
         pk.prioritas_id,
         p.nama AS prioritas,
         pk.jenis_id,
         jp.nama AS jenis_pekerjaan,
         pk.fungsi_id,
         f.nama AS fungsi,
         pk.deskripsi,
         pk.dasar_permintaan,
         pk.nomor_dokumen,
         pk.divisi_id,
         d.nama AS divisi,
         pk.penanggung_jawab_id AS staff_id,
         staff.nama AS staff_nama,
         staff.username AS staff_username,
         pk.supervisor_id,
         supervisor.nama AS supervisor_nama,
         creator.nama AS ditugaskan_oleh,
         pk.tgl_mulai,
         pk.deadline,
         pk.tgl_selesai_aktual,
         pk.progres_terakhir,
         pk.progres_terverifikasi,
         pk.status,
         pk.alasan_batal,
         pk.created_at,
         pk.updated_at,
         CASE
           WHEN pk.status = 'dibatalkan' THEN (
             SELECT DATE(log.created_at)
             FROM pekerjaan_status_log log
             WHERE log.pekerjaan_id = pk.id
               AND log.status_baru = 'dibatalkan'
             ORDER BY log.created_at DESC, log.id DESC
             LIMIT 1
           )
           WHEN pk.status = 'menunggu_evaluasi' THEN COALESCE(
             pk.tgl_selesai_aktual,
             (
               SELECT DATE(log.created_at)
               FROM pekerjaan_status_log log
               WHERE log.pekerjaan_id = pk.id
                 AND log.status_baru = 'menunggu_evaluasi'
               ORDER BY log.created_at DESC, log.id DESC
               LIMIT 1
             )
           )
           ELSE COALESCE(
             pk.tgl_selesai_aktual,
             (
               SELECT DATE(log.created_at)
               FROM pekerjaan_status_log log
               WHERE log.pekerjaan_id = pk.id
                 AND log.status_baru = 'selesai'
               ORDER BY log.created_at DESC, log.id DESC
               LIMIT 1
             )
           )
         END AS tanggal_akhir,
         (SELECT pt.tanggal
          FROM pekerjaan_tahapan pt
          JOIN tahapan t ON t.id = pt.tahapan_id
          WHERE pt.pekerjaan_id = pk.id AND t.kode = 'MULAI_DRAFT'
          ORDER BY pt.tanggal DESC, pt.id DESC LIMIT 1) AS tgl_mulai_draft,
         (SELECT pt.tanggal
          FROM pekerjaan_tahapan pt
          JOIN tahapan t ON t.id = pt.tahapan_id
          WHERE pt.pekerjaan_id = pk.id AND t.kode = 'RELEASE_VP'
          ORDER BY pt.tanggal DESC, pt.id DESC LIMIT 1) AS tgl_released_vp_it,
         (SELECT pt.tanggal
          FROM pekerjaan_tahapan pt
          JOIN tahapan t ON t.id = pt.tahapan_id
          WHERE pt.pekerjaan_id = pk.id AND t.kode = 'MASUK_BOD'
          ORDER BY pt.tanggal DESC, pt.id DESC LIMIT 1) AS tgl_masuk_bod,
         (SELECT pt.tanggal
          FROM pekerjaan_tahapan pt
          JOIN tahapan t ON t.id = pt.tahapan_id
          WHERE pt.pekerjaan_id = pk.id AND t.kode = 'RILIS'
          ORDER BY pt.tanggal DESC, pt.id DESC LIMIT 1) AS tgl_rilis
       FROM pekerjaan pk
       LEFT JOIN rencana_pekerjaan rp ON rp.id = pk.rencana_id
       LEFT JOIN prioritas p ON p.id = pk.prioritas_id
       LEFT JOIN jenis_pekerjaan jp ON jp.id = pk.jenis_id
       LEFT JOIN fungsi f ON f.id = pk.fungsi_id
       LEFT JOIN divisi d ON d.id = pk.divisi_id
       LEFT JOIN users staff ON staff.id = pk.penanggung_jawab_id
       LEFT JOIN users supervisor ON supervisor.id = pk.supervisor_id
       LEFT JOIN users creator ON creator.id = pk.dibuat_oleh
       WHERE pk.id = ?
         AND pk.supervisor_id = ?
       LIMIT 1`,
      [taskId, req.supervisorUserId]
    );
    if (!tasks.length) {
      return res.status(404).json({ message: "Pekerjaan tidak ditemukan dalam pengawasan Anda." });
    }

    const [progressRows] = await pool.execute(
      `SELECT
         pl.id,
         pl.tanggal_update,
         pl.nilai_progres,
         pl.catatan,
         pl.status_verifikasi,
         pl.catatan_verifikasi,
         pl.tgl_verifikasi,
         pl.created_at,
         updater.nama AS staff_nama,
         verifier.nama AS diverifikasi_oleh
       FROM progres_log pl
       JOIN pekerjaan pk ON pk.id = pl.pekerjaan_id
       LEFT JOIN users updater ON updater.id = pl.diperbarui_oleh
       LEFT JOIN users verifier ON verifier.id = pl.diverifikasi_oleh
       WHERE pk.id = ?
         AND pk.supervisor_id = ?
       ORDER BY pl.tanggal_update DESC, pl.id DESC`,
      [taskId, req.supervisorUserId]
    );
    const [attachments] = await pool.execute(
      `SELECT
         la.id,
         la.progres_log_id,
         la.nama_file,
         la.ukuran_byte,
         la.created_at,
         la.keterangan,
         uploader.nama AS diunggah_oleh
       FROM lampiran la
       JOIN progres_log pl ON pl.id = la.progres_log_id
       JOIN pekerjaan pk ON pk.id = pl.pekerjaan_id
       JOIN users uploader ON uploader.id = la.diunggah_oleh
       JOIN roles uploader_role ON uploader_role.id = uploader.role_id
       WHERE pk.id = ?
         AND pk.supervisor_id = ?
         AND uploader_role.kode = 'staff'
       ORDER BY la.created_at DESC, la.id DESC`,
      [taskId, req.supervisorUserId]
    );
    const attachmentsByProgress = new Map();
    for (const attachment of attachments) {
      const progressId = Number(attachment.progres_log_id);
      const progressAttachments = attachmentsByProgress.get(progressId) || [];
      progressAttachments.push(attachment);
      attachmentsByProgress.set(progressId, progressAttachments);
    }
    const [statusHistory] = await pool.execute(
      `SELECT
         log.id,
         log.status_lama,
         log.status_baru,
         log.alasan,
         log.created_at,
         actor.nama AS diubah_oleh
       FROM pekerjaan_status_log log
       JOIN pekerjaan pk ON pk.id = log.pekerjaan_id
       LEFT JOIN users actor ON actor.id = log.diubah_oleh
       WHERE pk.id = ?
         AND pk.supervisor_id = ?
       ORDER BY log.created_at DESC, log.id DESC`,
      [taskId, req.supervisorUserId]
    );
    const [evaluationRows] = await pool.execute(
      `SELECT
         evaluation.id,
         evaluation.evaluasi_ke,
         evaluation.skor_akhir,
         evaluation.tgl_evaluasi,
         evaluation.catatan,
         evaluation.rekomendasi,
         evaluator.nama AS evaluator_nama,
         criterion.id AS kriteria_id,
         criterion.nama AS kriteria_nama,
         criterion.bobot,
         evaluation_score.skor,
         evaluation_score.catatan AS catatan_kriteria
       FROM evaluasi_pekerjaan evaluation
       JOIN pekerjaan pk ON pk.id = evaluation.pekerjaan_id
       LEFT JOIN users evaluator ON evaluator.id = evaluation.evaluator_id
       LEFT JOIN evaluasi_nilai evaluation_score ON evaluation_score.evaluasi_id = evaluation.id
       LEFT JOIN kriteria_evaluasi criterion ON criterion.id = evaluation_score.kriteria_id
       WHERE pk.id = ?
         AND pk.supervisor_id = ?
       ORDER BY evaluation.evaluasi_ke DESC, evaluation.id DESC, criterion.nama`,
      [taskId, req.supervisorUserId]
    );
    const evaluationsById = new Map();
    for (const row of evaluationRows) {
      const evaluationId = Number(row.id);
      let evaluation = evaluationsById.get(evaluationId);
      if (!evaluation) {
        evaluation = {
          id: row.id,
          evaluasi_ke: row.evaluasi_ke,
          skor_akhir: row.skor_akhir,
          tgl_evaluasi: row.tgl_evaluasi,
          catatan: row.catatan,
          rekomendasi: row.rekomendasi,
          evaluator_nama: row.evaluator_nama,
          criteria: []
        };
        evaluationsById.set(evaluationId, evaluation);
      }
      if (row.kriteria_id !== null) {
        evaluation.criteria.push({
          id: row.kriteria_id,
          nama: row.kriteria_nama,
          bobot: row.bobot,
          skor: row.skor,
          catatan: row.catatan_kriteria
        });
      }
    }

    return res.json({
      task: tasks[0],
      progressHistory: progressRows.map((progress) => ({
        ...progress,
        attachments: attachmentsByProgress.get(Number(progress.id)) || []
      })),
      statusHistory,
      evaluations: [...evaluationsById.values()]
    });
  } catch (error) {
    console.error("Supervisor task detail error:", error);
    return res.status(500).json({ message: "Gagal memuat detail pekerjaan." });
  }
});

async function markNotificationRead(req, res, userId) {
  const notificationId = Number(req.params.id);
  if (!Number.isSafeInteger(notificationId) || notificationId < 1) {
    return res.status(400).json({ message: "ID notifikasi tidak valid." });
  }
  try {
    const [notifications] = await pool.execute(
      "SELECT id FROM notifikasi WHERE id = ? AND user_id = ? LIMIT 1",
      [notificationId, userId]
    );
    if (!notifications.length) {
      return res.status(404).json({ message: "Notifikasi tidak ditemukan." });
    }
    await pool.execute(
      `UPDATE notifikasi
       SET dibaca_at = COALESCE(dibaca_at, CURRENT_TIMESTAMP)
       WHERE id = ? AND user_id = ?`,
      [notificationId, userId]
    );
    return res.json({ message: "Notifikasi ditandai sudah dibaca." });
  } catch (error) {
    console.error("Notification read update error:", error);
    return res.status(500).json({ message: "Gagal memperbarui notifikasi." });
  }
}

app.post("/api/planner/notifications/:id/read", requirePlanner, (req, res) =>
  markNotificationRead(req, res, req.plannerUserId)
);

app.post("/api/supervisor/notifications/:id/read", requireSupervisor, (req, res) =>
  markNotificationRead(req, res, req.supervisorUserId)
);

app.post("/api/supervisor/plans/:id/review", requireSupervisor, async (req, res) => {
  const planId = Number(req.params.id);
  const action = req.body?.action;
  const note = typeof req.body?.catatan === "string" ? req.body.catatan.trim() : "";
  if (!Number.isSafeInteger(planId) || planId < 1) {
    return res.status(400).json({ message: "ID rencana tidak valid." });
  }
  if (!["approve", "revision"].includes(action)) {
    return res.status(400).json({ message: "Tindakan pemeriksaan tidak valid." });
  }
  if (action === "revision" && !note) {
    return res.status(400).json({ message: "Catatan revisi wajib diisi." });
  }
  if (note.length > 5000) {
    return res.status(400).json({ message: "Catatan pemeriksaan maksimal 5000 karakter." });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [plans] = await connection.execute(
      `SELECT rp.id, rp.status, rp.dibuat_oleh, rp.judul
       FROM rencana_pekerjaan rp
       JOIN users plan_owner ON plan_owner.id = rp.dibuat_oleh
       WHERE rp.id = ? AND plan_owner.divisi_id = ?
       FOR UPDATE`,
      [planId, req.supervisorDivisionId]
    );
    if (!plans.length) {
      await connection.rollback();
      return res.status(404).json({ message: "Rencana tidak ditemukan pada divisi Anda." });
    }
    const plan = plans[0];
    if (Number(plan.dibuat_oleh) === req.supervisorUserId) {
      await connection.rollback();
      return res.status(403).json({ message: "Supervisor tidak dapat menyetujui rencananya sendiri." });
    }
    if (plan.status !== "menunggu_review") {
      await connection.rollback();
      return res.status(409).json({ message: "Rencana ini tidak sedang menunggu pemeriksaan." });
    }

    const nextStatus = action === "approve" ? "disetujui" : "revisi";
    await connection.execute(
      `UPDATE rencana_pekerjaan
       SET status = ?,
           disetujui_oleh = ?,
           tgl_disetujui = IF(? = 'disetujui', CURRENT_TIMESTAMP, NULL)
       WHERE id = ?`,
      [
        nextStatus,
        action === "approve" ? req.supervisorUserId : null,
        nextStatus,
        planId
      ]
    );
    await connection.execute(
      `INSERT INTO rencana_status_log
         (rencana_id, status_lama, status_baru, catatan, diubah_oleh)
       VALUES (?, ?, ?, ?, ?)`,
      [planId, plan.status, nextStatus, action === "revision" ? note : null, req.supervisorUserId]
    );
    const message = action === "approve"
      ? `Rencana "${plan.judul}" telah disetujui Supervisor.`
      : `Rencana "${plan.judul}" memerlukan revisi: ${note}`;
    await connection.execute(
      `INSERT INTO notifikasi (user_id, rencana_id, tipe, pesan)
       VALUES (?, ?, 'rencana_baru', ?)`,
      [plan.dibuat_oleh, planId, message.slice(0, 255)]
    );

    await connection.commit();
    return res.json({
      message: action === "approve"
        ? "Rencana berhasil disetujui."
        : "Catatan revisi berhasil dikirim kepada Planner.",
      status: nextStatus
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Supervisor plan review error:", error);
    return res.status(500).json({ message: "Gagal memproses pemeriksaan rencana." });
  } finally {
    if (connection) connection.release();
  }
});

app.post("/api/supervisor/plans/:id/tasks", requireSupervisor, async (req, res) => {
  const planId = Number(req.params.id);
  const staffId = parseNullableId(req.body?.penanggung_jawab_id);
  const priorityId = parseNullableId(req.body?.prioritas_id);
  const taskName = typeof req.body?.nama_pekerjaan === "string"
    ? req.body.nama_pekerjaan.trim()
    : "";
  const description = typeof req.body?.deskripsi === "string" ? req.body.deskripsi.trim() : "";
  const target = typeof req.body?.target === "string" ? req.body.target.trim() : "";
  const startDate = req.body?.tgl_mulai;
  const deadline = req.body?.deadline;
  const idempotencyKey = req.body?.idempotency_key;

  if (!Number.isSafeInteger(planId) || planId < 1) {
    return res.status(400).json({ message: "ID rencana tidak valid." });
  }
  if (!staffId || Number.isNaN(staffId) ||
      typeof idempotencyKey !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)) {
    return res.status(400).json({ message: "Staff dan kunci permintaan pekerjaan wajib valid." });
  }
  if (!taskName || taskName.length > 500) {
    return res.status(400).json({ message: "Judul pekerjaan wajib diisi (maksimal 500 karakter)." });
  }
  if (description.length > 5000 || target.length > 5000) {
    return res.status(400).json({ message: "Deskripsi dan target masing-masing maksimal 5000 karakter." });
  }
  if (!validDateOnly(startDate) || !validDateOnly(deadline) || deadline < startDate) {
    return res.status(400).json({ message: "Tanggal pekerjaan tidak valid atau tenggat mendahului tanggal mulai." });
  }
  if (!priorityId || Number.isNaN(priorityId)) {
    return res.status(400).json({ message: "Prioritas pekerjaan wajib dipilih." });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [existingTasks] = await connection.execute(
      `SELECT id
       FROM pekerjaan
       WHERE idempotency_key = ? AND supervisor_id = ?
       LIMIT 1`,
      [idempotencyKey, req.supervisorUserId]
    );
    if (existingTasks.length) {
      await connection.rollback();
      return res.json({
        message: "Pekerjaan ini sudah dibuat.",
        id: existingTasks[0].id,
        duplicate: true
      });
    }

    const [plans] = await connection.execute(
      `SELECT rp.*
       FROM rencana_pekerjaan rp
       JOIN users plan_owner ON plan_owner.id = rp.dibuat_oleh
       WHERE rp.id = ? AND plan_owner.divisi_id = ?
       FOR UPDATE`,
      [planId, req.supervisorDivisionId]
    );
    if (!plans.length) {
      await connection.rollback();
      return res.status(404).json({ message: "Rencana tidak ditemukan pada divisi Anda." });
    }
    const plan = plans[0];
    if (!["disetujui", "berjalan"].includes(plan.status)) {
      await connection.rollback();
      return res.status(409).json({ message: "Pekerjaan hanya dapat dibuat dari rencana yang disetujui." });
    }
    const [staffRows] = await connection.execute(
      `SELECT staff.id
       FROM users staff
       JOIN roles staff_role ON staff_role.id = staff.role_id
       WHERE staff.id = ? AND staff.divisi_id = ? AND staff.supervisor_id = ?
         AND staff.aktif = 1 AND staff_role.kode = 'staff'
       LIMIT 1`,
      [staffId, req.supervisorDivisionId, req.supervisorUserId]
    );
    if (!staffRows.length) {
      await connection.rollback();
      return res.status(400).json({ message: "Staff harus aktif, satu divisi, dan berada dalam tim Anda." });
    }
    const [priorities] = await connection.execute(
      "SELECT id FROM prioritas WHERE id = ? LIMIT 1",
      [priorityId]
    );
    if (!priorities.length) {
      await connection.rollback();
      return res.status(400).json({ message: "Prioritas pekerjaan tidak tersedia." });
    }

    const taskCode = `JOB-${randomUUID().replaceAll("-", "").slice(0, 20).toUpperCase()}`;
    const taskDescription = [
      description,
      target ? `Target pekerjaan:\n${target}` : ""
    ].filter(Boolean).join("\n\n") || null;
    const [result] = await connection.execute(
      `INSERT INTO pekerjaan
         (kode, idempotency_key, rencana_id, jenis_id, fungsi_id,
          divisi_id, prioritas_id, nama_pekerjaan, deskripsi, dasar_permintaan,
          media_permintaan, penanggung_jawab_id, supervisor_id, tgl_mulai,
          deadline, dibuat_oleh)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        taskCode,
        idempotencyKey,
        plan.id,
        plan.jenis_id,
        plan.fungsi_id,
        req.supervisorDivisionId,
        priorityId,
        taskName,
        taskDescription,
        plan.dasar_permintaan,
        plan.media_permintaan,
        staffId,
        req.supervisorUserId,
        startDate,
        deadline,
        req.supervisorUserId
      ]
    );

    await connection.execute(
      `INSERT INTO notifikasi (user_id, pekerjaan_id, tipe, pesan)
       VALUES (?, ?, 'rencana_baru', ?)`,
      [staffId, result.insertId, `Pekerjaan "${taskName}" ditugaskan kepada Anda.`.slice(0, 255)]
    );

    await connection.commit();
    return res.status(201).json({
      message: "Pekerjaan berhasil dibuat dan ditugaskan kepada Staff.",
      id: result.insertId
    });
  } catch (error) {
    if (connection) await connection.rollback();
    if (error.code === "ER_DUP_ENTRY" && idempotencyKey) {
      try {
        const [existingTasks] = await pool.execute(
          `SELECT id
           FROM pekerjaan
           WHERE idempotency_key = ? AND supervisor_id = ?
           LIMIT 1`,
          [idempotencyKey, req.supervisorUserId]
        );
        if (existingTasks.length) {
          return res.json({
            message: "Pekerjaan ini sudah dibuat.",
            id: existingTasks[0].id,
            duplicate: true
          });
        }
      } catch (lookupError) {
        console.error("Task idempotency lookup error:", lookupError);
      }
    }
    console.error("Supervisor create task error:", error);
    return res.status(error.code === "ER_DUP_ENTRY" ? 409 : 500).json({
      message: error.code === "ER_DUP_ENTRY"
        ? "Kunci permintaan pekerjaan sudah digunakan."
        : "Gagal membuat pekerjaan untuk Staff."
    });
  } finally {
    if (connection) connection.release();
  }
});

function parseMySqlEnumValues(columnType) {
  const match = /^enum\((.*)\)$/i.exec(String(columnType || ""));
  if (!match) return [];

  const values = [];
  const optionPattern = /'((?:[^'\\]|\\.)*)'/g;
  let option = optionPattern.exec(match[1]);
  while (option) {
    values.push(option[1].replace(/\\'/g, "'").replace(/\\\\/g, "\\"));
    option = optionPattern.exec(match[1]);
  }
  return values;
}

app.get("/api/admin/modules", requireAdmin, async (req, res) => {
  try {
    const lookups = await Promise.all(
      Object.entries(adminLookups).map(async ([name, sql]) => {
        const [rows] = await pool.query(sql);
        return [name, rows];
      })
    );
    const masterResourceNames = [
      "roles",
      "divisi",
      "fungsi",
      "jenis_pekerjaan",
      "prioritas",
      "tahapan",
      "kriteria_evaluasi"
    ];
    const [counts, planningCounts, planningYearRows, mediaColumns] = await Promise.all([
      Promise.all(masterResourceNames.map(async (name) => {
        const resource = adminResources[name];
        const [[row]] = await pool.query(
          `SELECT COUNT(*) AS total FROM \`${resource.table}\``
        );
        return [name, Number(row.total)];
      })),
      (async () => {
        const [[row]] = await pool.query(
          `SELECT
             COUNT(*) AS total,
             COALESCE(SUM(status = 'menunggu_review'), 0) AS menunggu_review,
             COALESCE(SUM(status = 'disetujui'), 0) AS disetujui
           FROM rencana_pekerjaan`
        );
        return {
          total: Number(row.total),
          menunggu_review: Number(row.menunggu_review),
          disetujui: Number(row.disetujui)
        };
      })(),
      pool.query(
        `SELECT DISTINCT YEAR(tgl_rencana_mulai) AS tahun_rencana
         FROM rencana_pekerjaan
         ORDER BY tahun_rencana DESC`
      ),
      pool.execute(
        `SELECT COLUMN_TYPE
         FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = 'rencana_pekerjaan'
           AND COLUMN_NAME = 'media_permintaan'`
      )
    ]);
    const mediaOptions = parseMySqlEnumValues(mediaColumns[0][0]?.COLUMN_TYPE);
    if (mediaOptions.length === 0) {
      throw new Error("Kolom rencana_pekerjaan.media_permintaan bukan ENUM yang dapat dibaca.");
    }

    return res.json({
      resources: Object.fromEntries(
        Object.entries(adminResources).map(([key, resource]) => [
          key,
          {
            label: resource.label,
            table: resource.table,
            columns: resource.columns,
            fields: resource.fields,
            readOnly: Boolean(resource.readOnly),
            editOnly: Boolean(resource.editOnly),
            createOnly: Boolean(resource.createOnly),
            deletable: Boolean(resource.deletable),
            protectedCodes: resource.protectedCodes || [],
            key: resource.key,
            composite: resource.composite || null
          }
        ])
      ),
      lookups: Object.fromEntries(lookups),
      counts: Object.fromEntries(counts),
      planningCounts,
      planningYears: planningYearRows[0]
        .map((row) => row.tahun_rencana)
        .filter((year) => year !== null),
      mediaOptions
    });
  } catch (error) {
    console.error("Admin modules metadata error:", error);
    return res.status(500).json({ message: "Gagal mengambil konfigurasi modul Admin." });
  }
});

app.get("/api/admin/plans/:id/detail", requireAdmin, (req, res) =>
  getPlanDetail(req, res, Number(req.params.id), null)
);

app.get("/api/admin/data/:resource", requireAdmin, async (req, res) => {
  const resource = adminResources[req.params.resource];
  if (!resource) return res.status(404).json({ message: "Modul Admin tidak ditemukan." });

  try {
    let rows;
    if (req.params.resource === "roles") {
      [rows] = await pool.query(
        `SELECT r.id, r.kode, r.nama, r.deskripsi,
                COUNT(u.id) AS jumlah_pengguna
         FROM roles r
         LEFT JOIN users u ON u.role_id = r.id AND u.deleted_at IS NULL
         GROUP BY r.id, r.kode, r.nama, r.deskripsi
         ORDER BY r.id ASC
         LIMIT 500`
      );
    } else if (req.params.resource === "jenis_pekerjaan") {
      [rows] = await pool.query(
        `SELECT jp.id, jp.kode, jp.nama, jp.keterangan, jp.aktif,
                (SELECT COUNT(*) FROM rencana_pekerjaan rp
                 WHERE rp.jenis_id = jp.id) AS jumlah_rencana,
                (SELECT COUNT(*) FROM pekerjaan pk
                 WHERE pk.jenis_id = jp.id) AS jumlah_pekerjaan
         FROM jenis_pekerjaan jp
         ORDER BY jp.aktif DESC, jp.nama ASC, jp.id ASC
         LIMIT 500`
      );
    } else if (req.params.resource === "rencana_pekerjaan") {
      const manualRencanaExpression = await hasManualRencanaColumn()
        ? "rp.rencana"
        : "NULL";
      [rows] = await pool.query(
        `SELECT rp.id, ${manualRencanaExpression} AS rencana, rp.judul, rp.dibuat_oleh AS pengelola_id,
                rp.tahun_plan,
                YEAR(rp.tgl_rencana_mulai) AS tahun_rencana,
                COALESCE(rp.tahun_plan, YEAR(rp.tgl_rencana_mulai)) AS tahun,
                rp.jenis_id, jp.nama AS jenis_nama, rp.tipe_rencana,
                rp.fungsi_id, f.nama AS fungsi_nama,
                rp.prioritas_id, pri.nama AS prioritas_nama,
                rp.jangka,
                DATE_FORMAT(rp.tgl_rencana_mulai, '%Y-%m-%d') AS tgl_rencana_mulai,
                DATE_FORMAT(rp.tgl_rencana_selesai, '%Y-%m-%d') AS tgl_rencana_selesai,
                rp.dasar_permintaan, rp.durasi_hari,
                rp.pic_awal_id, pic.nama AS pic_nama,
                owner.nama AS pengelola_nama, owner.divisi_id, d.nama AS divisi_nama, rp.status
         FROM rencana_pekerjaan rp
         JOIN users owner ON owner.id = rp.dibuat_oleh
         LEFT JOIN divisi d ON d.id = owner.divisi_id
         JOIN jenis_pekerjaan jp ON jp.id = rp.jenis_id
         LEFT JOIN fungsi f ON f.id = rp.fungsi_id
         JOIN prioritas pri ON pri.id = rp.prioritas_id
         LEFT JOIN users pic ON pic.id = rp.pic_awal_id
         ORDER BY rp.updated_at DESC, rp.id DESC
         LIMIT 500`
      );
    } else {
      const columns = resource.columns.map((column) => `\`${column}\``).join(", ");
      const orderColumn = resource.composite?.[0] ||
        (req.params.resource === "tahapan" ? "urutan" : resource.key);
      const direction = ["prioritas", "roles", "tahapan"].includes(req.params.resource)
        ? "ASC"
        : "DESC";
      const [dataRows] = await pool.query(
        `SELECT ${columns} FROM \`${resource.table}\`
         ORDER BY \`${orderColumn}\` ${direction}
         LIMIT 500`
      );
      rows = dataRows;
    }
    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total FROM \`${resource.table}\``
    );
    return res.json({ rows, total: Number(countRow.total) });
  } catch (error) {
    console.error(`Admin ${req.params.resource} list error:`, error);
    return res.status(500).json({ message: `Gagal mengambil data ${resource.label}.` });
  }
});

function parseAdminResourceValues(resource, body, creating) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Data modul tidak valid." };
  }
  const values = {};
  for (const field of resource.fields) {
    let value = body[field.name];
    if (value === undefined) {
      if (creating && field.default !== undefined) values[field.name] = field.default;
      else if (creating && field.required) return { error: `${field.label} wajib diisi.` };
      else if (creating) values[field.name] = null;
      continue;
    }
    if (value === "" && !field.required) value = null;
    if (value === null) {
      if (field.required) return { error: `${field.label} wajib diisi.` };
      values[field.name] = null;
      continue;
    }
    if (field.type === "text" || field.type === "textarea" || field.type === "date" || field.type === "datetime") {
      if (typeof value !== "string") return { error: `${field.label} tidak valid.` };
      if (field.required && !value.trim()) return { error: `${field.label} wajib diisi.` };
      if (field.maxLength && value.length > field.maxLength) {
        return { error: `${field.label} maksimal ${field.maxLength} karakter.` };
      }
      values[field.name] = value.trim() || null;
      continue;
    }
    if (field.type === "boolean") {
      values[field.name] = value === true || value === 1 || value === "1" ? 1 : 0;
      continue;
    }
    if (field.type === "select") {
      if (!field.options.includes(value)) return { error: `Pilihan ${field.label} tidak valid.` };
      values[field.name] = value;
      continue;
    }
    if (field.type === "number" || field.type === "lookup") {
      const number = Number(value);
      if (!Number.isFinite(number) ||
          (field.integer && !Number.isSafeInteger(number)) ||
          (field.type === "lookup" && (!Number.isSafeInteger(number) || number < 1)) ||
          (field.min !== undefined && number < field.min) ||
          (field.max !== undefined && number > field.max)) {
        return { error: `${field.label} tidak valid.` };
      }
      values[field.name] = number;
    }
  }
  return { values };
}

async function saveAdminResource(req, res, creating) {
  const resource = adminResources[req.params.resource];
  if (!resource) return res.status(404).json({ message: "Modul Admin tidak ditemukan." });
  if (resource.readOnly || resource.fields.length === 0) {
    return res.status(403).json({ message: `${resource.label} bersifat hanya-baca.` });
  }
  if (!creating && resource.createOnly) {
    return res.status(403).json({ message: `${resource.label} hanya dapat ditambahkan, bukan diperbarui.` });
  }
  if (creating && resource.editOnly) {
    return res.status(403).json({ message: `${resource.label} hanya dapat diperbarui, bukan ditambahkan.` });
  }

  let resourceForParsing = resource;
  if (resource.table === "rencana_pekerjaan") {
    try {
      const manualRencanaColumnAvailable = await hasManualRencanaColumn();
      if (!manualRencanaColumnAvailable &&
          typeof req.body?.rencana === "string" &&
          req.body.rencana.trim()) {
        return res.status(503).json({
          message: "Penyimpanan field Rencana belum tersedia. Migration penambahan kolom Rencana perlu diterapkan oleh Admin sistem."
        });
      }
      if (!manualRencanaColumnAvailable) {
        resourceForParsing = {
          ...resource,
          fields: resource.fields.filter((field) => field.name !== "rencana")
        };
      }
    } catch (error) {
      console.error("Admin schema capability check error:", error);
      return res.status(500).json({ message: "Gagal memeriksa skema rencana pekerjaan." });
    }
  }
  const parsed = parseAdminResourceValues(resourceForParsing, req.body, creating);
  if (parsed.error) return res.status(400).json({ message: parsed.error });
  const values = parsed.values;
  if (resource.table === "rencana_pekerjaan") {
    if (creating) {
      values.status = "draft";
      values.alasan_batal = null;
    } else {
      if (["status", "alasan_batal"].some((field) =>
        Object.prototype.hasOwnProperty.call(req.body, field)
      )) {
        return res.status(403).json({
          message: "Status dan alasan pembatalan rencana hanya dapat diubah melalui alur Planner dan Supervisor."
        });
      }
      delete values.status;
      delete values.alasan_batal;
    }
  }
  if (resource.table === "kriteria_evaluasi" && creating) {
    values.bobot = 0;
    values.aktif = 0;
  }
  if (resource.table === "rencana_pekerjaan") {
    const duration = calendarDayDuration(
      values.tgl_rencana_mulai,
      values.tgl_rencana_selesai
    );
    if (!duration || duration > 65535) {
      return res.status(400).json({
        message: "Tanggal rencana selesai harus sama dengan atau setelah tanggal mulai."
      });
    }
    values.durasi_hari = duration;
  }
  if (resource.createdByField) {
    values.dibuat_oleh = values[resource.createdByField];
    delete values[resource.createdByField];
  }
  const itemId = req.params.id;
  if (!creating) {
    if (resource.composite) {
      const compositeId = String(itemId).split(":");
      if (compositeId.length !== resource.composite.length ||
          compositeId.some((part) => !Number.isSafeInteger(Number(part)) || Number(part) < 1)) {
        return res.status(400).json({ message: "ID data tidak valid." });
      }
      for (const [index, key] of resource.composite.entries()) {
        if (Number(values[key]) !== Number(compositeId[index])) {
          return res.status(400).json({ message: "Kunci utama data evaluasi tidak dapat diubah." });
        }
      }
    } else if (resource.key === "id" &&
        (!Number.isSafeInteger(Number(itemId)) || Number(itemId) < 1)) {
      return res.status(400).json({ message: "ID data tidak valid." });
    } else if (resource.key !== "id" &&
        (!itemId || itemId.length > 50 || itemId !== values[resource.key])) {
      return res.status(400).json({ message: "Kunci pengaturan tidak valid atau tidak dapat diubah." });
    }
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    let id = itemId;

    if (resource.table === "rencana_pekerjaan" && !creating) {
      const [plans] = await connection.execute(
        `SELECT status
         FROM rencana_pekerjaan
         WHERE id = ?
         FOR UPDATE`,
        [itemId]
      );
      if (!plans.length) {
        await connection.rollback();
        return res.status(404).json({ message: "Rencana tidak ditemukan." });
      }
      if (!["draft", "revisi"].includes(plans[0].status)) {
        await connection.rollback();
        return res.status(403).json({
          message: "Rencana yang sudah dikirim atau disetujui tidak dapat diubah Admin. Minta Planner/Supervisor mengembalikan rencana ke tahap Revisi."
        });
      }
    }

    if (resource.table === "rencana_pekerjaan") {
      const [planners] = await connection.execute(
        `SELECT u.id, u.divisi_id
         FROM users u
         JOIN roles r ON r.id = u.role_id
         WHERE u.id = ? AND u.aktif = 1 AND u.deleted_at IS NULL
           AND r.kode = 'planner' AND u.divisi_id IS NOT NULL
         LIMIT 1
         FOR UPDATE`,
        [values.dibuat_oleh]
      );
      if (!planners.length) {
        await connection.rollback();
        return res.status(400).json({
          message: "Pilih Planner aktif yang sudah ditetapkan ke divisi."
        });
      }
      const planDivisionId = planners[0].divisi_id;

      const [types] = await connection.execute(
        `SELECT id
         FROM jenis_pekerjaan
         WHERE id = ? AND (aktif = 1 OR id = (
           SELECT jenis_id FROM rencana_pekerjaan WHERE id = ?
         ))
         LIMIT 1
         FOR UPDATE`,
        [values.jenis_id, creating ? 0 : Number(itemId)]
      );
      if (!types.length) {
        await connection.rollback();
        return res.status(400).json({
          message: "Pilih jenis pekerjaan yang aktif."
        });
      }

      if (values.pic_awal_id !== null) {
        const [staff] = await connection.execute(
          `SELECT u.id
           FROM users u
           JOIN roles r ON r.id = u.role_id
           WHERE u.id = ? AND u.aktif = 1 AND u.deleted_at IS NULL
             AND r.kode = 'staff' AND u.divisi_id = ?
           LIMIT 1`,
          [values.pic_awal_id, planDivisionId]
        );
        if (!staff.length) {
          await connection.rollback();
          return res.status(400).json({
            message: "PIC awal harus merupakan Staff aktif dari divisi Planner."
          });
        }
      }

      if (values.rencana_asal_id !== null && values.rencana_asal_id !== undefined) {
        const [originPlans] = await connection.execute(
          `SELECT rp.id
           FROM rencana_pekerjaan rp
           JOIN users origin_owner ON origin_owner.id = rp.dibuat_oleh
           WHERE rp.id = ? AND origin_owner.divisi_id = ?
           LIMIT 1`,
          [values.rencana_asal_id, planDivisionId]
        );
        if (!originPlans.length) {
          await connection.rollback();
          return res.status(400).json({
            message: "Rencana asal harus berasal dari divisi Planner yang sama."
          });
        }
      }
    }

    if (resource.table === "kriteria_evaluasi") {
      const [criteriaRows] = await connection.execute(
        "SELECT id, bobot, aktif FROM kriteria_evaluasi FOR UPDATE"
      );
      const currentCriterion = creating
        ? null
        : criteriaRows.find((criterion) => Number(criterion.id) === Number(itemId));
      if (!creating && !currentCriterion) {
        await connection.rollback();
        return res.status(404).json({ message: "Kriteria evaluasi tidak ditemukan." });
      }

      const currentActiveTotal = criteriaRows.reduce(
        (total, criterion) => Number(criterion.aktif) === 1
          ? total + Number(criterion.bobot)
          : total,
        0
      );
      const previousWeight = currentCriterion && Number(currentCriterion.aktif) === 1
        ? Number(currentCriterion.bobot)
        : 0;
      const nextWeight = Number(values.aktif) === 1 ? Number(values.bobot) : 0;
      const nextActiveTotal = Number(
        (currentActiveTotal - previousWeight + nextWeight).toFixed(2)
      );
      if (nextActiveTotal > 100) {
        await connection.rollback();
        return res.status(400).json({
          message: `Total bobot kriteria aktif akan menjadi ${nextActiveTotal}%. Maksimal 100%.`
        });
      }
    }

    if (creating) {
      const fields = Object.keys(values);
      const placeholders = fields.map(() => "?").join(", ");
      const [result] = await connection.execute(
        `INSERT INTO \`${resource.table}\` (${fields.map((field) => `\`${field}\``).join(", ")})
         VALUES (${placeholders})`,
        fields.map((field) => values[field])
      );
      id = resource.key === "id" ? result.insertId : values[resource.key];
      if (resource.tracksStatus && values.status) {
        await connection.execute(
          `INSERT INTO pekerjaan_status_log (pekerjaan_id, status_lama, status_baru, diubah_oleh)
           VALUES (?, NULL, ?, ?)`,
          [id, values.status, req.adminUserId]
        );
      }
      if (resource.table === "rencana_pekerjaan") {
        await connection.execute(
          `INSERT INTO rencana_status_log
             (rencana_id, status_lama, status_baru, diubah_oleh)
           VALUES (?, NULL, 'draft', ?)`,
          [id, req.adminUserId]
        );
      }
    } else {
      const fields = Object.keys(values).filter((field) =>
        !resource.composite?.includes(field) &&
        !resource.fields.find((item) => item.name === field)?.immutable
      );
      if (fields.length) {
        const keyWhere = resource.composite
          ? resource.composite.map((field) => `\`${field}\` = ?`).join(" AND ")
          : `\`${resource.key}\` = ?`;
        const keyValues = resource.composite
          ? String(itemId).split(":").map(Number)
          : [itemId];
        let oldStatus = null;
        if (resource.tracksStatus && values.status) {
          const [oldRows] = await connection.execute(
            "SELECT status FROM pekerjaan WHERE id = ? FOR UPDATE",
            [itemId]
          );
          if (!oldRows.length) {
            await connection.rollback();
            return res.status(404).json({ message: "Data tidak ditemukan." });
          }
          oldStatus = oldRows[0].status;
        }
        if (req.params.resource === "progres_log") {
          const [progressRows] = await connection.execute(
            `SELECT pl.pekerjaan_id, pl.nilai_progres, pl.status_verifikasi,
                    pk.penanggung_jawab_id, pk.kode, pk.nama_pekerjaan
             FROM progres_log pl
             JOIN pekerjaan pk ON pk.id = pl.pekerjaan_id
             WHERE pl.id = ? FOR UPDATE`,
            [itemId]
          );
          if (!progressRows.length) {
            await connection.rollback();
            return res.status(404).json({ message: "Laporan progres tidak ditemukan." });
          }
          const progress = progressRows[0];
          await connection.execute(
            `UPDATE progres_log
             SET status_verifikasi = ?, catatan_verifikasi = ?,
                 diverifikasi_oleh = ?,
                 tgl_verifikasi = IF(? = 'menunggu', NULL, CURRENT_TIMESTAMP)
             WHERE id = ?`,
            [
              values.status_verifikasi,
              values.catatan_verifikasi,
              values.status_verifikasi === "menunggu" ? null : req.adminUserId,
              values.status_verifikasi,
              itemId
            ]
          );
          const [verifiedRows] = await connection.execute(
            `SELECT nilai_progres
             FROM progres_log
             WHERE pekerjaan_id = ? AND status_verifikasi = 'disetujui'
             ORDER BY tanggal_update DESC, id DESC
             LIMIT 1`,
            [progress.pekerjaan_id]
          );
          await connection.execute(
            `UPDATE pekerjaan
             SET progres_terverifikasi = ?
             WHERE id = ?`,
            [verifiedRows.length ? verifiedRows[0].nilai_progres : 0, progress.pekerjaan_id]
          );
          if (values.status_verifikasi === "dikembalikan" &&
              progress.status_verifikasi !== "dikembalikan") {
            const message = values.catatan_verifikasi
              ? `Progres pekerjaan ${progress.kode} dikembalikan: ${values.catatan_verifikasi}`.slice(0, 255)
              : `Progres pekerjaan ${progress.kode} perlu diperbaiki.`;
            await connection.execute(
              `INSERT INTO notifikasi (user_id, pekerjaan_id, tipe, pesan)
               VALUES (?, ?, 'progres_dikembalikan', ?)`,
              [progress.penanggung_jawab_id, progress.pekerjaan_id, message]
            );
          }
          await connection.commit();
          return res.json({
            message: `Progres ${progress.kode} berhasil ${values.status_verifikasi === "disetujui" ? "disetujui" : values.status_verifikasi === "dikembalikan" ? "dikembalikan" : "diperbarui"}.`,
            id: itemId
          });
        }
        const [result] = await connection.execute(
          `UPDATE \`${resource.table}\`
           SET ${fields.map((field) => `\`${field}\` = ?`).join(", ")}
           WHERE ${keyWhere}`,
          [...fields.map((field) => values[field]), ...keyValues]
        );
        if (result.affectedRows === 0) {
          const [existing] = await connection.execute(
            `SELECT 1 FROM \`${resource.table}\` WHERE ${keyWhere} LIMIT 1`,
            keyValues
          );
          if (!existing.length) {
            await connection.rollback();
            return res.status(404).json({ message: "Data tidak ditemukan." });
          }
        }
        if (resource.tracksStatus && oldStatus && oldStatus !== values.status) {
          await connection.execute(
            `INSERT INTO pekerjaan_status_log
              (pekerjaan_id, status_lama, status_baru, diubah_oleh)
             VALUES (?, ?, ?, ?)`,
            [itemId, oldStatus, values.status, req.adminUserId]
          );
        }
      }
    }
    await connection.commit();
    return res.status(creating ? 201 : 200).json({
      message: `${resource.label} berhasil ${creating ? "ditambahkan" : "diperbarui"}.`,
      id
    });
  } catch (error) {
    if (connection) await connection.rollback();
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "Data dengan kode atau kunci tersebut sudah ada." });
    }
    if (error.code === "ER_NO_REFERENCED_ROW_2" || error.code === "ER_NO_REFERENCED_ROW") {
      return res.status(400).json({ message: "Relasi data tidak valid atau data terkait tidak ditemukan." });
    }
    if (error.code === "ER_ROW_IS_REFERENCED_2" || error.code === "ER_ROW_IS_REFERENCED") {
      return res.status(409).json({ message: "Data masih digunakan oleh relasi lain dan tidak dapat diubah." });
    }
    console.error(`Admin ${resource.label} save error:`, error);
    return res.status(500).json({ message: `Gagal menyimpan ${resource.label}.` });
  } finally {
    if (connection) connection.release();
  }
}

app.put("/api/admin/kriteria-evaluasi/bobot", requireAdmin, async (req, res) => {
  const criteria = req.body?.criteria;
  if (!Array.isArray(criteria) || criteria.length === 0) {
    return res.status(400).json({ message: "Daftar bobot kriteria tidak valid." });
  }

  const updates = new Map();
  for (const item of criteria) {
    const id = Number(item?.id);
    const bobot = Number(item?.bobot);
    const aktif = item?.aktif === true || item?.aktif === 1 || item?.aktif === "1" ? 1 :
      item?.aktif === false || item?.aktif === 0 || item?.aktif === "0" ? 0 : null;
    if (!Number.isSafeInteger(id) || id < 1 ||
        !Number.isFinite(bobot) || bobot < 0 || bobot > 100 ||
        Number(bobot.toFixed(2)) !== bobot || aktif === null ||
        updates.has(id)) {
      return res.status(400).json({ message: "Setiap kriteria harus memiliki ID, bobot 0–100 dengan maksimal 2 desimal, dan status aktif yang valid." });
    }
    updates.set(id, { bobot, aktif });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [existing] = await connection.execute(
      "SELECT id FROM kriteria_evaluasi FOR UPDATE"
    );
    if (existing.length !== updates.size ||
        existing.some((item) => !updates.has(Number(item.id)))) {
      await connection.rollback();
      return res.status(409).json({ message: "Daftar kriteria berubah. Muat ulang data sebelum menyimpan bobot." });
    }

    const activeTotal = Number([...updates.values()]
      .reduce((total, item) => item.aktif ? total + item.bobot : total, 0)
      .toFixed(2));
    if (activeTotal !== 100) {
      await connection.rollback();
      return res.status(400).json({
        message: `Total bobot kriteria aktif harus tepat 100%. Total saat ini ${activeTotal}%.`
      });
    }

    for (const [id, item] of updates) {
      await connection.execute(
        "UPDATE kriteria_evaluasi SET bobot = ?, aktif = ? WHERE id = ?",
        [item.bobot, item.aktif, id]
      );
    }
    await connection.commit();
    return res.json({ message: "Bobot kriteria berhasil diperbarui.", total: activeTotal });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Admin evaluation criteria weights update error:", error);
    return res.status(500).json({ message: "Gagal memperbarui bobot kriteria evaluasi." });
  } finally {
    if (connection) connection.release();
  }
});

app.post("/api/admin/data/:resource", requireAdmin, (req, res) =>
  saveAdminResource(req, res, true)
);

app.put("/api/admin/data/:resource/:id", requireAdmin, (req, res) =>
  saveAdminResource(req, res, false)
);

app.delete("/api/admin/data/:resource/:id", requireAdmin, async (req, res) => {
  const resource = adminResources[req.params.resource];
  if (!resource) return res.status(404).json({ message: "Modul Admin tidak ditemukan." });
  if (!resource.deletable || resource.key !== "id") {
    return res.status(403).json({ message: `${resource.label} tidak dapat dihapus.` });
  }

  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    return res.status(400).json({ message: "ID data tidak valid." });
  }

  try {
    if (resource.protectedCodes?.length) {
      const [protectedRows] = await pool.execute(
        `SELECT kode FROM \`${resource.table}\`
         WHERE id = ? AND kode IN (${resource.protectedCodes.map(() => "?").join(", ")})
         LIMIT 1`,
        [id, ...resource.protectedCodes]
      );
      if (protectedRows.length) {
        return res.status(409).json({
          message: "Role bawaan sistem tidak dapat dihapus."
        });
      }
    }

    const [result] = await pool.execute(
      `DELETE FROM \`${resource.table}\` WHERE \`${resource.key}\` = ?`,
      [id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Data tidak ditemukan." });
    }

    return res.json({ message: `${resource.label} berhasil dihapus.` });
  } catch (error) {
    if (error.code === "ER_ROW_IS_REFERENCED_2" || error.code === "ER_ROW_IS_REFERENCED") {
      return res.status(409).json({
        message: `${resource.label} masih digunakan oleh data lain dan tidak dapat dihapus.`
      });
    }
    console.error(`Admin ${resource.label} delete error:`, error);
    return res.status(500).json({ message: `Gagal menghapus ${resource.label}.` });
  }
});

app.get("/api/admin/reports", requireAdmin, async (req, res) => {
  try {
    const [deadlines] = await pool.query(
      `SELECT * FROM v_monitoring_deadline
       WHERE kondisi_deadline IN ('terlambat','perlu_perhatian')
       ORDER BY sisa_hari ASC, kode ASC LIMIT 200`
    );
    return res.json({ deadlines });
  } catch (error) {
    console.error("Admin reports error:", error);
    return res.status(500).json({ message: "Gagal mengambil laporan SIMON." });
  }
});

app.get("/api/planner/dashboard", requirePlanner, async (req, res) => {
  try {
    const [summaryRows] = await pool.execute(
      `SELECT
         COUNT(*) AS total_rencana,
         COALESCE(SUM(rp.status = 'draft'), 0) AS rencana_draft,
         COALESCE(SUM(rp.status = 'menunggu_review'), 0) AS rencana_menunggu_review,
         COALESCE(SUM(rp.status = 'revisi'), 0) AS rencana_revisi,
         COALESCE(SUM(rp.status = 'disetujui'), 0) AS rencana_disetujui,
         COALESCE(SUM(rp.status IN ('disetujui', 'berjalan')), 0) AS rencana_berjalan,
         COALESCE(SUM(rp.status = 'selesai'), 0) AS rencana_selesai
       FROM rencana_pekerjaan rp
       JOIN users plan_owner ON plan_owner.id = rp.dibuat_oleh
       WHERE plan_owner.divisi_id = ?`,
      [req.plannerDivisionId]
    );
    const manualRencanaExpression = await hasManualRencanaColumn()
      ? "rp.rencana"
      : "NULL";
    const [plans] = await pool.execute(
      `SELECT
         rp.id,
         rp.rencana_asal_id,
         ${manualRencanaExpression} AS rencana,
         rp.tipe_rencana,
         rp.tahun_plan,
         YEAR(rp.tgl_rencana_mulai) AS tahun_rencana,
         rp.jangka,
         rp.jenis_id,
         rp.fungsi_id,
         rp.prioritas_id,
         rp.judul,
         rp.ruang_lingkup,
         rp.target,
         rp.dasar_permintaan,
         rp.media_permintaan,
         rp.status,
         rp.tgl_rencana_mulai,
         rp.durasi_hari,
         rp.tgl_rencana_selesai,
         rp.pic_awal_id,
         initial_pic.nama AS pic_awal_nama,
         rp.alasan_batal,
         rp.created_at,
         rp.updated_at,
         jp.kode AS jenis_kode,
         jp.nama AS jenis_pekerjaan,
         f.nama AS fungsi,
         p.nama AS prioritas,
         (SELECT MIN(submit_log.created_at)
          FROM rencana_status_log submit_log
          WHERE submit_log.rencana_id = rp.id
            AND submit_log.status_baru = 'menunggu_review') AS tgl_dikirim_supervisor,
         (SELECT MAX(approval_log.created_at)
          FROM rencana_status_log approval_log
          WHERE approval_log.rencana_id = rp.id
            AND approval_log.status_baru = 'disetujui') AS tgl_persetujuan,
         (SELECT reviewer.nama
          FROM rencana_status_log review_log
          LEFT JOIN users reviewer ON reviewer.id = review_log.diubah_oleh
          WHERE review_log.rencana_id = rp.id
            AND review_log.status_baru IN ('disetujui', 'revisi')
          ORDER BY review_log.created_at DESC, review_log.id DESC
          LIMIT 1) AS supervisor_nama,
         COALESCE(work.jumlah_pekerjaan, 0) AS jumlah_pekerjaan,
         COALESCE(work.jumlah_pekerjaan_selesai_terverifikasi, 0)
           AS jumlah_pekerjaan_selesai_terverifikasi,
         COALESCE(work.rata_progres, 0) AS rata_progres,
         work.nomor_rencana,
         work.pic_nama,
         milestones.tgl_mulai_draft,
         milestones.tgl_released_vp_it,
         milestones.tgl_masuk_bod,
         milestones.tgl_rilis
       FROM rencana_pekerjaan rp
       JOIN users plan_owner ON plan_owner.id = rp.dibuat_oleh
       LEFT JOIN users initial_pic ON initial_pic.id = rp.pic_awal_id
       JOIN jenis_pekerjaan jp ON jp.id = rp.jenis_id
       LEFT JOIN fungsi f ON f.id = rp.fungsi_id
       JOIN prioritas p ON p.id = rp.prioritas_id
       LEFT JOIN (
         SELECT
           rencana_id,
           COUNT(*) AS jumlah_pekerjaan,
           SUM(
             pk.status = 'selesai' AND pk.progres_terverifikasi = 100
           ) AS jumlah_pekerjaan_selesai_terverifikasi,
           ROUND(AVG(pk.progres_terverifikasi)) AS rata_progres,
           GROUP_CONCAT(
             DISTINCT COALESCE(NULLIF(pk.nomor_dokumen, ''), pk.kode)
             ORDER BY pk.kode SEPARATOR ', '
           ) AS nomor_rencana,
           GROUP_CONCAT(DISTINCT pic.nama ORDER BY pic.nama SEPARATOR ', ') AS pic_nama
         FROM pekerjaan pk
         LEFT JOIN users pic ON pic.id = pk.penanggung_jawab_id
         WHERE pk.rencana_id IS NOT NULL
         GROUP BY pk.rencana_id
       ) work ON work.rencana_id = rp.id
       LEFT JOIN (
         SELECT
           pk.rencana_id,
           MAX(CASE WHEN t.kode = 'MULAI_DRAFT' THEN pt.tanggal END) AS tgl_mulai_draft,
           MAX(CASE WHEN t.kode = 'RELEASE_VP' THEN pt.tanggal END) AS tgl_released_vp_it,
           MAX(CASE WHEN t.kode = 'MASUK_BOD' THEN pt.tanggal END) AS tgl_masuk_bod,
           MAX(CASE WHEN t.kode = 'RILIS' THEN pt.tanggal END) AS tgl_rilis
         FROM pekerjaan pk
         JOIN pekerjaan_tahapan pt ON pt.pekerjaan_id = pk.id
         JOIN tahapan t ON t.id = pt.tahapan_id
         WHERE pk.rencana_id IS NOT NULL
         GROUP BY pk.rencana_id
       ) milestones ON milestones.rencana_id = rp.id
       WHERE plan_owner.divisi_id = ?
       ORDER BY rp.updated_at DESC, rp.id DESC
      `,
      [req.plannerDivisionId]
    );
    const [jenisPekerjaan] = await pool.execute(
      "SELECT id, kode, nama FROM jenis_pekerjaan WHERE aktif = 1 ORDER BY nama"
    );
    const [jenisPekerjaanFilter] = await pool.execute(
      "SELECT id, kode, nama, aktif FROM jenis_pekerjaan ORDER BY aktif DESC, nama"
    );
    const [fungsi] = await pool.execute(
      "SELECT id, nama FROM fungsi WHERE aktif = 1 ORDER BY nama"
    );
    const [prioritas] = await pool.execute(
      "SELECT id, nama FROM prioritas ORDER BY id"
    );
    const [staff] = await pool.execute(
      `SELECT u.id, u.nama, u.username
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.aktif = 1 AND u.deleted_at IS NULL
         AND r.kode = 'staff' AND u.divisi_id = ?
       ORDER BY u.nama`,
      [req.plannerDivisionId]
    );
    const latestEvaluationCondition = `NOT EXISTS (
      SELECT 1
      FROM evaluasi_pekerjaan newer
      WHERE newer.pekerjaan_id = ep.pekerjaan_id
        AND (
          newer.evaluasi_ke > ep.evaluasi_ke
          OR (
            newer.evaluasi_ke = ep.evaluasi_ke
            AND (
              newer.tgl_evaluasi > ep.tgl_evaluasi
              OR (newer.tgl_evaluasi = ep.tgl_evaluasi AND newer.id > ep.id)
            )
          )
        )
    )`;
    const [evaluationRows] = await pool.execute(
      `SELECT
         COUNT(*) AS jumlah_dievaluasi,
         ROUND(AVG(ep.skor_akhir), 2) AS rata_rata,
         COALESCE(SUM(
           CASE WHEN NULLIF(TRIM(ep.rekomendasi), '') IS NOT NULL THEN 1 ELSE 0 END
         ), 0) AS jumlah_rekomendasi
       FROM evaluasi_pekerjaan ep
       JOIN pekerjaan pk ON pk.id = ep.pekerjaan_id
       LEFT JOIN rencana_pekerjaan rp ON rp.id = pk.rencana_id
       LEFT JOIN users plan_owner ON plan_owner.id = rp.dibuat_oleh
       WHERE COALESCE(pk.divisi_id, plan_owner.divisi_id) = ?
         AND ${latestEvaluationCondition}`,
      [req.plannerDivisionId]
    );
    const [evaluationResults] = await pool.execute(
      `SELECT
         ep.id,
         ep.pekerjaan_id,
         ep.evaluasi_ke,
         ep.skor_akhir,
         ep.catatan,
         ep.rekomendasi,
         ep.tgl_evaluasi,
         pk.nama_pekerjaan,
         pk.rencana_id,
         ${manualRencanaExpression} AS nama_rencana,
         pk.penanggung_jawab_id,
         staff.nama AS staff_nama,
         jp.id AS jenis_id,
         jp.nama AS jenis_pekerjaan,
         evaluator.nama AS evaluator_nama
       FROM evaluasi_pekerjaan ep
       JOIN pekerjaan pk ON pk.id = ep.pekerjaan_id
       LEFT JOIN rencana_pekerjaan rp ON rp.id = pk.rencana_id
       LEFT JOIN users plan_owner ON plan_owner.id = rp.dibuat_oleh
       JOIN users staff ON staff.id = pk.penanggung_jawab_id
       LEFT JOIN jenis_pekerjaan jp ON jp.id = pk.jenis_id
       JOIN users evaluator ON evaluator.id = ep.evaluator_id
       WHERE COALESCE(pk.divisi_id, plan_owner.divisi_id) = ?
         AND ${latestEvaluationCondition}
       ORDER BY ep.tgl_evaluasi DESC, ep.id DESC`,
      [req.plannerDivisionId]
    );
    const [latestEvaluations] = await pool.execute(
      `SELECT
         ep.id,
         ep.catatan,
         ep.rekomendasi,
         ep.tgl_evaluasi,
         pk.nama_pekerjaan
       FROM evaluasi_pekerjaan ep
       JOIN pekerjaan pk ON pk.id = ep.pekerjaan_id
       WHERE pk.divisi_id = ?
       ORDER BY ep.tgl_evaluasi DESC, ep.id DESC
       LIMIT 1`,
      [req.plannerDivisionId]
    );
    let evaluationCriteria = [];
    if (latestEvaluations.length) {
      const [criteriaRows] = await pool.execute(
        `SELECT ke.nama, ke.bobot, en.skor, en.catatan
         FROM evaluasi_nilai en
         JOIN kriteria_evaluasi ke ON ke.id = en.kriteria_id
         JOIN evaluasi_pekerjaan ep ON ep.id = en.evaluasi_id
         JOIN pekerjaan pk ON pk.id = ep.pekerjaan_id
         WHERE en.evaluasi_id = ? AND pk.divisi_id = ?
         ORDER BY ke.nama`,
        [latestEvaluations[0].id, req.plannerDivisionId]
      );
      evaluationCriteria = criteriaRows;
    }
    const [notifications] = await pool.execute(
      `SELECT n.id, n.rencana_id, n.tipe, n.pesan, n.dibaca_at, n.created_at,
              rp.judul AS judul_rencana
       FROM notifikasi n
       LEFT JOIN rencana_pekerjaan rp ON rp.id = n.rencana_id
       WHERE n.user_id = ?
       ORDER BY n.created_at DESC, n.id DESC
       LIMIT 8`,
      [req.plannerUserId]
    );

    return res.json({
      summary: summaryRows[0],
      evaluation: {
        ...evaluationRows[0],
        summary: null,
        latest: latestEvaluations[0] || null,
        criteria: evaluationCriteria,
        results: evaluationResults
      },
      plans,
      notifications,
      options: { jenisPekerjaan, jenisPekerjaanFilter, fungsi, prioritas, staff }
    });
  } catch (error) {
    console.error("Planner dashboard error:", error);
    return res.status(500).json({
      message: "Gagal mengambil ringkasan dashboard planner."
    });
  }
});

app.get("/api/planner/evaluations/:id", requirePlanner, async (req, res) => {
  const evaluationId = Number(req.params.id);
  if (!Number.isSafeInteger(evaluationId) || evaluationId < 1) {
    return res.status(400).json({ message: "ID evaluasi tidak valid." });
  }

  try {
    const evaluatorColumnAvailable = await hasJobEvaluatorColumn();
    const manualRencanaExpression = await hasManualRencanaColumn()
      ? "rp.rencana"
      : "NULL";
    const [evaluations] = await pool.execute(
      `SELECT
         ep.id,
         ep.evaluasi_ke,
         ep.skor_akhir,
         ep.catatan,
         ep.rekomendasi,
         ep.tgl_evaluasi,
         ep.evaluator_id,
         evaluator.nama AS evaluator_nama,
         pk.id AS pekerjaan_id,
         pk.nama_pekerjaan,
         pk.rencana_id,
         ${manualRencanaExpression} AS nama_rencana,
         staff.nama AS staff_nama,
         d.nama AS divisi_nama,
         pk.tgl_mulai,
         pk.deadline,
         pk.tgl_selesai_aktual,
         jp.nama AS jenis_pekerjaan
       FROM evaluasi_pekerjaan ep
       JOIN pekerjaan pk ON pk.id = ep.pekerjaan_id
       LEFT JOIN rencana_pekerjaan rp ON rp.id = pk.rencana_id
       LEFT JOIN users plan_owner ON plan_owner.id = rp.dibuat_oleh
       JOIN users staff ON staff.id = pk.penanggung_jawab_id
       LEFT JOIN divisi d ON d.id = COALESCE(pk.divisi_id, plan_owner.divisi_id)
       LEFT JOIN jenis_pekerjaan jp ON jp.id = pk.jenis_id
       JOIN users evaluator ON evaluator.id = ep.evaluator_id
       WHERE ep.id = ?
         AND COALESCE(pk.divisi_id, plan_owner.divisi_id) = ?
       LIMIT 1`,
      [evaluationId, req.plannerDivisionId]
    );

    if (!evaluations.length) {
      return res.status(404).json({
        message: "Hasil evaluasi tidak ditemukan pada divisi Anda."
      });
    }

    const [criteria] = await pool.execute(
      `SELECT ke.nama, ke.deskripsi, ke.bobot, en.skor, en.catatan
       FROM evaluasi_nilai en
       JOIN kriteria_evaluasi ke ON ke.id = en.kriteria_id
       WHERE en.evaluasi_id = ?
       ORDER BY ke.nama`,
      [evaluationId]
    );

    return res.json({ evaluation: evaluations[0], criteria });
  } catch (error) {
    console.error("Planner evaluation detail error:", error);
    return res.status(500).json({
      message: "Gagal mengambil detail hasil evaluasi."
    });
  }
});

app.get("/api/staff/dashboard", requireStaff, async (req, res) => {
  try {
    const [summaryRows] = await pool.execute(
      `SELECT
         COUNT(*) AS total_pekerjaan,
         COALESCE(SUM(pk.status = 'belum_dimulai'), 0) AS pekerjaan_belum_dimulai,
         COALESCE(SUM(pk.status = 'berjalan'), 0) AS pekerjaan_berjalan,
         COALESCE(SUM(pk.status = 'menunggu_evaluasi'), 0) AS menunggu_evaluasi,
         COALESCE(SUM(pk.status = 'selesai'), 0) AS pekerjaan_selesai,
         COALESCE(SUM(
           pk.status NOT IN ('selesai', 'dibatalkan')
           AND pk.deadline < CURDATE()
         ), 0) AS pekerjaan_terlambat,
         COALESCE(SUM(
           pk.status NOT IN ('selesai', 'dibatalkan')
           AND pk.deadline BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 7 DAY)
         ), 0) AS deadline_mendekat
       FROM pekerjaan pk
       WHERE pk.penanggung_jawab_id = ?`,
      [req.staffUserId]
    );

    const [attentionRows] = await pool.execute(
      `SELECT
         COALESCE(SUM(latest.status_verifikasi = 'dikembalikan'), 0) AS progres_dikembalikan,
         COALESCE(SUM(latest.status_verifikasi = 'menunggu'), 0) AS progres_menunggu
       FROM (
         SELECT pl.status_verifikasi
         FROM progres_log pl
         JOIN (
           SELECT pekerjaan_id, MAX(id) AS latest_id
           FROM progres_log
           GROUP BY pekerjaan_id
         ) latest_ids ON latest_ids.latest_id = pl.id
         JOIN pekerjaan pk ON pk.id = pl.pekerjaan_id
         WHERE pk.penanggung_jawab_id = ?
       ) latest`,
      [req.staffUserId]
    );

    const [weeklyProgressRows] = await pool.execute(
      `SELECT
         COUNT(*) AS diajukan,
         COALESCE(SUM(status_verifikasi = 'disetujui'), 0) AS disetujui
       FROM progres_log
       WHERE diperbarui_oleh = ?
         AND tanggal_update >= DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) DAY)
         AND tanggal_update <= CURDATE()`,
      [req.staffUserId]
    );

    const [tasks] = await pool.execute(
      `SELECT
         pk.id,
         pk.kode,
         pk.nama_pekerjaan,
         pk.deskripsi,
         pk.tgl_mulai,
         pk.deadline,
         pk.progres_terakhir,
         pk.progres_terverifikasi,
         pk.status,
         pk.nomor_dokumen,
         pk.supervisor_id,
         p.nama AS prioritas,
         f.nama AS fungsi,
         d.nama AS divisi,
         s.nama AS supervisor_nama,
         latest.nilai_progres AS progres_terbaru,
         latest.status_verifikasi AS status_verifikasi_terbaru,
         latest.tanggal_update AS progres_diperbarui,
         approved.nilai_progres AS progres_disetujui_terakhir,
         approved.tanggal_update AS progres_disetujui_tanggal,
         approved.catatan AS catatan_progres_disetujui,
         approver.nama AS progres_disetujui_oleh,
         (
           SELECT pt.tahapan_id
           FROM pekerjaan_tahapan pt
           WHERE pt.pekerjaan_id = pk.id
           ORDER BY pt.tanggal DESC, pt.id DESC
           LIMIT 1
         ) AS tahapan_saat_ini
       FROM pekerjaan pk
       JOIN prioritas p ON p.id = pk.prioritas_id
       LEFT JOIN fungsi f ON f.id = pk.fungsi_id
       LEFT JOIN divisi d ON d.id = pk.divisi_id
       LEFT JOIN users s ON s.id = pk.supervisor_id
       LEFT JOIN (
         SELECT pl.pekerjaan_id, pl.nilai_progres, pl.status_verifikasi, pl.tanggal_update
         FROM progres_log pl
         JOIN (
           SELECT pekerjaan_id, MAX(id) AS latest_id
           FROM progres_log
           WHERE diperbarui_oleh = ?
           GROUP BY pekerjaan_id
         ) latest_ids ON latest_ids.latest_id = pl.id
       ) latest ON latest.pekerjaan_id = pk.id
       LEFT JOIN (
         SELECT pl.pekerjaan_id, pl.nilai_progres, pl.tanggal_update,
                pl.catatan, pl.diverifikasi_oleh
         FROM progres_log pl
         JOIN (
           SELECT pekerjaan_id, MAX(id) AS latest_id
           FROM progres_log
           WHERE status_verifikasi = 'disetujui'
           GROUP BY pekerjaan_id
         ) approved_ids ON approved_ids.latest_id = pl.id
       ) approved ON approved.pekerjaan_id = pk.id
       LEFT JOIN users approver ON approver.id = approved.diverifikasi_oleh
       WHERE pk.penanggung_jawab_id = ?
       ORDER BY
         CASE
           WHEN pk.status NOT IN ('selesai', 'dibatalkan') AND pk.deadline < CURDATE() THEN 0
           WHEN pk.status IN ('belum_dimulai', 'berjalan', 'tertunda', 'menunggu_evaluasi') THEN 1
           ELSE 2
         END,
         pk.deadline ASC,
         pk.updated_at DESC
      `,
      [req.staffUserId, req.staffUserId]
    );

    const [stages] = await pool.execute(
      `SELECT id, nama, urutan
       FROM tahapan
       WHERE aktif = 1
       ORDER BY urutan, nama`
    );

    const [notifications] = await pool.execute(
      `SELECT
         n.id,
         n.tipe,
         n.pesan,
         n.dibaca_at,
         n.created_at,
         n.pekerjaan_id,
         pk.kode AS kode_pekerjaan,
         pk.nama_pekerjaan
       FROM notifikasi n
       LEFT JOIN pekerjaan pk ON pk.id = n.pekerjaan_id
       WHERE n.user_id = ?
       ORDER BY n.created_at DESC, n.id DESC
       LIMIT 6`,
      [req.staffUserId]
    );

    const [progressHistory] = await pool.execute(
      `SELECT
         pl.id,
         pl.pekerjaan_id,
         pl.nilai_progres,
         pl.tanggal_update,
         pl.catatan,
         pl.status_verifikasi,
         pl.catatan_verifikasi,
         pl.tgl_verifikasi,
         pl.created_at,
         pk.kode AS kode_pekerjaan,
         pk.nama_pekerjaan,
         verifier.nama AS diverifikasi_oleh_nama,
         (
           SELECT COUNT(*)
           FROM lampiran la
           WHERE la.progres_log_id = pl.id
         ) AS jumlah_lampiran
       FROM progres_log pl
       JOIN pekerjaan pk ON pk.id = pl.pekerjaan_id
       LEFT JOIN users verifier ON verifier.id = pl.diverifikasi_oleh
       WHERE pk.penanggung_jawab_id = ?
         AND pl.diperbarui_oleh = ?
       ORDER BY pl.created_at DESC, pl.id DESC
       LIMIT 20`,
      [req.staffUserId, req.staffUserId]
    );

    const [progressAttachments] = await pool.execute(
      `SELECT la.id, la.progres_log_id, la.nama_file
       FROM lampiran la
       JOIN progres_log pl ON pl.id = la.progres_log_id
       JOIN pekerjaan pk ON pk.id = pl.pekerjaan_id
       WHERE pk.penanggung_jawab_id = ?
         AND pl.diperbarui_oleh = ?
       ORDER BY la.id`,
      [req.staffUserId, req.staffUserId]
    );
    const attachmentsByProgress = new Map();
    for (const attachment of progressAttachments) {
      const progressId = Number(attachment.progres_log_id);
      const attachments = attachmentsByProgress.get(progressId) || [];
      attachments.push({ id: attachment.id, nama_file: attachment.nama_file });
      attachmentsByProgress.set(progressId, attachments);
    }

    return res.json({
      summary: {
        ...summaryRows[0],
        ...attentionRows[0],
        progres_minggu_ini: weeklyProgressRows[0].diajukan,
        progres_disetujui_minggu_ini: weeklyProgressRows[0].disetujui
      },
      tasks,
      notifications,
      progressHistory: progressHistory.map((item) => ({
        ...item,
        lampiran: attachmentsByProgress.get(Number(item.id)) || []
      })),
      stages
    });
  } catch (error) {
    console.error("Staff dashboard error:", error);
    return res.status(500).json({
      message: "Gagal mengambil ringkasan dashboard staff."
    });
  }
});

app.get("/api/staff/progress-history", requireStaff, async (req, res) => {
  const page = Number(req.query.page || 1);
  const pageSize = Number(req.query.page_size || 10);
  const search = String(req.query.search || "").trim();
  const jobStatus = String(req.query.status_pekerjaan || "all");
  const dateFrom = String(req.query.tanggal_mulai || "");
  const dateTo = String(req.query.tanggal_akhir || "");
  const validDate = (value) => {
    if (!value) return true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  };
  const validJobStatuses = new Set([
    "belum_dimulai",
    "berjalan",
    "tertunda",
    "menunggu_evaluasi",
    "selesai",
    "dibatalkan",
  ]);
  if (!Number.isSafeInteger(page) || page < 1) {
    return res.status(400).json({ message: "Nomor halaman tidak valid." });
  }
  if (![10, 25, 50].includes(pageSize)) {
    return res.status(400).json({ message: "Jumlah baris harus 10, 25, atau 50." });
  }
  if (jobStatus !== "all" && !validJobStatuses.has(jobStatus)) {
    return res.status(400).json({ message: "Filter status tidak valid." });
  }
  if (!validDate(dateFrom) || !validDate(dateTo) || (dateFrom && dateTo && dateFrom > dateTo)) {
    return res.status(400).json({ message: "Rentang tanggal pekerjaan tidak valid." });
  }
  const offset = (page - 1) * pageSize;
  if (!Number.isSafeInteger(offset)) {
    return res.status(400).json({ message: "Nomor halaman terlalu besar." });
  }

  const conditions = [
    `(pk.penanggung_jawab_id = ? OR EXISTS (
      SELECT 1
      FROM progres_log own_progress
      WHERE own_progress.pekerjaan_id = pk.id
        AND own_progress.diperbarui_oleh = ?
    ))`,
  ];
  const filterValues = [];
  if (search) {
    conditions.push("(pk.kode LIKE ? OR pk.nama_pekerjaan LIKE ?)");
    filterValues.push(`%${search}%`, `%${search}%`);
  }
  if (jobStatus !== "all") {
    conditions.push("pk.status = ?");
    filterValues.push(jobStatus);
  }
  if (dateFrom) {
    conditions.push("pk.tgl_mulai >= ?");
    filterValues.push(dateFrom);
  }
  if (dateTo) {
    conditions.push("pk.tgl_mulai <= ?");
    filterValues.push(dateTo);
  }
  const whereClause = conditions.join(" AND ");
  const ownershipValues = [req.staffUserId, req.staffUserId];

  try {
    const [countRows] = await pool.execute(
      `SELECT COUNT(*) AS total
       FROM pekerjaan pk
       WHERE ${whereClause}`,
      [...ownershipValues, ...filterValues]
    );
    const total = Number(countRows[0]?.total) || 0;
    const [jobs] = await pool.execute(
      `SELECT
         pk.id,
         pk.kode,
         pk.nama_pekerjaan,
         COALESCE(NULLIF(rp.rencana, ''), rp.judul) AS nama_proyek,
         supervisor.nama AS nama_supervisor,
         pk.tgl_mulai,
         pk.deadline,
         pk.status AS status_pekerjaan,
         COALESCE((
           SELECT latest.nilai_progres
           FROM progres_log latest
           WHERE latest.pekerjaan_id = pk.id
             AND latest.diperbarui_oleh = ?
           ORDER BY latest.tanggal_update DESC, latest.id DESC
           LIMIT 1
         ), 0) AS progres_terakhir,
         (
           SELECT COUNT(*)
           FROM progres_log own_progress
           WHERE own_progress.pekerjaan_id = pk.id
             AND own_progress.diperbarui_oleh = ?
         ) AS jumlah_pembaruan
       FROM pekerjaan pk
       LEFT JOIN rencana_pekerjaan rp ON rp.id = pk.rencana_id
       LEFT JOIN users supervisor ON supervisor.id = pk.supervisor_id
       WHERE ${whereClause}
       ORDER BY pk.tgl_mulai DESC, pk.id DESC
       LIMIT ? OFFSET ?`,
      [req.staffUserId, req.staffUserId, ...ownershipValues, ...filterValues, pageSize, offset]
    );

    return res.json({
      jobs,
      total,
      page,
      pageSize,
    });
  } catch (error) {
    console.error("Staff progress jobs error:", error);
    return res.status(500).json({
      message: "Gagal mengambil daftar riwayat pekerjaan staff."
    });
  }
});

app.get("/api/staff/progress-history/jobs/:id", requireStaff, async (req, res) => {
  const taskId = Number(req.params.id);
  if (!Number.isSafeInteger(taskId) || taskId < 1) {
    return res.status(400).json({ message: "ID pekerjaan tidak valid." });
  }

  try {
    const [jobs] = await pool.execute(
      `SELECT
         pk.id,
         pk.kode,
         pk.nama_pekerjaan,
         COALESCE(NULLIF(rp.rencana, ''), rp.judul) AS nama_proyek,
         supervisor.nama AS nama_supervisor,
         pk.tgl_mulai,
         pk.deadline,
         pk.status AS status_pekerjaan,
         COALESCE((
           SELECT latest.nilai_progres
           FROM progres_log latest
           WHERE latest.pekerjaan_id = pk.id
             AND latest.diperbarui_oleh = ?
           ORDER BY latest.tanggal_update DESC, latest.id DESC
           LIMIT 1
         ), 0) AS progres_terakhir
       FROM pekerjaan pk
       LEFT JOIN rencana_pekerjaan rp ON rp.id = pk.rencana_id
       LEFT JOIN users supervisor ON supervisor.id = pk.supervisor_id
       WHERE pk.id = ?
         AND (
           pk.penanggung_jawab_id = ? OR EXISTS (
             SELECT 1
             FROM progres_log own_progress
             WHERE own_progress.pekerjaan_id = pk.id
               AND own_progress.diperbarui_oleh = ?
           )
         )
       LIMIT 1`,
      [req.staffUserId, taskId, req.staffUserId, req.staffUserId]
    );
    if (!jobs.length) {
      return res.status(404).json({ message: "Pekerjaan tidak ditemukan." });
    }

    const [history] = await pool.execute(
      `SELECT
         pl.id,
         pl.nilai_progres,
         pl.tanggal_update,
         pl.created_at AS waktu_laporan,
         pl.catatan,
         pl.status_verifikasi,
         pl.catatan_verifikasi,
         pl.tgl_verifikasi,
         updater.nama AS diperbarui_oleh_nama,
         verifier.nama AS diverifikasi_oleh_nama
       FROM progres_log pl
       LEFT JOIN users updater ON updater.id = pl.diperbarui_oleh
       LEFT JOIN users verifier ON verifier.id = pl.diverifikasi_oleh
       WHERE pl.pekerjaan_id = ?
         AND pl.diperbarui_oleh = ?
       ORDER BY pl.tanggal_update ASC, pl.id ASC`,
      [taskId, req.staffUserId]
    );
    const [attachments] = await pool.execute(
      `SELECT
         la.id,
         la.progres_log_id,
         la.nama_file
       FROM lampiran la
       JOIN progres_log pl ON pl.id = la.progres_log_id
       WHERE pl.pekerjaan_id = ?
         AND pl.diperbarui_oleh = ?
         AND la.progres_log_id IS NOT NULL
       ORDER BY la.created_at, la.id`,
      [taskId, req.staffUserId]
    );
    const attachmentsByProgress = new Map();
    for (const attachment of attachments) {
      const progressId = Number(attachment.progres_log_id);
      const progressAttachments = attachmentsByProgress.get(progressId) || [];
      progressAttachments.push({
        id: attachment.id,
        nama_file: attachment.nama_file,
      });
      attachmentsByProgress.set(progressId, progressAttachments);
    }

    return res.json({
      job: jobs[0],
      history: history.map((item) => ({
        ...item,
        tahapan: null,
        lampiran: attachmentsByProgress.get(Number(item.id)) || [],
      })),
    });
  } catch (error) {
    console.error("Staff progress job detail error:", error);
    return res.status(500).json({
      message: "Gagal mengambil riwayat progres pekerjaan staff."
    });
  }
});

app.get("/api/staff/progress-history/:id", requireStaff, async (req, res) => {
  const progressId = Number(req.params.id);
  if (!Number.isSafeInteger(progressId) || progressId < 1) {
    return res.status(400).json({ message: "ID laporan progres tidak valid." });
  }

  try {
    const [reports] = await pool.execute(
      `SELECT
         pl.id,
         pl.pekerjaan_id,
         pl.nilai_progres,
         pl.tanggal_update,
         pl.created_at AS waktu_laporan,
         pl.catatan,
         pl.status_verifikasi,
         pl.catatan_verifikasi,
         pl.tgl_verifikasi,
         pk.kode AS kode_pekerjaan,
         pk.nama_pekerjaan,
         pk.deskripsi AS deskripsi_pekerjaan,
         pk.deadline,
         pk.status AS status_pekerjaan,
         COALESCE(NULLIF(rp.rencana, ''), rp.judul) AS nama_proyek,
         supervisor.nama AS nama_supervisor,
         verifier.nama AS nama_verifikator,
         COALESCE((
           SELECT previous.nilai_progres
           FROM progres_log previous
           WHERE previous.pekerjaan_id = pl.pekerjaan_id
             AND previous.status_verifikasi = 'disetujui'
             AND (
               previous.tanggal_update < pl.tanggal_update OR
               (previous.tanggal_update = pl.tanggal_update AND previous.id < pl.id)
             )
           ORDER BY previous.tanggal_update DESC, previous.id DESC
           LIMIT 1
         ), 0) AS progres_sebelumnya,
         evaluation.id AS evaluasi_id,
         evaluation.skor_akhir AS evaluasi_skor_akhir,
         evaluation.tgl_evaluasi AS evaluasi_tanggal,
         evaluation.catatan AS evaluasi_catatan,
         evaluation.rekomendasi AS evaluasi_rekomendasi,
         evaluator.nama AS nama_evaluator
       FROM progres_log pl
       JOIN pekerjaan pk ON pk.id = pl.pekerjaan_id
       LEFT JOIN rencana_pekerjaan rp ON rp.id = pk.rencana_id
       LEFT JOIN users supervisor ON supervisor.id = pk.supervisor_id
       LEFT JOIN users verifier ON verifier.id = pl.diverifikasi_oleh
       LEFT JOIN evaluasi_pekerjaan evaluation
         ON evaluation.id = (
           SELECT latest.id
           FROM evaluasi_pekerjaan latest
           WHERE latest.pekerjaan_id = pk.id
           ORDER BY latest.evaluasi_ke DESC, latest.id DESC
           LIMIT 1
         )
       LEFT JOIN users evaluator ON evaluator.id = evaluation.evaluator_id
       WHERE pl.id = ?
         AND pl.diperbarui_oleh = ?
         AND pk.penanggung_jawab_id = ?
       LIMIT 1`,
      [progressId, req.staffUserId, req.staffUserId]
    );
    if (!reports.length) {
      return res.status(404).json({ message: "Laporan progres tidak ditemukan." });
    }

    const report = reports[0];
    const [stages] = await pool.execute(
      `SELECT
         pt.id,
         t.nama,
         pt.tanggal,
         pt.catatan
       FROM pekerjaan_tahapan pt
       JOIN tahapan t ON t.id = pt.tahapan_id
       WHERE pt.pekerjaan_id = ?
       ORDER BY pt.tanggal, t.urutan, pt.id`,
      [report.pekerjaan_id]
    );
    const [attachments] = await pool.execute(
      `SELECT la.id, la.nama_file
       FROM lampiran la
       WHERE la.progres_log_id = ?
         AND la.pekerjaan_id = ?
         AND la.diunggah_oleh = ?
       ORDER BY la.id`,
      [report.id, report.pekerjaan_id, req.staffUserId]
    );

    const evaluation = report.evaluasi_id === null ? null : {
      id: report.evaluasi_id,
      skor_akhir: report.evaluasi_skor_akhir,
      tgl_evaluasi: report.evaluasi_tanggal,
      catatan: report.evaluasi_catatan,
      rekomendasi: report.evaluasi_rekomendasi,
      nama_evaluator: report.nama_evaluator,
    };
    delete report.evaluasi_id;
    delete report.evaluasi_skor_akhir;
    delete report.evaluasi_tanggal;
    delete report.evaluasi_catatan;
    delete report.evaluasi_rekomendasi;
    delete report.nama_evaluator;

    return res.json({ report, evaluation, tahapan: stages, attachments });
  } catch (error) {
    console.error("Staff progress detail error:", error);
    return res.status(500).json({
      message: "Gagal mengambil detail laporan progres."
    });
  }
});

app.get("/api/staff/tasks/:id/progress-history", requireStaff, async (req, res) => {
  const taskId = Number(req.params.id);
  if (!Number.isSafeInteger(taskId) || taskId < 1) {
    return res.status(400).json({ message: "ID pekerjaan tidak valid." });
  }

  try {
    const [tasks] = await pool.execute(
      `SELECT id
       FROM pekerjaan
       WHERE id = ? AND penanggung_jawab_id = ?
       LIMIT 1`,
      [taskId, req.staffUserId]
    );
    if (!tasks.length) {
      return res.status(404).json({ message: "Pekerjaan tidak ditemukan." });
    }

    const [history] = await pool.execute(
      `SELECT
         pl.id,
         pl.pekerjaan_id,
         pl.nilai_progres,
         pl.tanggal_update,
         pl.catatan,
         pl.status_verifikasi,
         pl.catatan_verifikasi,
         pl.tgl_verifikasi,
         updater.nama AS diperbarui_oleh_nama,
         verifier.nama AS diverifikasi_oleh_nama,
         (
           SELECT COUNT(*)
           FROM lampiran la
           WHERE la.progres_log_id = pl.id
         ) AS jumlah_lampiran
       FROM progres_log pl
       JOIN pekerjaan pk ON pk.id = pl.pekerjaan_id
       LEFT JOIN users updater ON updater.id = pl.diperbarui_oleh
       LEFT JOIN users verifier ON verifier.id = pl.diverifikasi_oleh
       WHERE pl.pekerjaan_id = ?
         AND pk.penanggung_jawab_id = ?
         AND pl.diperbarui_oleh = ?
       ORDER BY pl.tanggal_update, pl.id`,
      [taskId, req.staffUserId, req.staffUserId]
    );

    const [attachments] = await pool.execute(
      `SELECT la.id, la.progres_log_id, la.nama_file
       FROM lampiran la
       JOIN progres_log pl ON pl.id = la.progres_log_id
       JOIN pekerjaan pk ON pk.id = pl.pekerjaan_id
       WHERE pl.pekerjaan_id = ?
         AND pk.penanggung_jawab_id = ?
         AND pl.diperbarui_oleh = ?
       ORDER BY la.id`,
      [taskId, req.staffUserId, req.staffUserId]
    );
    const attachmentsByProgress = new Map();
    for (const attachment of attachments) {
      const progressId = Number(attachment.progres_log_id);
      const progressAttachments = attachmentsByProgress.get(progressId) || [];
      progressAttachments.push({
        id: attachment.id,
        nama_file: attachment.nama_file
      });
      attachmentsByProgress.set(progressId, progressAttachments);
    }

    return res.json({
      history: history.map((item) => ({
        ...item,
        lampiran: attachmentsByProgress.get(Number(item.id)) || []
      }))
    });
  } catch (error) {
    console.error("Staff task progress history error:", error);
    return res.status(500).json({
      message: "Gagal mengambil riwayat progres pekerjaan."
    });
  }
});

app.post("/api/staff/tasks/:id/progress", requireStaff, parseProgressUpload, async (req, res) => {
  const taskId = Number(req.params.id);
  const progress = Number(req.body?.nilai_progres);
  const stageId = Number(req.body?.tahapan_id);
  const updateDate = String(req.body?.tanggal_update || "");
  const detail = typeof req.body?.catatan === "string"
    ? req.body.catatan.trim()
    : "";
  const obstacle = typeof req.body?.kendala === "string"
    ? req.body.kendala.trim()
    : "";
  const nextStep = typeof req.body?.rencana_tindak_lanjut === "string"
    ? req.body.rencana_tindak_lanjut.trim()
    : "";

  if (!Number.isSafeInteger(taskId) || taskId < 1) {
    return res.status(400).json({ message: "ID pekerjaan tidak valid." });
  }
  if (!Number.isInteger(progress) || progress < 0 || progress > 100) {
    return res.status(400).json({
      message: "Progres harus berupa bilangan bulat antara 0 sampai 100."
    });
  }
  if (!Number.isSafeInteger(stageId) || stageId < 1) {
    return res.status(400).json({ message: "Tahapan pekerjaan wajib dipilih." });
  }
  const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(updateDate)
    ? new Date(`${updateDate}T00:00:00.000Z`)
    : null;
  if (!parsedDate || Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== updateDate) {
    return res.status(400).json({ message: "Tanggal update tidak valid." });
  }
  if (!detail) {
    return res.status(400).json({ message: "Catatan progres wajib diisi." });
  }
  const noteParts = [
    `Detail: ${detail}`,
    obstacle ? `Kendala: ${obstacle}` : "",
    nextStep ? `Rencana tindak lanjut: ${nextStep}` : ""
  ].filter(Boolean);
  const note = noteParts.join("\n\n");
  if (note.length > 5000) {
    return res.status(400).json({
      message: "Catatan progres maksimal 5000 karakter."
    });
  }

  let connection;
  let savedFilePath = "";
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [todayRows] = await connection.execute(
      "SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today"
    );
    if (updateDate > todayRows[0].today) {
      await connection.rollback();
      return res.status(400).json({ message: "Tanggal update tidak boleh melebihi hari ini." });
    }

    const [tasks] = await connection.execute(
      `SELECT id, kode, status, progres_terverifikasi
       FROM pekerjaan
       WHERE id = ? AND penanggung_jawab_id = ?
       FOR UPDATE`,
      [taskId, req.staffUserId]
    );
    if (!tasks.length) {
      await connection.rollback();
      return res.status(404).json({ message: "Pekerjaan tidak ditemukan." });
    }

    const task = tasks[0];
    const [pendingReports] = await connection.execute(
      `SELECT id
       FROM progres_log
       WHERE pekerjaan_id = ? AND status_verifikasi = 'menunggu'
       LIMIT 1
       FOR UPDATE`,
      [taskId]
    );
    if (pendingReports.length) {
      await connection.rollback();
      return res.status(409).json({
        message: "Laporan progres sebelumnya masih menunggu verifikasi Supervisor."
      });
    }
    if (["menunggu_evaluasi", "selesai", "dibatalkan"].includes(task.status)) {
      await connection.rollback();
      return res.status(409).json({
        message: "Progres tidak dapat diperbarui setelah pekerjaan menunggu evaluasi, selesai, atau dibatalkan."
      });
    }
    if (progress < Number(task.progres_terverifikasi)) {
      await connection.rollback();
      return res.status(400).json({
        message: `Progres baru tidak boleh lebih rendah dari progres terverifikasi (${task.progres_terverifikasi}%).`
      });
    }

    const [stages] = await connection.execute(
      "SELECT id, nama FROM tahapan WHERE id = ? AND aktif = 1 LIMIT 1",
      [stageId]
    );
    if (!stages.length) {
      await connection.rollback();
      return res.status(400).json({ message: "Tahapan yang dipilih tidak tersedia." });
    }

    let newStatus = task.status;
    if (task.status === "belum_dimulai" && progress > 0) {
      newStatus = "berjalan";
    }

    const [progressResult] = await connection.execute(
      `INSERT INTO progres_log
         (pekerjaan_id, tanggal_update, nilai_progres, catatan, diperbarui_oleh)
       VALUES (?, ?, ?, ?, ?)`,
      [taskId, updateDate, progress, note, req.staffUserId]
    );
    const progressLogId = Number(progressResult.insertId);

    await connection.execute(
      `INSERT INTO pekerjaan_tahapan (pekerjaan_id, tahapan_id, tanggal, catatan)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE tanggal = VALUES(tanggal), catatan = VALUES(catatan)`,
      [taskId, stageId, updateDate, `Tahapan progres ${progress}%`]
    );

    if (req.file) {
      await fs.mkdir(progressUploadDirectory, { recursive: true });
      const extension = path.extname(req.file.originalname).toLowerCase();
      const fileName = `${randomUUID()}${extension}`;
      savedFilePath = path.join(progressUploadDirectory, fileName);
      await fs.writeFile(savedFilePath, req.file.buffer, { flag: "wx" });
      const storedPath = path.relative(backendDirectory, savedFilePath);
      await connection.execute(
        `INSERT INTO lampiran
           (pekerjaan_id, progres_log_id, nama_file, path_file, mime_type,
            ukuran_byte, keterangan, diunggah_oleh)
         VALUES (?, ?, ?, ?, ?, ?, 'Lampiran pembaruan progres', ?)`,
        [
          taskId,
          progressLogId,
          path.basename(req.file.originalname).slice(0, 255),
          storedPath,
          req.file.mimetype,
          req.file.size,
          req.staffUserId
        ]
      );
    }

    await connection.execute(
      `UPDATE pekerjaan
       SET progres_terakhir = ?, status = ?
       WHERE id = ?`,
      [progress, newStatus, taskId]
    );
    if (newStatus !== task.status) {
      await connection.execute(
        `INSERT INTO pekerjaan_status_log
           (pekerjaan_id, status_lama, status_baru, diubah_oleh)
         VALUES (?, ?, ?, ?)`,
        [taskId, task.status, newStatus, req.staffUserId]
      );
    }

    await connection.commit();
    return res.status(201).json({
      message: "Progres pekerjaan berhasil diperbarui.",
      id: taskId,
      progressLogId
    });
  } catch (error) {
    if (connection) await connection.rollback();
    if (savedFilePath) {
      try {
        await fs.unlink(savedFilePath);
      } catch (cleanupError) {
        if (cleanupError.code !== "ENOENT") {
          console.error("Staff progress attachment cleanup error:", cleanupError);
        }
      }
    }
    console.error("Staff progress update error:", error);
    return res.status(500).json({
      message: "Gagal memperbarui progres pekerjaan."
    });
  } finally {
    if (connection) connection.release();
  }
});

app.get("/api/staff/progress-attachments/:id", requireStaff, async (req, res) => {
  const attachmentId = Number(req.params.id);
  if (!Number.isSafeInteger(attachmentId) || attachmentId < 1) {
    return res.status(400).json({ message: "ID lampiran tidak valid." });
  }

  try {
    const [attachments] = await pool.execute(
      `SELECT la.nama_file, la.path_file
       FROM lampiran la
       JOIN progres_log pl ON pl.id = la.progres_log_id
       JOIN pekerjaan pk ON pk.id = pl.pekerjaan_id
       WHERE la.id = ?
         AND pl.diperbarui_oleh = ?
       LIMIT 1`,
      [attachmentId, req.staffUserId]
    );
    if (!attachments.length) {
      return res.status(404).json({ message: "Lampiran tidak ditemukan." });
    }

    const filePath = path.resolve(backendDirectory, attachments[0].path_file);
    if (!filePath.startsWith(`${progressUploadDirectory}${path.sep}`)) {
      return res.status(404).json({ message: "Lampiran tidak ditemukan." });
    }
    await fs.access(filePath);
    return res.download(filePath, attachments[0].nama_file);
  } catch (error) {
    if (error.code === "ENOENT") {
      return res.status(404).json({ message: "File lampiran tidak ditemukan." });
    }
    console.error("Staff progress attachment error:", error);
    return res.status(500).json({ message: "Gagal mengambil lampiran progres." });
  }
});

app.get("/api/supervisor/staff/:id/detail", requireSupervisor, async (req, res) => {
  const staffId = Number(req.params.id);
  if (!Number.isSafeInteger(staffId) || staffId < 1) {
    return res.status(400).json({ message: "ID Staff tidak valid." });
  }

  try {
    const [staffRows] = await pool.execute(
      `SELECT
         staff.id,
         staff.nama,
         staff.username,
         staff.aktif,
         staff.divisi_id,
         division.nama AS divisi
       FROM users staff
       JOIN roles staff_role ON staff_role.id = staff.role_id
       LEFT JOIN divisi division ON division.id = staff.divisi_id
       WHERE staff.id = ?
         AND staff.supervisor_id = ?
         AND staff.divisi_id = ?
         AND staff.deleted_at IS NULL
         AND staff_role.kode = 'staff'
       LIMIT 1`,
      [staffId, req.supervisorUserId, req.supervisorDivisionId]
    );
    if (!staffRows.length) {
      return res.status(404).json({ message: "Staff tidak ditemukan dalam tim Anda." });
    }

    const [tasks] = await pool.execute(
      `SELECT
         pk.id,
         pk.kode,
         pk.nama_pekerjaan,
         pk.prioritas_id,
         priority.nama AS prioritas,
         pk.tgl_mulai,
         pk.deadline,
         pk.progres_terakhir,
         pk.progres_terverifikasi,
         pk.status,
         latest.nilai_progres AS progres_terbaru,
         latest.tanggal_update AS tanggal_progres_terbaru,
         latest.status_verifikasi AS status_verifikasi_terbaru
       FROM pekerjaan pk
       LEFT JOIN prioritas priority ON priority.id = pk.prioritas_id
       LEFT JOIN (
         SELECT pl.id, pl.pekerjaan_id, pl.nilai_progres, pl.tanggal_update, pl.status_verifikasi
         FROM progres_log pl
         JOIN (
           SELECT pekerjaan_id, MAX(id) AS latest_id
           FROM progres_log
           WHERE diperbarui_oleh = ?
           GROUP BY pekerjaan_id
         ) latest_ids ON latest_ids.latest_id = pl.id
       ) latest ON latest.pekerjaan_id = pk.id
       WHERE pk.penanggung_jawab_id = ?
         AND pk.supervisor_id = ?
         AND pk.divisi_id = ?
       ORDER BY
         CASE
           WHEN pk.status NOT IN ('selesai', 'dibatalkan') AND pk.deadline < CURDATE() THEN 0
           WHEN pk.status IN ('belum_dimulai', 'berjalan', 'tertunda', 'menunggu_evaluasi') THEN 1
           ELSE 2
         END,
         pk.deadline ASC,
         pk.updated_at DESC`,
      [staffId, staffId, req.supervisorUserId, req.supervisorDivisionId]
    );

    const [progressHistory] = await pool.execute(
      `SELECT
         pl.id,
         pl.pekerjaan_id,
         pk.kode AS kode_pekerjaan,
         pk.nama_pekerjaan,
         pl.tanggal_update,
         pl.nilai_progres,
         pl.catatan,
         pl.status_verifikasi,
         pl.catatan_verifikasi,
         pl.created_at,
         verifier.nama AS diverifikasi_oleh
       FROM progres_log pl
       JOIN pekerjaan pk ON pk.id = pl.pekerjaan_id
       JOIN users updater ON updater.id = pl.diperbarui_oleh
       JOIN roles updater_role ON updater_role.id = updater.role_id
       LEFT JOIN users verifier ON verifier.id = pl.diverifikasi_oleh
       WHERE pk.penanggung_jawab_id = ?
         AND pk.supervisor_id = ?
         AND pk.divisi_id = ?
         AND updater_role.kode = 'staff'
         AND pl.diperbarui_oleh = ?
       ORDER BY pl.created_at DESC, pl.id DESC
       `,
      [staffId, req.supervisorUserId, req.supervisorDivisionId, staffId]
    );

    return res.json({
      staff: staffRows[0],
      tasks,
      progressHistory
    });
  } catch (error) {
    console.error("Supervisor staff detail error:", error);
    return res.status(500).json({ message: "Gagal memuat detail anggota Staff." });
  }
});

app.get("/api/supervisor/dashboard", requireSupervisor, async (req, res) => {
  try {
    const [summaryRows] = await pool.execute(
      `SELECT
         COUNT(*) AS total_pekerjaan,
         COALESCE(SUM(
           pk.status = 'belum_dimulai'
           AND NOT EXISTS (
             SELECT 1
             FROM progres_log latest_report
             JOIN users report_staff ON report_staff.id = latest_report.diperbarui_oleh
             JOIN roles report_role ON report_role.id = report_staff.role_id
             WHERE latest_report.pekerjaan_id = pk.id
               AND latest_report.id = (
                 SELECT MAX(latest_report_id.id)
                 FROM progres_log latest_report_id
                 WHERE latest_report_id.pekerjaan_id = pk.id
               )
               AND latest_report.status_verifikasi = 'menunggu'
               AND report_role.kode = 'staff'
           )
         ), 0) AS pekerjaan_belum_dimulai,
         COALESCE(SUM(
           pk.status IN ('berjalan', 'tertunda')
           AND NOT EXISTS (
             SELECT 1
             FROM progres_log latest_report
             JOIN users report_staff ON report_staff.id = latest_report.diperbarui_oleh
             JOIN roles report_role ON report_role.id = report_staff.role_id
             WHERE latest_report.pekerjaan_id = pk.id
               AND latest_report.id = (
                 SELECT MAX(latest_report_id.id)
                 FROM progres_log latest_report_id
                 WHERE latest_report_id.pekerjaan_id = pk.id
               )
               AND latest_report.status_verifikasi = 'menunggu'
               AND report_role.kode = 'staff'
           )
         ), 0) AS pekerjaan_berjalan,
         COALESCE(SUM(pk.status IN ('belum_dimulai', 'berjalan', 'tertunda')), 0) AS pekerjaan_aktif,
         COALESCE(SUM(pk.status = 'menunggu_evaluasi'), 0) AS menunggu_evaluasi,
         COALESCE(SUM(pk.status = 'selesai'), 0) AS pekerjaan_selesai,
         COALESCE(SUM(
           pk.status NOT IN ('selesai', 'dibatalkan')
           AND pk.deadline < CURDATE()
         ), 0) AS pekerjaan_terlambat,
         (
           SELECT COUNT(*)
           FROM pekerjaan review_task
           JOIN (
             SELECT pl.pekerjaan_id, pl.status_verifikasi, pl.diperbarui_oleh
             FROM progres_log pl
             JOIN (
               SELECT pekerjaan_id, MAX(id) AS latest_id
               FROM progres_log
               GROUP BY pekerjaan_id
             ) latest_ids ON latest_ids.latest_id = pl.id
           ) latest_progress ON latest_progress.pekerjaan_id = review_task.id
           JOIN users report_staff ON report_staff.id = latest_progress.diperbarui_oleh
           JOIN roles report_role ON report_role.id = report_staff.role_id
           WHERE review_task.supervisor_id = ?
             AND review_task.divisi_id = ?
             AND report_role.kode = 'staff'
             AND latest_progress.status_verifikasi = 'menunggu'
         ) AS menunggu_verifikasi,
         (
           SELECT COUNT(*)
           FROM users team_staff
           JOIN roles team_role ON team_role.id = team_staff.role_id
           WHERE team_staff.supervisor_id = ?
             AND team_staff.divisi_id = ?
             AND team_staff.aktif = 1
             AND team_staff.deleted_at IS NULL
             AND team_role.kode = 'staff'
         ) AS jumlah_staff,
         (
           SELECT COUNT(*)
           FROM rencana_pekerjaan incoming
           JOIN users planner ON planner.id = incoming.dibuat_oleh
           JOIN roles planner_role ON planner_role.id = planner.role_id
           WHERE planner.divisi_id = ?
             AND planner_role.kode = 'planner'
             AND incoming.status = 'menunggu_review'
         ) AS rencana_menunggu_review
       FROM pekerjaan pk
       WHERE pk.supervisor_id = ? AND pk.divisi_id = ?`,
      [
        req.supervisorUserId,
        req.supervisorDivisionId,
        req.supervisorUserId,
        req.supervisorDivisionId,
        req.supervisorDivisionId,
        req.supervisorUserId,
        req.supervisorDivisionId
      ]
    );

    const taskRencanaExpression = await hasManualRencanaColumn()
      ? "rp.rencana"
      : "NULL";
    const [tasks] = await pool.execute(
      `SELECT
         pk.id,
         pk.kode,
         pk.rencana_id,
         pk.nama_pekerjaan,
         pk.penanggung_jawab_id AS staff_id,
         pk.tgl_mulai,
         pk.deadline,
         pk.tgl_selesai_aktual,
         pk.deskripsi,
         pk.dasar_permintaan,
         pk.nomor_dokumen,
         pk.progres_terakhir,
         pk.progres_terverifikasi,
         pk.prioritas_id,
         pk.status,
         pk.updated_at,
         ${taskRencanaExpression} AS nama_rencana,
         rp.tipe_rencana,
         rp.judul AS judul_rencana,
         rp.rencana,
         rp.tgl_rencana_mulai,
         rp.tgl_rencana_selesai,
         rp.durasi_hari,
         jp.kode AS jenis_kode,
         jp.nama AS jenis_pekerjaan,
         f.nama AS fungsi,
         p.nama AS prioritas,
         d.nama AS divisi,
         staff.nama AS staff_nama,
         latest.id AS progres_id_terbaru,
         latest.nilai_progres AS progres_terbaru,
         latest.catatan AS progres_catatan_terbaru,
         latest.status_verifikasi AS status_verifikasi_terbaru,
         latest.tanggal_update AS progres_diperbarui
       FROM pekerjaan pk
       LEFT JOIN rencana_pekerjaan rp ON rp.id = pk.rencana_id
       JOIN jenis_pekerjaan jp ON jp.id = pk.jenis_id
       LEFT JOIN fungsi f ON f.id = pk.fungsi_id
       JOIN prioritas p ON p.id = pk.prioritas_id
       LEFT JOIN divisi d ON d.id = pk.divisi_id
       JOIN users staff ON staff.id = pk.penanggung_jawab_id
       LEFT JOIN (
         SELECT pl.id, pl.pekerjaan_id, pl.nilai_progres, pl.catatan,
                pl.status_verifikasi, pl.tanggal_update
         FROM progres_log pl
         JOIN (
           SELECT pekerjaan_id, MAX(id) AS latest_id
           FROM progres_log
           GROUP BY pekerjaan_id
         ) latest_ids ON latest_ids.latest_id = pl.id
       ) latest ON latest.pekerjaan_id = pk.id
       WHERE pk.supervisor_id = ? AND pk.divisi_id = ?
       ORDER BY
         CASE
           WHEN pk.status NOT IN ('selesai', 'dibatalkan') AND pk.deadline < CURDATE() THEN 0
           WHEN latest.status_verifikasi = 'menunggu' THEN 1
           WHEN pk.status IN ('belum_dimulai', 'berjalan', 'tertunda', 'menunggu_evaluasi') THEN 2
           ELSE 3
         END,
         pk.deadline ASC,
         pk.updated_at DESC
       `,
      [req.supervisorUserId, req.supervisorDivisionId]
    );

    const [notifications] = await pool.execute(
      `SELECT
         n.id,
         n.tipe,
         n.pesan,
         n.dibaca_at,
         n.created_at,
         n.pekerjaan_id,
         n.rencana_id,
         pk.kode AS kode_pekerjaan,
         pk.nama_pekerjaan,
         rp.judul AS judul_rencana
       FROM notifikasi n
       LEFT JOIN pekerjaan pk ON pk.id = n.pekerjaan_id
       LEFT JOIN rencana_pekerjaan rp ON rp.id = n.rencana_id
       WHERE n.user_id = ?
       ORDER BY n.created_at DESC, n.id DESC
       LIMIT 6`,
      [req.supervisorUserId]
    );

    const [team] = await pool.execute(
      `SELECT
         staff.id,
         staff.nama,
         staff.username,
         staff.aktif,
         d.nama AS divisi,
         (
           SELECT COUNT(*)
           FROM pekerjaan assigned
           WHERE assigned.penanggung_jawab_id = staff.id
             AND assigned.supervisor_id = ?
             AND assigned.divisi_id = ?
         ) AS total_pekerjaan,
         (
           SELECT COUNT(*)
           FROM pekerjaan assigned
           WHERE assigned.penanggung_jawab_id = staff.id
             AND assigned.supervisor_id = ?
             AND assigned.divisi_id = ?
             AND assigned.status IN ('belum_dimulai', 'berjalan', 'tertunda')
         ) AS pekerjaan_aktif,
         (
           SELECT COUNT(*)
           FROM pekerjaan assigned
           WHERE assigned.penanggung_jawab_id = staff.id
             AND assigned.supervisor_id = ?
             AND assigned.divisi_id = ?
             AND assigned.status NOT IN ('selesai', 'dibatalkan')
             AND assigned.deadline < CURDATE()
         ) AS pekerjaan_terlambat,
         (
           SELECT MAX(pl.created_at)
           FROM progres_log pl
           JOIN pekerjaan assigned ON assigned.id = pl.pekerjaan_id
           WHERE assigned.penanggung_jawab_id = staff.id
             AND assigned.supervisor_id = ?
             AND assigned.divisi_id = ?
         ) AS progres_terakhir,
         (
           SELECT COALESCE(ROUND(AVG(assigned.progres_terverifikasi)), 0)
           FROM pekerjaan assigned
           WHERE assigned.penanggung_jawab_id = staff.id
             AND assigned.supervisor_id = ?
             AND assigned.divisi_id = ?
         ) AS rata_progres
       FROM users staff
       JOIN roles staff_role ON staff_role.id = staff.role_id
       LEFT JOIN divisi d ON d.id = staff.divisi_id
       WHERE staff.supervisor_id = ?
         AND staff.divisi_id = ?
         AND staff.deleted_at IS NULL
         AND staff_role.kode = 'staff'
       ORDER BY staff.nama ASC`,
      [
        req.supervisorUserId,
        req.supervisorDivisionId,
        req.supervisorUserId,
        req.supervisorDivisionId,
        req.supervisorUserId,
        req.supervisorDivisionId,
        req.supervisorUserId,
        req.supervisorDivisionId,
        req.supervisorUserId,
        req.supervisorDivisionId,
        req.supervisorUserId,
        req.supervisorDivisionId
      ]
    );

    const [updates] = await pool.execute(
      `SELECT
         pl.id,
         pl.pekerjaan_id,
         pl.nilai_progres,
         pl.tanggal_update,
         pl.catatan,
         pl.status_verifikasi,
         pl.catatan_verifikasi,
         pl.created_at,
         pl.diperbarui_oleh AS staff_id,
         pk.kode AS kode_pekerjaan,
         pk.nama_pekerjaan,
         pk.progres_terverifikasi,
         staff.nama AS staff_nama,
         (
           SELECT COUNT(*)
           FROM lampiran la
           WHERE la.progres_log_id = pl.id
         ) AS jumlah_lampiran
       FROM progres_log pl
       JOIN pekerjaan pk ON pk.id = pl.pekerjaan_id
       JOIN users staff ON staff.id = pl.diperbarui_oleh
       JOIN roles staff_role ON staff_role.id = staff.role_id
       WHERE pk.supervisor_id = ?
         AND pk.divisi_id = ?
         AND staff_role.kode = 'staff'
         AND pl.status_verifikasi = 'menunggu'
       ORDER BY
         pl.created_at DESC,
         pl.id DESC
       `,
      [req.supervisorUserId, req.supervisorDivisionId]
    );

    const [progressAttachments] = await pool.execute(
      `SELECT la.id, la.progres_log_id, la.nama_file
       FROM lampiran la
       JOIN progres_log pl ON pl.id = la.progres_log_id
       JOIN pekerjaan pk ON pk.id = pl.pekerjaan_id
       JOIN users staff ON staff.id = pl.diperbarui_oleh
       JOIN roles staff_role ON staff_role.id = staff.role_id
       WHERE pk.supervisor_id = ?
         AND pk.divisi_id = ?
         AND staff_role.kode = 'staff'
         AND pl.status_verifikasi = 'menunggu'
       ORDER BY la.id`,
      [req.supervisorUserId, req.supervisorDivisionId]
    );
    const attachmentsByProgress = new Map();
    for (const attachment of progressAttachments) {
      const progressId = Number(attachment.progres_log_id);
      const attachments = attachmentsByProgress.get(progressId) || [];
      attachments.push({ id: attachment.id, nama_file: attachment.nama_file });
      attachmentsByProgress.set(progressId, attachments);
    }

    const manualRencanaExpression = await hasManualRencanaColumn()
      ? "rp.rencana"
      : "NULL";
    const [plans] = await pool.execute(
      `SELECT
         rp.id,
         rp.tipe_rencana,
         rp.tahun_plan,
         rp.jangka,
         rp.jenis_id,
         rp.fungsi_id,
         rp.prioritas_id,
         ${manualRencanaExpression} AS rencana,
         rp.judul,
         rp.ruang_lingkup,
         rp.target,
         rp.dasar_permintaan,
         rp.media_permintaan,
         rp.tgl_rencana_mulai,
         rp.durasi_hari,
         rp.tgl_rencana_selesai,
         rp.pic_awal_id,
         rp.status,
         rp.dibuat_oleh,
         rp.updated_at,
         planner.divisi_id,
         d.nama AS divisi_nama,
         jp.nama AS jenis_pekerjaan,
         f.nama AS fungsi,
         p.nama AS prioritas,
         planner.nama AS planner_nama,
         pic.nama AS pic_awal_nama,
         COALESCE((
           SELECT MAX(review_log.created_at)
           FROM rencana_status_log review_log
           WHERE review_log.rencana_id = rp.id
             AND review_log.status_baru = 'menunggu_review'
         ), rp.updated_at) AS tgl_dikirim,
         (
           SELECT revision_log.created_at
           FROM rencana_status_log revision_log
           WHERE revision_log.rencana_id = rp.id
             AND revision_log.status_baru = 'revisi'
           ORDER BY revision_log.id DESC
           LIMIT 1
         ) AS tgl_revisi,
         (
           SELECT revision_log.catatan
           FROM rencana_status_log revision_log
           WHERE revision_log.rencana_id = rp.id
             AND revision_log.status_baru = 'revisi'
           ORDER BY revision_log.id DESC
           LIMIT 1
         ) AS catatan_revisi,
         COALESCE(work.jumlah_pekerjaan, 0) AS jumlah_pekerjaan,
         COALESCE(work.pekerjaan_aktif, 0) AS pekerjaan_aktif,
         COALESCE(work.pekerjaan_selesai, 0) AS pekerjaan_selesai
       FROM rencana_pekerjaan rp
       JOIN users planner ON planner.id = rp.dibuat_oleh
       JOIN roles planner_role ON planner_role.id = planner.role_id
       LEFT JOIN divisi d ON d.id = planner.divisi_id
       JOIN jenis_pekerjaan jp ON jp.id = rp.jenis_id
       LEFT JOIN fungsi f ON f.id = rp.fungsi_id
       JOIN prioritas p ON p.id = rp.prioritas_id
       LEFT JOIN users pic ON pic.id = rp.pic_awal_id
       LEFT JOIN (
         SELECT
           rencana_id,
           divisi_id,
           COUNT(*) AS jumlah_pekerjaan,
           SUM(status IN ('berjalan', 'tertunda', 'menunggu_evaluasi')) AS pekerjaan_aktif,
           SUM(status = 'selesai') AS pekerjaan_selesai
         FROM pekerjaan
         WHERE rencana_id IS NOT NULL
         GROUP BY rencana_id, divisi_id
       ) work ON work.rencana_id = rp.id
         AND work.divisi_id = planner.divisi_id
       WHERE planner.divisi_id = ?
         AND planner_role.kode = 'planner'
         AND rp.status IN ('menunggu_review', 'revisi', 'disetujui', 'berjalan')
       ORDER BY
         CASE rp.status
           WHEN 'menunggu_review' THEN 0
           WHEN 'revisi' THEN 1
           ELSE 2
         END,
         rp.updated_at DESC,
         rp.id DESC
       `,
      [req.supervisorDivisionId]
    );
    const incomingPlans = plans.filter((plan) => plan.status === "menunggu_review");
    const revisionPlans = plans.filter((plan) => plan.status === "revisi");
    const readyPlans = plans.filter((plan) =>
      ["disetujui", "berjalan"].includes(plan.status)
    ).map((plan) => {
      const taskCount = Number(plan.jumlah_pekerjaan);
      const completedTaskCount = Number(plan.pekerjaan_selesai);
      const activeTaskCount = Number(plan.pekerjaan_aktif);
      const statusPelaksanaan = taskCount === 0
        ? "belum_dibuatkan"
        : completedTaskCount === taskCount
          ? "selesai"
          : activeTaskCount > 0
            ? "sedang_berjalan"
            : "sudah_dibuatkan";
      return { ...plan, status_pelaksanaan: statusPelaksanaan };
    });
    const [priorities] = await pool.execute(
      "SELECT id, nama FROM prioritas ORDER BY id"
    );
    const [planTypes] = await pool.execute(
      "SELECT id, nama FROM jenis_pekerjaan ORDER BY nama"
    );
    const [planFunctions] = await pool.execute(
      "SELECT id, nama FROM fungsi ORDER BY nama"
    );

    return res.json({
      summary: summaryRows[0],
      tasks,
      team,
      updates: updates.map((item) => ({
        ...item,
        lampiran: attachmentsByProgress.get(Number(item.id)) || []
      })),
      notifications,
      plans: incomingPlans,
      revisionPlans,
      readyPlans,
      priorities,
      planStats: {
        menunggu_review: incomingPlans.length,
        perlu_revisi: revisionPlans.length,
        disetujui: readyPlans.length,
        pekerjaan_dibuat: plans.filter((plan) => Number(plan.jumlah_pekerjaan) > 0).length
      },
      planFilterOptions: {
        priorities,
        types: planTypes,
        functions: planFunctions
      }
    });
  } catch (error) {
    console.error("Supervisor dashboard error:", error);
    return res.status(500).json({
      message: "Gagal mengambil ringkasan dashboard supervisor."
    });
  }
});

app.get("/api/supervisor/progress", requireSupervisor, async (req, res) => {
  const page = Number(req.query.page ?? 1);
  const pageSize = Number(req.query.pageSize ?? 10);
  const tab = typeof req.query.tab === "string" ? req.query.tab : "waiting";
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const verification = typeof req.query.verification === "string"
    ? req.query.verification
    : "";
  const staffId = parseNullableId(req.query.staffId);
  const dateFrom = req.query.dateFrom ?? "";
  const dateTo = req.query.dateTo ?? "";
  const progressRange = typeof req.query.progress === "string" ? req.query.progress : "";
  const progressRanges = {
    "0-25": ["pl.nilai_progres BETWEEN ? AND ?", 0, 25],
    "26-50": ["pl.nilai_progres BETWEEN ? AND ?", 26, 50],
    "51-75": ["pl.nilai_progres BETWEEN ? AND ?", 51, 75],
    "76-99": ["pl.nilai_progres BETWEEN ? AND ?", 76, 99],
    "100": ["pl.nilai_progres = ?", 100]
  };

  if (!Number.isSafeInteger(page) || page < 1 || page > 1000000 ||
      ![10, 25, 50].includes(pageSize) ||
      !["waiting", "returned", "approved", "history"].includes(tab) ||
      (verification && !["menunggu", "dikembalikan", "disetujui"].includes(verification)) ||
      search.length > 100 ||
      Number.isNaN(staffId) ||
      (dateFrom && !validDateOnly(dateFrom)) ||
      (dateTo && !validDateOnly(dateTo)) ||
      (dateFrom && dateTo && dateFrom > dateTo) ||
      (progressRange && !progressRanges[progressRange])) {
    return res.status(400).json({ message: "Filter laporan progres tidak valid." });
  }

  try {
    const manualPlanName = await hasManualRencanaColumn()
      ? "rp.rencana"
      : "NULL";
    const conditions = [
      "pk.supervisor_id = ?",
      "pk.divisi_id = ?",
      "staff_role.kode = 'staff'"
    ];
    const parameters = [req.supervisorUserId, req.supervisorDivisionId];
    if (tab === "waiting") conditions.push("pl.status_verifikasi = 'menunggu'");
    if (tab === "returned") conditions.push("pl.status_verifikasi = 'dikembalikan'");
    if (tab === "approved") conditions.push("pl.status_verifikasi = 'disetujui'");
    if (tab === "history") conditions.push("pl.status_verifikasi IN ('dikembalikan', 'disetujui')");
    if (verification) {
      conditions.push("pl.status_verifikasi = ?");
      parameters.push(verification);
    }
    if (search) {
      conditions.push("(pk.nama_pekerjaan LIKE ? OR pk.kode LIKE ? OR staff.nama LIKE ?)");
      const searchTerm = `%${search}%`;
      parameters.push(searchTerm, searchTerm, searchTerm);
    }
    if (staffId !== null) {
      conditions.push("pl.diperbarui_oleh = ?");
      parameters.push(staffId);
    }
    if (dateFrom) {
      conditions.push("pl.created_at >= ?");
      parameters.push(`${dateFrom} 00:00:00`);
    }
    if (dateTo) {
      conditions.push("pl.created_at < DATE_ADD(?, INTERVAL 1 DAY)");
      parameters.push(dateTo);
    }
    if (progressRange) {
      const [rangeCondition, ...rangeValues] = progressRanges[progressRange];
      conditions.push(rangeCondition);
      parameters.push(...rangeValues);
    }
    const whereClause = conditions.join(" AND ");
    const [countRows] = await pool.execute(
      `SELECT COUNT(*) AS total
       FROM progres_log pl
       JOIN pekerjaan pk ON pk.id = pl.pekerjaan_id
       JOIN users staff ON staff.id = pl.diperbarui_oleh
       JOIN roles staff_role ON staff_role.id = staff.role_id
       WHERE ${whereClause}`,
      parameters
    );
    const total = Number(countRows[0]?.total || 0);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const currentPage = Math.min(page, totalPages);
    const offset = (currentPage - 1) * pageSize;
    const [updates] = await pool.execute(
      `SELECT
         pl.id,
         pl.pekerjaan_id,
         pl.nilai_progres,
         pl.tanggal_update,
         pl.catatan,
         pl.status_verifikasi,
         pl.catatan_verifikasi,
         pl.created_at,
         pl.diperbarui_oleh AS staff_id,
         pk.kode AS kode_pekerjaan,
         pk.nama_pekerjaan,
         pk.status AS status_pekerjaan,
         pk.deadline,
         pk.progres_terverifikasi,
         priority.nama AS prioritas,
         staff.nama AS staff_nama,
         COALESCE(${manualPlanName}, rp.judul) AS nama_rencana,
         (
           SELECT COUNT(*)
           FROM lampiran la
           WHERE la.progres_log_id = pl.id
         ) AS jumlah_lampiran
       FROM progres_log pl
       JOIN pekerjaan pk ON pk.id = pl.pekerjaan_id
       JOIN users staff ON staff.id = pl.diperbarui_oleh
       JOIN roles staff_role ON staff_role.id = staff.role_id
       LEFT JOIN rencana_pekerjaan rp ON rp.id = pk.rencana_id
       LEFT JOIN prioritas priority ON priority.id = pk.prioritas_id
       WHERE ${whereClause}
       ORDER BY pl.created_at DESC, pl.id DESC
       LIMIT ? OFFSET ?`,
      [...parameters, pageSize, offset]
    );
    const [[stats]] = await pool.execute(
      `SELECT
         COUNT(*) AS total_laporan,
         COALESCE(SUM(pl.status_verifikasi = 'menunggu'), 0) AS menunggu_verifikasi,
         COALESCE(SUM(pl.status_verifikasi = 'disetujui'), 0) AS disetujui,
         COALESCE(SUM(pl.status_verifikasi = 'dikembalikan'), 0) AS perlu_perbaikan
       FROM progres_log pl
       JOIN pekerjaan pk ON pk.id = pl.pekerjaan_id
       JOIN users staff ON staff.id = pl.diperbarui_oleh
       JOIN roles staff_role ON staff_role.id = staff.role_id
       WHERE pk.supervisor_id = ?
         AND pk.divisi_id = ?
         AND staff_role.kode = 'staff'`,
      [req.supervisorUserId, req.supervisorDivisionId]
    );
    const [[finalVerification]] = await pool.execute(
      `SELECT COUNT(*) AS pekerjaan_menunggu_verifikasi_akhir
       FROM pekerjaan pk
       JOIN progres_log latest ON latest.pekerjaan_id = pk.id
       JOIN (
         SELECT pekerjaan_id, MAX(id) AS latest_id
         FROM progres_log
         GROUP BY pekerjaan_id
       ) latest_ids ON latest_ids.latest_id = latest.id
       JOIN users staff ON staff.id = latest.diperbarui_oleh
       JOIN roles staff_role ON staff_role.id = staff.role_id
       WHERE pk.supervisor_id = ?
         AND pk.divisi_id = ?
         AND staff_role.kode = 'staff'
         AND latest.status_verifikasi = 'menunggu'
         AND latest.nilai_progres = 100`,
      [req.supervisorUserId, req.supervisorDivisionId]
    );
    const [staffOptions] = await pool.execute(
      `SELECT DISTINCT staff.id, staff.nama
       FROM progres_log pl
       JOIN pekerjaan pk ON pk.id = pl.pekerjaan_id
       JOIN users staff ON staff.id = pl.diperbarui_oleh
       JOIN roles staff_role ON staff_role.id = staff.role_id
       WHERE pk.supervisor_id = ?
         AND pk.divisi_id = ?
         AND staff_role.kode = 'staff'
       ORDER BY staff.nama`,
      [req.supervisorUserId, req.supervisorDivisionId]
    );

    return res.json({
      updates,
      stats: {
        ...stats,
        pekerjaan_menunggu_verifikasi_akhir:
          finalVerification.pekerjaan_menunggu_verifikasi_akhir
      },
      staffOptions,
      pagination: { page: currentPage, pageSize, total, totalPages }
    });
  } catch (error) {
    console.error("Supervisor progress list error:", error);
    return res.status(500).json({ message: "Gagal memuat laporan progres." });
  }
});

app.get("/api/supervisor/progress/:id/detail", requireSupervisor, async (req, res) => {
  const progressId = Number(req.params.id);
  if (!Number.isSafeInteger(progressId) || progressId < 1) {
    return res.status(400).json({ message: "ID laporan progres tidak valid." });
  }

  try {
    const manualPlanName = await hasManualRencanaColumn()
      ? "rp.rencana"
      : "NULL";
    const [progressRows] = await pool.execute(
      `SELECT
         pl.id,
         pl.pekerjaan_id,
         pl.nilai_progres,
         pl.tanggal_update,
         pl.catatan,
         pl.status_verifikasi,
         pl.catatan_verifikasi,
         pl.created_at AS waktu_pengiriman,
         pl.diperbarui_oleh AS staff_id,
         pl.tgl_verifikasi,
         reviewer.nama AS diverifikasi_oleh,
         pk.kode AS kode_pekerjaan,
         pk.nama_pekerjaan,
         pk.status AS status_pekerjaan,
         pk.deadline,
         pk.progres_terverifikasi,
         COALESCE((
           SELECT earlier.nilai_progres
           FROM progres_log earlier
           WHERE earlier.pekerjaan_id = pk.id
             AND earlier.id < pl.id
             AND earlier.status_verifikasi = 'disetujui'
           ORDER BY earlier.id DESC
           LIMIT 1
         ), 0) AS progres_sebelumnya,
         priority.nama AS prioritas,
         staff.nama AS staff_nama,
         COALESCE(${manualPlanName}, rp.judul) AS nama_rencana
       FROM progres_log pl
       JOIN pekerjaan pk ON pk.id = pl.pekerjaan_id
       JOIN users staff ON staff.id = pl.diperbarui_oleh
       JOIN roles staff_role ON staff_role.id = staff.role_id
       LEFT JOIN users reviewer ON reviewer.id = pl.diverifikasi_oleh
       LEFT JOIN rencana_pekerjaan rp ON rp.id = pk.rencana_id
       LEFT JOIN prioritas priority ON priority.id = pk.prioritas_id
       WHERE pl.id = ?
         AND pk.supervisor_id = ?
         AND pk.divisi_id = ?
         AND staff_role.kode = 'staff'
       LIMIT 1`,
      [progressId, req.supervisorUserId, req.supervisorDivisionId]
    );
    if (!progressRows.length) {
      return res.status(404).json({ message: "Laporan progres tidak ditemukan dalam divisi Anda." });
    }
    const progress = progressRows[0];
    const [currentAttachments] = await pool.execute(
      `SELECT id, nama_file, ukuran_byte, keterangan
       FROM lampiran
       WHERE progres_log_id = ? AND pekerjaan_id = ?
       ORDER BY id`,
      [progressId, progress.pekerjaan_id]
    );
    const [history] = await pool.execute(
      `SELECT
         earlier.id,
         earlier.nilai_progres,
         earlier.tanggal_update,
         earlier.created_at,
         earlier.catatan,
         earlier.status_verifikasi,
         earlier.catatan_verifikasi,
         submitter.nama AS staff_nama,
         reviewer.nama AS diverifikasi_oleh
       FROM progres_log earlier
       JOIN pekerjaan pk ON pk.id = earlier.pekerjaan_id
       JOIN users submitter ON submitter.id = earlier.diperbarui_oleh
       LEFT JOIN users reviewer ON reviewer.id = earlier.diverifikasi_oleh
       WHERE earlier.pekerjaan_id = ?
         AND earlier.id <> ?
         AND pk.supervisor_id = ?
         AND pk.divisi_id = ?
       ORDER BY earlier.created_at ASC, earlier.id ASC`,
      [progress.pekerjaan_id, progressId, req.supervisorUserId, req.supervisorDivisionId]
    );
    const [historyAttachments] = await pool.execute(
      `SELECT la.id, la.progres_log_id, la.nama_file, la.ukuran_byte
       FROM lampiran la
       JOIN progres_log earlier ON earlier.id = la.progres_log_id
       JOIN pekerjaan pk ON pk.id = earlier.pekerjaan_id
       WHERE pk.id = ?
         AND pk.supervisor_id = ?
         AND pk.divisi_id = ?
       ORDER BY la.id`,
      [progress.pekerjaan_id, req.supervisorUserId, req.supervisorDivisionId]
    );
    const attachmentsByProgress = new Map();
    for (const attachment of historyAttachments) {
      const attachments = attachmentsByProgress.get(Number(attachment.progres_log_id)) || [];
      attachments.push(attachment);
      attachmentsByProgress.set(Number(attachment.progres_log_id), attachments);
    }

    return res.json({
      progress: {
        ...progress,
        attachments: currentAttachments
      },
      history: history.map((entry) => ({
        ...entry,
        attachments: attachmentsByProgress.get(Number(entry.id)) || []
      }))
    });
  } catch (error) {
    console.error("Supervisor progress detail error:", error);
    return res.status(500).json({ message: "Gagal memuat detail laporan progres." });
  }
});

app.post("/api/supervisor/progress/:id/review", requireSupervisor, async (req, res) => {
  const progressId = Number(req.params.id);
  const decision = typeof req.body?.decision === "string" ? req.body.decision : "";
  const note = typeof req.body?.note === "string" ? req.body.note.trim() : "";
  if (!Number.isSafeInteger(progressId) || progressId < 1) {
    return res.status(400).json({ message: "ID laporan progres tidak valid." });
  }
  if (!["approve", "return"].includes(decision)) {
    return res.status(400).json({ message: "Keputusan verifikasi tidak valid." });
  }
  if (decision === "return" && !note) {
    return res.status(400).json({ message: "Catatan perbaikan wajib diisi." });
  }
  if (note.length > 2000) {
    return res.status(400).json({ message: "Catatan perbaikan maksimal 2000 karakter." });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [progressRows] = await connection.execute(
      `SELECT
         pl.id,
         pl.pekerjaan_id,
         pl.nilai_progres,
         pl.status_verifikasi,
         pk.status AS status_pekerjaan,
         pk.progres_terverifikasi,
         pk.penanggung_jawab_id
       FROM progres_log pl
       JOIN pekerjaan pk ON pk.id = pl.pekerjaan_id
       JOIN users staff ON staff.id = pl.diperbarui_oleh
       JOIN roles staff_role ON staff_role.id = staff.role_id
       WHERE pl.id = ?
         AND pk.supervisor_id = ?
         AND pk.divisi_id = ?
         AND staff_role.kode = 'staff'
       FOR UPDATE`,
      [progressId, req.supervisorUserId, req.supervisorDivisionId]
    );
    if (!progressRows.length) {
      await connection.rollback();
      return res.status(404).json({ message: "Laporan progres tidak ditemukan dalam divisi Anda." });
    }
    const progress = progressRows[0];
    if (progress.status_verifikasi !== "menunggu") {
      await connection.rollback();
      return res.status(409).json({ message: "Laporan ini sudah diperiksa dan tidak dapat diproses ulang." });
    }
    if (["selesai", "dibatalkan"].includes(progress.status_pekerjaan)) {
      await connection.rollback();
      return res.status(409).json({ message: "Pekerjaan sudah selesai atau dibatalkan." });
    }

    const nextVerificationStatus = decision === "approve" ? "disetujui" : "dikembalikan";
    let nextTaskStatus = progress.status_pekerjaan;
    let verifiedProgress = Number(progress.progres_terverifikasi) || 0;
    await connection.execute(
      `UPDATE progres_log
       SET status_verifikasi = ?,
           catatan_verifikasi = ?,
           diverifikasi_oleh = ?,
           tgl_verifikasi = CURRENT_TIMESTAMP
       WHERE id = ? AND status_verifikasi = 'menunggu'`,
      [
        nextVerificationStatus,
        decision === "return" ? note : null,
        req.supervisorUserId,
        progressId
      ]
    );

    if (decision === "return") {
      if (Number(progress.nilai_progres) === 100 &&
          progress.status_pekerjaan === "menunggu_evaluasi" &&
          Number(progress.progres_terverifikasi) < 100) {
        const [previousStatuses] = await connection.execute(
          `SELECT status_lama
           FROM pekerjaan_status_log
           WHERE pekerjaan_id = ? AND status_baru = 'menunggu_evaluasi'
           ORDER BY id DESC
           LIMIT 1`,
          [progress.pekerjaan_id]
        );
        const restoredStatus = ["belum_dimulai", "berjalan", "tertunda"].includes(
          previousStatuses[0]?.status_lama
        ) ? previousStatuses[0].status_lama : "berjalan";
        await connection.execute(
          "UPDATE pekerjaan SET status = ? WHERE id = ?",
          [restoredStatus, progress.pekerjaan_id]
        );
        nextTaskStatus = restoredStatus;
        await connection.execute(
          `INSERT INTO pekerjaan_status_log
             (pekerjaan_id, status_lama, status_baru, diubah_oleh, alasan)
           VALUES (?, 'menunggu_evaluasi', ?, ?, ?)`,
          [progress.pekerjaan_id, restoredStatus, req.supervisorUserId, note.slice(0, 255)]
        );
      }
      const notificationMessage =
        `Laporan progres perlu diperbaiki: ${note}`.slice(0, 255);
      await connection.execute(
        `INSERT INTO notifikasi (user_id, pekerjaan_id, tipe, pesan)
         VALUES (?, ?, 'progres_dikembalikan', ?)`,
        [progress.penanggung_jawab_id, progress.pekerjaan_id, notificationMessage]
      );
    } else {
      const [approvedRows] = await connection.execute(
        `SELECT nilai_progres
         FROM progres_log
         WHERE pekerjaan_id = ? AND status_verifikasi = 'disetujui'
         ORDER BY tanggal_update DESC, id DESC
         LIMIT 1`,
        [progress.pekerjaan_id]
      );
      verifiedProgress = Number(approvedRows[0]?.nilai_progres || 0);
      if (Number(progress.nilai_progres) === 100) {
        nextTaskStatus = "menunggu_evaluasi";
        await connection.execute(
          `UPDATE pekerjaan
           SET progres_terverifikasi = ?,
               status = 'menunggu_evaluasi',
               tgl_selesai_aktual = COALESCE(tgl_selesai_aktual, CURDATE())
           WHERE id = ?`,
          [verifiedProgress, progress.pekerjaan_id]
        );
        await assignLeastLoadedEvaluator(connection, progress.pekerjaan_id);
        if (progress.status_pekerjaan !== "menunggu_evaluasi") {
          await connection.execute(
            `INSERT INTO pekerjaan_status_log
               (pekerjaan_id, status_lama, status_baru, diubah_oleh)
             VALUES (?, ?, 'menunggu_evaluasi', ?)`,
            [progress.pekerjaan_id, progress.status_pekerjaan, req.supervisorUserId]
          );
        }
      } else {
        await connection.execute(
          "UPDATE pekerjaan SET progres_terverifikasi = ? WHERE id = ?",
          [verifiedProgress, progress.pekerjaan_id]
        );
      }
    }

    await connection.commit();
    return res.json({
      message: decision === "approve"
        ? Number(progress.nilai_progres) === 100
          ? "Penyelesaian pekerjaan telah diverifikasi dan masuk antrean Evaluator."
          : "Laporan progres berhasil disetujui."
        : "Laporan progres dikembalikan kepada Staff untuk diperbaiki.",
      status_verifikasi: nextVerificationStatus,
      status_pekerjaan: nextTaskStatus,
      progres_terverifikasi: verifiedProgress
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Supervisor progress review error:", error);
    return res.status(500).json({ message: "Gagal menyimpan pemeriksaan laporan progres." });
  } finally {
    if (connection) connection.release();
  }
});

app.get("/api/supervisor/progress-attachments/:id", requireSupervisor, async (req, res) => {
  const attachmentId = Number(req.params.id);
  if (!Number.isSafeInteger(attachmentId) || attachmentId < 1) {
    return res.status(400).json({ message: "ID lampiran tidak valid." });
  }

  try {
    const [attachments] = await pool.execute(
      `SELECT la.path_file, la.nama_file
       FROM lampiran la
       JOIN progres_log pl ON pl.id = la.progres_log_id
       JOIN pekerjaan pk ON pk.id = pl.pekerjaan_id
       JOIN users staff ON staff.id = pl.diperbarui_oleh
       JOIN roles staff_role ON staff_role.id = staff.role_id
       WHERE la.id = ?
         AND pk.supervisor_id = ?
         AND pk.divisi_id = ?
         AND staff_role.kode = 'staff'
       LIMIT 1`,
      [attachmentId, req.supervisorUserId, req.supervisorDivisionId]
    );
    if (!attachments.length) {
      return res.status(404).json({ message: "Lampiran progres tidak ditemukan." });
    }

    const filePath = path.resolve(backendDirectory, attachments[0].path_file);
    if (!filePath.startsWith(`${progressUploadDirectory}${path.sep}`)) {
      return res.status(404).json({ message: "Lampiran progres tidak ditemukan." });
    }
    await fs.access(filePath);
    return res.download(filePath, attachments[0].nama_file);
  } catch (error) {
    if (error.code === "ENOENT") {
      return res.status(404).json({ message: "File lampiran tidak ditemukan." });
    }
    console.error("Supervisor progress attachment error:", error);
    return res.status(500).json({ message: "Gagal mengambil lampiran progres." });
  }
});

app.get("/api/supervisor/task-attachments/:id", requireSupervisor, async (req, res) => {
  const attachmentId = Number(req.params.id);
  if (!Number.isSafeInteger(attachmentId) || attachmentId < 1) {
    return res.status(400).json({ message: "ID lampiran tidak valid." });
  }

  try {
    const [attachments] = await pool.execute(
      `SELECT la.path_file, la.nama_file
       FROM lampiran la
       JOIN progres_log pl ON pl.id = la.progres_log_id
       JOIN pekerjaan pk ON pk.id = pl.pekerjaan_id
       JOIN users staff ON staff.id = la.diunggah_oleh
       JOIN roles staff_role ON staff_role.id = staff.role_id
       WHERE la.id = ?
         AND pk.supervisor_id = ?
         AND staff_role.kode = 'staff'
       LIMIT 1`,
      [attachmentId, req.supervisorUserId]
    );
    if (!attachments.length) {
      return res.status(404).json({ message: "Lampiran pekerjaan tidak ditemukan." });
    }

    const filePath = path.resolve(backendDirectory, attachments[0].path_file);
    if (!filePath.startsWith(`${progressUploadDirectory}${path.sep}`)) {
      return res.status(404).json({ message: "Lampiran pekerjaan tidak ditemukan." });
    }
    await fs.access(filePath);
    return res.download(filePath, attachments[0].nama_file);
  } catch (error) {
    if (error.code === "ENOENT") {
      return res.status(404).json({ message: "File lampiran tidak ditemukan." });
    }
    console.error("Supervisor task attachment error:", error);
    return res.status(500).json({ message: "Gagal mengambil lampiran pekerjaan." });
  }
});

const evaluatorQueueCondition = `pk.status = 'menunggu_evaluasi'
  AND pk.progres_terverifikasi = 100
  AND EXISTS (
    SELECT 1
    FROM progres_log final_report
    JOIN users final_reviewer ON final_reviewer.id = final_report.diverifikasi_oleh
    JOIN roles final_reviewer_role ON final_reviewer_role.id = final_reviewer.role_id
    WHERE final_report.pekerjaan_id = pk.id
      AND final_report.id = (
        SELECT MAX(latest_report.id)
        FROM progres_log latest_report
        WHERE latest_report.pekerjaan_id = pk.id
      )
      AND final_report.nilai_progres = 100
      AND final_report.status_verifikasi = 'disetujui'
      AND final_reviewer_role.kode = 'supervisor'
  )
  AND NOT EXISTS (
    SELECT 1
    FROM evaluasi_pekerjaan ep
    WHERE ep.pekerjaan_id = pk.id
  )`;

async function assignLeastLoadedEvaluator(connection, taskId) {
  const [evaluators] = await connection.execute(
    `SELECT u.id
     FROM users u
     JOIN roles r ON r.id = u.role_id
     LEFT JOIN pekerjaan assigned
       ON assigned.evaluator_id = u.id
      AND assigned.status = 'menunggu_evaluasi'
      AND NOT EXISTS (
        SELECT 1
        FROM evaluasi_pekerjaan evaluation
        WHERE evaluation.pekerjaan_id = assigned.id
      )
     WHERE r.kode = 'evaluator'
       AND u.aktif = 1
       AND u.deleted_at IS NULL
     GROUP BY u.id
     ORDER BY COUNT(assigned.id) ASC, u.id ASC
     LIMIT 1
     FOR UPDATE`
  );
  if (!evaluators.length) return null;

  const [assignment] = await connection.execute(
    "UPDATE pekerjaan SET evaluator_id = ? WHERE id = ? AND evaluator_id IS NULL",
    [Number(evaluators[0].id), taskId]
  );
  if (assignment.affectedRows !== 1) return null;
  await connection.execute(
    `INSERT INTO notifikasi (user_id, pekerjaan_id, tipe, pesan)
     VALUES (?, ?, 'menunggu_evaluasi', ?)`,
    [
      Number(evaluators[0].id),
      taskId,
      "Pekerjaan baru ditugaskan kepada Anda untuk dievaluasi."
    ]
  );
  return Number(evaluators[0].id);
}

async function backfillEvaluationAssignments() {
  if (!(await hasJobEvaluatorColumn(pool))) return 0;
  const connection = await pool.getConnection();
  await connection.beginTransaction();
  try {
    const [tasks] = await connection.execute(
      `SELECT pk.id
       FROM pekerjaan pk
       WHERE pk.status = 'menunggu_evaluasi'
         AND pk.progres_terverifikasi = 100
         AND pk.evaluator_id IS NULL
         AND EXISTS (
           SELECT 1
           FROM progres_log final_report
           JOIN users reviewer ON reviewer.id = final_report.diverifikasi_oleh
           JOIN roles reviewer_role ON reviewer_role.id = reviewer.role_id
           WHERE final_report.pekerjaan_id = pk.id
             AND final_report.id = (
               SELECT MAX(latest_report.id)
               FROM progres_log latest_report
               WHERE latest_report.pekerjaan_id = pk.id
             )
             AND final_report.nilai_progres = 100
             AND final_report.status_verifikasi = 'disetujui'
             AND reviewer_role.kode = 'supervisor'
         )
         AND NOT EXISTS (
           SELECT 1
           FROM evaluasi_pekerjaan evaluation
           WHERE evaluation.pekerjaan_id = pk.id
         )
       ORDER BY pk.deadline ASC, pk.id ASC
       FOR UPDATE`
    );
    let assignedCount = 0;
    for (const task of tasks) {
      if (await assignLeastLoadedEvaluator(connection, Number(task.id))) {
        assignedCount += 1;
      }
    }
    await connection.commit();
    return assignedCount;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

function parseAdminTaskDate(value) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return undefined;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day) {
    return undefined;
  }
  return value;
}

const adminAuditPageSizes = new Set([10, 25, 50]);
const adminAuditFileTypes = new Set(["pdf", "excel", "word", "image", "other"]);
const adminAuditJakartaTime = (column) =>
  `COALESCE(CONVERT_TZ(${column}, @@session.time_zone, '+07:00'), ${column})`;
const adminAuditAttachmentCategory = `CASE
  WHEN LOWER(COALESCE(a.mime_type, '')) = 'application/pdf'
    OR LOWER(a.nama_file) LIKE '%.pdf' THEN 'pdf'
  WHEN LOWER(COALESCE(a.mime_type, '')) LIKE '%spreadsheet%'
    OR LOWER(COALESCE(a.mime_type, '')) LIKE '%excel%'
    OR LOWER(COALESCE(a.mime_type, '')) = 'text/csv'
    OR LOWER(a.nama_file) LIKE '%.xls'
    OR LOWER(a.nama_file) LIKE '%.xlsx'
    OR LOWER(a.nama_file) LIKE '%.csv' THEN 'excel'
  WHEN LOWER(COALESCE(a.mime_type, '')) LIKE '%word%'
    OR LOWER(a.nama_file) LIKE '%.doc'
    OR LOWER(a.nama_file) LIKE '%.docx' THEN 'word'
  WHEN LOWER(COALESCE(a.mime_type, '')) LIKE 'image/%'
    OR LOWER(a.nama_file) LIKE '%.jpg'
    OR LOWER(a.nama_file) LIKE '%.jpeg'
    OR LOWER(a.nama_file) LIKE '%.png'
    OR LOWER(a.nama_file) LIKE '%.gif'
    OR LOWER(a.nama_file) LIKE '%.webp'
    OR LOWER(a.nama_file) LIKE '%.bmp' THEN 'image'
  ELSE 'other'
END`;

function parseAdminAuditListQuery(query) {
  const page = query.page === undefined ? 1 : Number(query.page);
  const pageSize = query.pageSize === undefined ? 10 : Number(query.pageSize);
  const dateFrom = parseAdminTaskDate(query.dateFrom);
  const dateTo = parseAdminTaskDate(query.dateTo);
  const search = query.search === undefined ? "" : query.search;
  const taskId = parseNullableId(query.taskId);
  const userId = parseNullableId(query.userId);

  if (!Number.isSafeInteger(page) || page < 1 ||
      !adminAuditPageSizes.has(pageSize) ||
      typeof search !== "string" || search.length > 100 ||
      Number.isNaN(taskId) || Number.isNaN(userId) ||
      dateFrom === undefined || dateTo === undefined ||
      (dateFrom && dateTo && dateFrom > dateTo)) {
    return null;
  }

  return {
    page,
    pageSize,
    search: search.trim(),
    taskId,
    userId,
    dateFrom,
    dateTo
  };
}

app.get("/api/admin/audit/attachments", requireAdmin, async (req, res) => {
  const filters = parseAdminAuditListQuery(req.query);
  const fileType = req.query.fileType === undefined ? "" : req.query.fileType;
  if (!filters ||
      (fileType && (typeof fileType !== "string" || !adminAuditFileTypes.has(fileType)))) {
    return res.status(400).json({ message: "Filter lampiran tidak valid." });
  }

  const where = [];
  const params = [];
  if (filters.search) {
    where.push("(a.nama_file LIKE ? OR pk.nama_pekerjaan LIKE ? OR pk.kode LIKE ?)");
    const searchTerm = `%${filters.search}%`;
    params.push(searchTerm, searchTerm, searchTerm);
  }
  if (fileType) {
    where.push(`${adminAuditAttachmentCategory} = ?`);
    params.push(fileType);
  }
  if (filters.taskId !== null) {
    where.push("a.pekerjaan_id = ?");
    params.push(filters.taskId);
  }
  if (filters.userId !== null) {
    where.push("a.diunggah_oleh = ?");
    params.push(filters.userId);
  }
  if (filters.dateFrom) {
    where.push(`DATE(${adminAuditJakartaTime("a.created_at")}) >= ?`);
    params.push(filters.dateFrom);
  }
  if (filters.dateTo) {
    where.push(`DATE(${adminAuditJakartaTime("a.created_at")}) <= ?`);
    params.push(filters.dateTo);
  }

  const joins = `FROM lampiran a
    JOIN pekerjaan pk ON pk.id = a.pekerjaan_id
    LEFT JOIN progres_log pl ON pl.id = a.progres_log_id
    LEFT JOIN users uploader ON uploader.id = a.diunggah_oleh
    LEFT JOIN roles uploader_role ON uploader_role.id = uploader.role_id`;
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  try {
    const [[countRow]] = await pool.execute(
      `SELECT COUNT(*) AS total ${joins} ${whereSql}`,
      params
    );
    const total = Number(countRow.total);
    const totalPages = Math.max(1, Math.ceil(total / filters.pageSize));
    const currentPage = Math.min(filters.page, totalPages);
    const offset = (currentPage - 1) * filters.pageSize;
    const [rows] = await pool.execute(
      `SELECT
         a.id,
         a.nama_file,
         a.mime_type,
         a.ukuran_byte,
         a.keterangan,
         pk.kode AS pekerjaan_kode,
         pk.nama_pekerjaan,
         uploader.nama AS pengunggah_nama,
         uploader_role.nama AS pengunggah_role,
         DATE_FORMAT(${adminAuditJakartaTime("a.created_at")}, '%Y-%m-%d %H:%i:%s') AS created_at,
         DATE_FORMAT(pl.tanggal_update, '%Y-%m-%d') AS tanggal_progres
       ${joins}
       ${whereSql}
       ORDER BY a.created_at DESC, a.id DESC
       LIMIT ? OFFSET ?`,
      [...params, filters.pageSize, offset]
    );
    const [jobs] = await pool.query(
      `SELECT DISTINCT pk.id, pk.kode, pk.nama_pekerjaan
       FROM lampiran a
       JOIN pekerjaan pk ON pk.id = a.pekerjaan_id
       ORDER BY pk.nama_pekerjaan, pk.kode`
    );
    const [uploaders] = await pool.query(
      `SELECT DISTINCT uploader.id, uploader.nama, uploader_role.nama AS role
       FROM lampiran a
       JOIN users uploader ON uploader.id = a.diunggah_oleh
       LEFT JOIN roles uploader_role ON uploader_role.id = uploader.role_id
       ORDER BY uploader.nama`
    );

    return res.json({
      rows,
      total,
      pagination: { page: currentPage, pageSize: filters.pageSize, totalPages },
      filters: {
        jobs,
        uploaders,
        fileTypes: [
          { value: "pdf", label: "PDF" },
          { value: "excel", label: "Excel / CSV" },
          { value: "word", label: "Word" },
          { value: "image", label: "Gambar" },
          { value: "other", label: "Lainnya" }
        ]
      }
    });
  } catch (error) {
    console.error("Admin audit attachments list error:", error);
    return res.status(500).json({ message: "Gagal memuat daftar lampiran." });
  }
});

app.get("/api/admin/audit/attachments/:id", requireAdmin, async (req, res) => {
  const attachmentId = Number(req.params.id);
  if (!Number.isSafeInteger(attachmentId) || attachmentId < 1) {
    return res.status(400).json({ message: "ID lampiran tidak valid." });
  }

  try {
    const [rows] = await pool.execute(
      `SELECT
         a.id,
         a.nama_file,
         a.mime_type,
         a.ukuran_byte,
         a.keterangan,
         pk.kode AS pekerjaan_kode,
         pk.nama_pekerjaan,
         uploader.nama AS pengunggah_nama,
         uploader_role.nama AS pengunggah_role,
         DATE_FORMAT(${adminAuditJakartaTime("a.created_at")}, '%Y-%m-%d %H:%i:%s') AS created_at,
         DATE_FORMAT(pl.tanggal_update, '%Y-%m-%d') AS tanggal_progres
       FROM lampiran a
       JOIN pekerjaan pk ON pk.id = a.pekerjaan_id
       LEFT JOIN progres_log pl ON pl.id = a.progres_log_id
       LEFT JOIN users uploader ON uploader.id = a.diunggah_oleh
       LEFT JOIN roles uploader_role ON uploader_role.id = uploader.role_id
       WHERE a.id = ?
       LIMIT 1`,
      [attachmentId]
    );
    if (!rows.length) {
      return res.status(404).json({ message: "Lampiran tidak ditemukan." });
    }
    return res.json({ attachment: rows[0] });
  } catch (error) {
    console.error("Admin audit attachment detail error:", error);
    return res.status(500).json({ message: "Gagal memuat detail lampiran." });
  }
});

app.get("/api/admin/audit/attachments/:id/file", requireAdmin, async (req, res) => {
  const attachmentId = Number(req.params.id);
  if (!Number.isSafeInteger(attachmentId) || attachmentId < 1) {
    return res.status(400).json({ message: "ID lampiran tidak valid." });
  }

  try {
    const [rows] = await pool.execute(
      "SELECT nama_file, path_file FROM lampiran WHERE id = ? LIMIT 1",
      [attachmentId]
    );
    if (!rows.length) {
      return res.status(404).json({ message: "Lampiran tidak ditemukan." });
    }

    const filePath = path.resolve(backendDirectory, rows[0].path_file);
    const relativePath = path.relative(progressUploadDirectory, filePath);
    if (!relativePath || relativePath === ".." ||
        relativePath.startsWith(`..${path.sep}`) || path.isAbsolute(relativePath)) {
      return res.status(404).json({ message: "Lampiran tidak ditemukan." });
    }
    await fs.access(filePath);

    const extension = path.extname(rows[0].nama_file).toLowerCase();
    const previewTypes = {
      ".pdf": "application/pdf",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".png": "image/png",
      ".gif": "image/gif",
      ".webp": "image/webp"
    };
    const previewType = previewTypes[extension];
    const preview = req.query.preview === "true" && Boolean(previewType);
    const disposition = preview ? "inline" : "attachment";
    const safeName = encodeURIComponent(rows[0].nama_file);
    return res.sendFile(filePath, {
      headers: {
        "Content-Type": preview ? previewType : "application/octet-stream",
        "Content-Disposition": `${disposition}; filename*=UTF-8''${safeName}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store"
      }
    });
  } catch (error) {
    if (error.code === "ENOENT") {
      return res.status(404).json({ message: "File lampiran tidak ditemukan." });
    }
    console.error("Admin audit attachment file error:", error);
    return res.status(500).json({ message: "Gagal mengambil file lampiran." });
  }
});

app.get("/api/admin/audit/status-history", requireAdmin, async (req, res) => {
  const filters = parseAdminAuditListQuery(req.query);
  const status = req.query.status === undefined ? "" : req.query.status;
  if (!filters || (status && (typeof status !== "string" || status.length > 30))) {
    return res.status(400).json({ message: "Filter riwayat status tidak valid." });
  }

  const where = [];
  const params = [];
  if (filters.search) {
    where.push("(pk.nama_pekerjaan LIKE ? OR pk.kode LIKE ?)");
    const searchTerm = `%${filters.search}%`;
    params.push(searchTerm, searchTerm);
  }
  if (status) {
    where.push("log.status_baru = ?");
    params.push(status);
  }
  if (filters.userId !== null) {
    where.push("log.diubah_oleh = ?");
    params.push(filters.userId);
  }
  if (filters.dateFrom) {
    where.push(`DATE(${adminAuditJakartaTime("log.created_at")}) >= ?`);
    params.push(filters.dateFrom);
  }
  if (filters.dateTo) {
    where.push(`DATE(${adminAuditJakartaTime("log.created_at")}) <= ?`);
    params.push(filters.dateTo);
  }

  const joins = `FROM pekerjaan_status_log log
    JOIN pekerjaan pk ON pk.id = log.pekerjaan_id
    LEFT JOIN users actor ON actor.id = log.diubah_oleh
    LEFT JOIN roles actor_role ON actor_role.id = actor.role_id`;
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  try {
    const [[countRow]] = await pool.execute(
      `SELECT COUNT(*) AS total ${joins} ${whereSql}`,
      params
    );
    const total = Number(countRow.total);
    const totalPages = Math.max(1, Math.ceil(total / filters.pageSize));
    const currentPage = Math.min(filters.page, totalPages);
    const offset = (currentPage - 1) * filters.pageSize;
    const [rows] = await pool.execute(
      `SELECT
         log.id,
         log.status_lama,
         log.status_baru,
         log.alasan,
         pk.kode AS pekerjaan_kode,
         pk.nama_pekerjaan,
         actor.nama AS pelaku_nama,
         actor_role.nama AS pelaku_role,
         DATE_FORMAT(${adminAuditJakartaTime("log.created_at")}, '%Y-%m-%d %H:%i:%s') AS created_at
       ${joins}
       ${whereSql}
       ORDER BY log.created_at DESC, log.id DESC
       LIMIT ? OFFSET ?`,
      [...params, filters.pageSize, offset]
    );
    const [actors] = await pool.query(
      `SELECT DISTINCT actor.id, actor.nama, actor_role.nama AS role
       FROM pekerjaan_status_log log
       JOIN users actor ON actor.id = log.diubah_oleh
       LEFT JOIN roles actor_role ON actor_role.id = actor.role_id
       ORDER BY actor.nama`
    );
    const [statuses] = await pool.query(
      `SELECT DISTINCT status_baru AS value
       FROM pekerjaan_status_log
       WHERE status_baru IS NOT NULL AND status_baru <> ''
       ORDER BY status_baru`
    );

    return res.json({
      rows,
      total,
      pagination: { page: currentPage, pageSize: filters.pageSize, totalPages },
      filters: { actors, statuses: statuses.map((row) => row.value) }
    });
  } catch (error) {
    console.error("Admin audit status history list error:", error);
    return res.status(500).json({ message: "Gagal memuat riwayat status." });
  }
});

app.get("/api/admin/audit/status-history/:id", requireAdmin, async (req, res) => {
  const historyId = Number(req.params.id);
  if (!Number.isSafeInteger(historyId) || historyId < 1) {
    return res.status(400).json({ message: "ID riwayat status tidak valid." });
  }

  try {
    const [historyRows] = await pool.execute(
      `SELECT
         log.id,
         log.pekerjaan_id,
         log.status_lama,
         log.status_baru,
         log.alasan,
         pk.kode AS pekerjaan_kode,
         pk.nama_pekerjaan,
         actor.nama AS pelaku_nama,
         actor_role.nama AS pelaku_role,
         DATE_FORMAT(${adminAuditJakartaTime("log.created_at")}, '%Y-%m-%d %H:%i:%s') AS created_at
       FROM pekerjaan_status_log log
       JOIN pekerjaan pk ON pk.id = log.pekerjaan_id
       LEFT JOIN users actor ON actor.id = log.diubah_oleh
       LEFT JOIN roles actor_role ON actor_role.id = actor.role_id
       WHERE log.id = ?
       LIMIT 1`,
      [historyId]
    );
    if (!historyRows.length) {
      return res.status(404).json({ message: "Riwayat status tidak ditemukan." });
    }

    const selected = historyRows[0];
    const [timeline] = await pool.execute(
      `SELECT
         log.id,
         log.status_lama,
         log.status_baru,
         log.alasan,
         actor.nama AS pelaku_nama,
         actor_role.nama AS pelaku_role,
         DATE_FORMAT(${adminAuditJakartaTime("log.created_at")}, '%Y-%m-%d %H:%i:%s') AS created_at
       FROM pekerjaan_status_log log
       LEFT JOIN users actor ON actor.id = log.diubah_oleh
       LEFT JOIN roles actor_role ON actor_role.id = actor.role_id
       WHERE log.pekerjaan_id = ?
       ORDER BY log.created_at ASC, log.id ASC`,
      [selected.pekerjaan_id]
    );

    return res.json({ history: selected, timeline });
  } catch (error) {
    console.error("Admin audit status history detail error:", error);
    return res.status(500).json({ message: "Gagal memuat detail riwayat status." });
  }
});

function parseAdminEvaluationListQuery(query) {
  const page = query.page === undefined ? 1 : Number(query.page);
  const pageSize = query.pageSize === undefined ? 10 : Number(query.pageSize);
  const search = query.search === undefined ? "" : query.search;
  const evaluatorId = parseNullableId(query.evaluatorId);
  const dateFrom = parseAdminTaskDate(query.dateFrom);
  const dateTo = parseAdminTaskDate(query.dateTo);
  if (!Number.isSafeInteger(page) || page < 1 ||
      ![10, 25, 50].includes(pageSize) ||
      typeof search !== "string" || search.length > 100 ||
      Number.isNaN(evaluatorId) ||
      dateFrom === undefined || dateTo === undefined ||
      (dateFrom && dateTo && dateFrom > dateTo)) {
    return null;
  }
  const offset = (page - 1) * pageSize;
  if (!Number.isSafeInteger(offset)) return null;
  return {
    page,
    pageSize,
    offset,
    search: search.trim(),
    evaluatorId,
    dateFrom,
    dateTo
  };
}

app.get("/api/admin/evaluations/assignments", requireAdmin, async (req, res) => {
  const filters = parseAdminEvaluationListQuery(req.query);
  const assignmentStatus = req.query.status === undefined ? "all" : req.query.status;
  if (!filters || !["all", "belum_ditugaskan", "ditugaskan"].includes(assignmentStatus)) {
    return res.status(400).json({ message: "Filter penugasan Evaluator tidak valid." });
  }

  try {
    if (!(await hasJobEvaluatorColumn())) {
      return res.status(503).json({
        message: "Kolom evaluator_id pada tabel pekerjaan belum tersedia."
      });
    }

    const joins = `FROM pekerjaan pk
      JOIN users staff ON staff.id = pk.penanggung_jawab_id
      JOIN users supervisor ON supervisor.id = pk.supervisor_id
      JOIN progres_log final_report
        ON final_report.pekerjaan_id = pk.id
       AND final_report.id = (
         SELECT MAX(latest_report.id)
         FROM progres_log latest_report
         WHERE latest_report.pekerjaan_id = pk.id
       )
      LEFT JOIN users evaluator ON evaluator.id = pk.evaluator_id`;
    const where = [evaluatorQueueCondition];
    const params = [];
    if (filters.search) {
      where.push("(pk.kode LIKE ? OR pk.nama_pekerjaan LIKE ? OR staff.nama LIKE ?)");
      const escapedSearch = filters.search.replace(/[\\%_]/g, "\\$&");
      const term = `%${escapedSearch}%`;
      params.push(term, term, term);
    }
    if (filters.evaluatorId !== null) {
      where.push("pk.evaluator_id = ?");
      params.push(filters.evaluatorId);
    }
    if (assignmentStatus === "belum_ditugaskan") {
      where.push("pk.evaluator_id IS NULL");
    } else if (assignmentStatus === "ditugaskan") {
      where.push("pk.evaluator_id IS NOT NULL");
    }
    if (filters.dateFrom) {
      where.push("DATE(final_report.tgl_verifikasi) >= ?");
      params.push(filters.dateFrom);
    }
    if (filters.dateTo) {
      where.push("DATE(final_report.tgl_verifikasi) <= ?");
      params.push(filters.dateTo);
    }
    const whereSql = `WHERE ${where.join(" AND ")}`;
    const [[countRow]] = await pool.execute(
      `SELECT COUNT(*) AS total ${joins} ${whereSql}`,
      params
    );
    const total = Number(countRow.total);
    const totalPages = Math.max(1, Math.ceil(total / filters.pageSize));
    const currentPage = Math.min(filters.page, totalPages);
    const offset = (currentPage - 1) * filters.pageSize;
    const [rows] = await pool.execute(
      `SELECT
         pk.id,
         pk.kode,
         pk.nama_pekerjaan,
         staff.nama AS staff_nama,
         supervisor.nama AS supervisor_nama,
         DATE_FORMAT(final_report.tgl_verifikasi, '%Y-%m-%d %H:%i:%s') AS tanggal_verifikasi,
         pk.evaluator_id,
         evaluator.nama AS evaluator_nama,
         CASE
           WHEN pk.evaluator_id IS NULL THEN 'belum_ditugaskan'
           ELSE 'ditugaskan'
         END AS status_penugasan
       ${joins}
       ${whereSql}
       ORDER BY final_report.tgl_verifikasi DESC, pk.deadline ASC, pk.id DESC
       LIMIT ? OFFSET ?`,
      [...params, filters.pageSize, offset]
    );
    const [evaluators] = await pool.query(
      `SELECT u.id, u.nama
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE r.kode = 'evaluator' AND u.aktif = 1 AND u.deleted_at IS NULL
       ORDER BY u.nama`
    );

    return res.json({
      rows,
      total,
      pagination: { page: currentPage, pageSize: filters.pageSize, totalPages },
      filters: {
        evaluators,
        statuses: [
          { value: "belum_ditugaskan", label: "Belum Ditugaskan" },
          { value: "ditugaskan", label: "Ditugaskan" }
        ]
      }
    });
  } catch (error) {
    console.error("Admin evaluator assignment list error:", error);
    return res.status(500).json({ message: "Gagal memuat daftar penugasan Evaluator." });
  }
});

app.get("/api/admin/evaluations/assignments/:id", requireAdmin, async (req, res) => {
  const taskId = Number(req.params.id);
  if (!Number.isSafeInteger(taskId) || taskId < 1) {
    return res.status(400).json({ message: "ID pekerjaan tidak valid." });
  }

  try {
    if (!(await hasJobEvaluatorColumn())) {
      return res.status(503).json({
        message: "Kolom evaluator_id pada tabel pekerjaan belum tersedia."
      });
    }
    const [rows] = await pool.execute(
      `SELECT
         pk.id,
         pk.kode,
         pk.nama_pekerjaan,
         pk.deskripsi,
         pk.status,
         pk.progres_terverifikasi,
         staff.nama AS staff_nama,
         supervisor.nama AS supervisor_nama,
         DATE_FORMAT(final_report.tgl_verifikasi, '%Y-%m-%d %H:%i:%s') AS tanggal_verifikasi,
         final_report.catatan AS catatan_progres,
         pk.evaluator_id,
         evaluator.nama AS evaluator_nama
       FROM pekerjaan pk
       JOIN users staff ON staff.id = pk.penanggung_jawab_id
       JOIN users supervisor ON supervisor.id = pk.supervisor_id
       JOIN progres_log final_report
         ON final_report.pekerjaan_id = pk.id
        AND final_report.id = (
          SELECT MAX(latest_report.id)
          FROM progres_log latest_report
          WHERE latest_report.pekerjaan_id = pk.id
        )
       LEFT JOIN users evaluator ON evaluator.id = pk.evaluator_id
       WHERE pk.id = ? AND ${evaluatorQueueCondition}
       LIMIT 1`,
      [taskId]
    );
    if (!rows.length) {
      return res.status(404).json({
        message: "Pekerjaan tidak tersedia untuk penugasan karena belum memenuhi verifikasi akhir."
      });
    }
    return res.json({ task: rows[0] });
  } catch (error) {
    console.error("Admin evaluator assignment detail error:", error);
    return res.status(500).json({ message: "Gagal memuat detail pekerjaan untuk penugasan." });
  }
});

app.get("/api/admin/evaluations/results", requireAdmin, async (req, res) => {
  const filters = parseAdminEvaluationListQuery(req.query);
  const recommendation = req.query.recommendation === undefined
    ? "all"
    : req.query.recommendation;
  if (!filters || !["all", "with", "without"].includes(recommendation)) {
    return res.status(400).json({ message: "Filter hasil evaluasi tidak valid." });
  }

  const joins = `FROM evaluasi_pekerjaan ep
    JOIN pekerjaan pk ON pk.id = ep.pekerjaan_id
    JOIN users staff ON staff.id = pk.penanggung_jawab_id
    LEFT JOIN users evaluator ON evaluator.id = ep.evaluator_id`;
  const where = [];
  const params = [];
  if (filters.search) {
    where.push("(pk.kode LIKE ? OR pk.nama_pekerjaan LIKE ?)");
    const escapedSearch = filters.search.replace(/[\\%_]/g, "\\$&");
    const term = `%${escapedSearch}%`;
    params.push(term, term);
  }
  if (filters.evaluatorId !== null) {
    where.push("ep.evaluator_id = ?");
    params.push(filters.evaluatorId);
  }
  if (filters.dateFrom) {
    where.push("ep.tgl_evaluasi >= ?");
    params.push(filters.dateFrom);
  }
  if (filters.dateTo) {
    where.push("ep.tgl_evaluasi <= ?");
    params.push(filters.dateTo);
  }
  if (recommendation === "with") {
    where.push("NULLIF(TRIM(ep.rekomendasi), '') IS NOT NULL");
  } else if (recommendation === "without") {
    where.push("NULLIF(TRIM(ep.rekomendasi), '') IS NULL");
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  try {
    const [[countRow]] = await pool.execute(
      `SELECT COUNT(*) AS total ${joins} ${whereSql}`,
      params
    );
    const total = Number(countRow.total);
    const totalPages = Math.max(1, Math.ceil(total / filters.pageSize));
    const currentPage = Math.min(filters.page, totalPages);
    const offset = (currentPage - 1) * filters.pageSize;
    const [rows] = await pool.execute(
      `SELECT
         ep.id,
         pk.kode AS kode_pekerjaan,
         pk.nama_pekerjaan,
         staff.nama AS staff_nama,
         evaluator.nama AS evaluator_nama,
         DATE_FORMAT(ep.tgl_evaluasi, '%Y-%m-%d') AS tgl_evaluasi,
         ep.skor_akhir,
         ep.rekomendasi
       ${joins}
       ${whereSql}
       ORDER BY ep.tgl_evaluasi DESC, ep.id DESC
       LIMIT ? OFFSET ?`,
      [...params, filters.pageSize, offset]
    );
    const [evaluators] = await pool.query(
      `SELECT DISTINCT evaluator.id, evaluator.nama
       FROM evaluasi_pekerjaan ep
       JOIN users evaluator ON evaluator.id = ep.evaluator_id
       ORDER BY evaluator.nama`
    );

    return res.json({
      rows,
      total,
      pagination: { page: currentPage, pageSize: filters.pageSize, totalPages },
      filters: { evaluators }
    });
  } catch (error) {
    console.error("Admin evaluation results list error:", error);
    return res.status(500).json({ message: "Gagal memuat hasil evaluasi." });
  }
});

app.get("/api/admin/evaluations/results/:id", requireAdmin, async (req, res) => {
  const evaluationId = Number(req.params.id);
  if (!Number.isSafeInteger(evaluationId) || evaluationId < 1) {
    return res.status(400).json({ message: "ID evaluasi tidak valid." });
  }

  try {
    const [evaluationRows] = await pool.execute(
      `SELECT
         ep.id,
         ep.evaluasi_ke,
         ep.skor_akhir,
         ep.catatan,
         ep.rekomendasi,
         DATE_FORMAT(ep.tgl_evaluasi, '%Y-%m-%d') AS tgl_evaluasi,
         pk.kode AS kode_pekerjaan,
         pk.nama_pekerjaan,
         staff.nama AS staff_nama,
         supervisor.nama AS supervisor_nama,
         evaluator.nama AS evaluator_nama
       FROM evaluasi_pekerjaan ep
       JOIN pekerjaan pk ON pk.id = ep.pekerjaan_id
       JOIN users staff ON staff.id = pk.penanggung_jawab_id
       JOIN users supervisor ON supervisor.id = pk.supervisor_id
       JOIN users evaluator ON evaluator.id = ep.evaluator_id
       WHERE ep.id = ?
       LIMIT 1`,
      [evaluationId]
    );
    if (!evaluationRows.length) {
      return res.status(404).json({ message: "Hasil evaluasi tidak ditemukan." });
    }

    const snapshotColumnsAvailable = await hasEvaluationScoreSnapshotColumns();
    const criteriaQuery = snapshotColumnsAvailable
      ? `SELECT
           criterion.nama AS kriteria_nama_saat_ini,
           criterion.bobot AS bobot_saat_ini,
           score.kriteria_nama_snapshot,
           score.bobot_snapshot,
           score.skor,
           score.catatan
         FROM evaluasi_nilai score
         LEFT JOIN kriteria_evaluasi criterion ON criterion.id = score.kriteria_id
         WHERE score.evaluasi_id = ?
         ORDER BY COALESCE(score.kriteria_nama_snapshot, criterion.nama), score.kriteria_id`
      : `SELECT
           criterion.nama AS kriteria_nama_saat_ini,
           criterion.bobot AS bobot_saat_ini,
           NULL AS kriteria_nama_snapshot,
           NULL AS bobot_snapshot,
           score.skor,
           score.catatan
         FROM evaluasi_nilai score
         LEFT JOIN kriteria_evaluasi criterion ON criterion.id = score.kriteria_id
         WHERE score.evaluasi_id = ?
         ORDER BY criterion.nama, score.kriteria_id`;
    const [criteria] = await pool.execute(criteriaQuery, [evaluationId]);
    const snapshotAvailable = criteria.length > 0 && criteria.every((criterion) =>
      criterion.kriteria_nama_snapshot !== null &&
      criterion.kriteria_nama_snapshot !== undefined &&
      criterion.bobot_snapshot !== null &&
      criterion.bobot_snapshot !== undefined
    );
    return res.json({
      evaluation: evaluationRows[0],
      criteria,
      snapshotColumnsAvailable,
      snapshotAvailable
    });
  } catch (error) {
    console.error("Admin evaluation result detail error:", error);
    return res.status(500).json({ message: "Gagal memuat rincian hasil evaluasi." });
  }
});

app.get("/api/admin/tasks", requireAdmin, async (req, res) => {
  const page = req.query.page === undefined ? 1 : Number(req.query.page);
  const pageSize = req.query.pageSize === undefined ? 10 : Number(req.query.pageSize);
  const divisionId = parseNullableId(req.query.divisiId);
  const staffId = parseNullableId(req.query.staffId);
  const supervisorId = parseNullableId(req.query.supervisorId);
  const status = req.query.status === undefined ? "" : req.query.status;
  const search = req.query.search === undefined ? "" : req.query.search;
  const deadlineFrom = parseAdminTaskDate(req.query.deadlineFrom);
  const deadlineTo = parseAdminTaskDate(req.query.deadlineTo);
  const validStatuses = new Set([
    "belum_dimulai",
    "berjalan",
    "tertunda",
    "menunggu_evaluasi",
    "selesai",
    "dibatalkan"
  ]);
  if (!Number.isSafeInteger(page) || page < 1 ||
      ![10, 25, 50].includes(pageSize) ||
      Number.isNaN(divisionId) || Number.isNaN(staffId) ||
      Number.isNaN(supervisorId) ||
      (status && (typeof status !== "string" || !validStatuses.has(status))) ||
      typeof search !== "string" || search.length > 100 ||
      deadlineFrom === undefined || deadlineTo === undefined ||
      (deadlineFrom && deadlineTo && deadlineFrom > deadlineTo)) {
    return res.status(400).json({ message: "Filter pekerjaan tidak valid." });
  }

  try {
    const evaluatorColumnAvailable = await hasJobEvaluatorColumn();
    const manualRencanaExpression = await hasManualRencanaColumn()
      ? "COALESCE(NULLIF(rp.rencana, ''), rp.judul)"
      : "rp.judul";
    const joins = `FROM pekerjaan pk
      JOIN users staff ON staff.id = pk.penanggung_jawab_id
      JOIN users supervisor ON supervisor.id = pk.supervisor_id
      LEFT JOIN rencana_pekerjaan rp ON rp.id = pk.rencana_id
      LEFT JOIN users plan_owner ON plan_owner.id = rp.dibuat_oleh
      LEFT JOIN divisi d ON d.id = COALESCE(
        pk.divisi_id, staff.divisi_id, supervisor.divisi_id, plan_owner.divisi_id
      )
      ${evaluatorColumnAvailable
        ? "LEFT JOIN users evaluator ON evaluator.id = pk.evaluator_id"
        : "LEFT JOIN users evaluator ON 1 = 0"}
      LEFT JOIN jenis_pekerjaan jp ON jp.id = pk.jenis_id
      LEFT JOIN fungsi f ON f.id = pk.fungsi_id
      LEFT JOIN prioritas pri ON pri.id = pk.prioritas_id`;
    const where = [];
    const params = [];
    if (search.trim()) {
      where.push("(pk.kode LIKE ? OR pk.nama_pekerjaan LIKE ? OR staff.nama LIKE ?)");
      const searchTerm = `%${search.trim()}%`;
      params.push(searchTerm, searchTerm, searchTerm);
    }
    if (divisionId !== null) {
      where.push("COALESCE(pk.divisi_id, staff.divisi_id, supervisor.divisi_id, plan_owner.divisi_id) = ?");
      params.push(divisionId);
    }
    if (staffId !== null) {
      where.push("pk.penanggung_jawab_id = ?");
      params.push(staffId);
    }
    if (supervisorId !== null) {
      where.push("pk.supervisor_id = ?");
      params.push(supervisorId);
    }
    if (status) {
      where.push("pk.status = ?");
      params.push(status);
    }
    if (deadlineFrom) {
      where.push("pk.deadline >= ?");
      params.push(deadlineFrom);
    }
    if (deadlineTo) {
      where.push("pk.deadline <= ?");
      params.push(deadlineTo);
    }
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const [statsRows] = await pool.query(
      `SELECT
         COUNT(*) AS total,
         COALESCE(SUM(pk.status = 'belum_dimulai'), 0) AS belum_dimulai,
         COALESCE(SUM(pk.status = 'berjalan'), 0) AS sedang_berjalan,
         COALESCE(SUM(CASE WHEN ${evaluatorQueueCondition} THEN 1 ELSE 0 END), 0) AS menunggu_evaluasi
       FROM pekerjaan pk`
    );
    const [[countRow]] = await pool.execute(
      `SELECT COUNT(*) AS total ${joins} ${whereSql}`,
      params
    );
    const total = Number(countRow.total);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const currentPage = Math.min(page, totalPages);
    const offset = (currentPage - 1) * pageSize;
    const [rows] = await pool.execute(
      `SELECT
         pk.id,
         pk.kode,
         pk.nama_pekerjaan,
         pk.rencana_id,
         ${manualRencanaExpression} AS nama_rencana,
         DATE_FORMAT(pk.tgl_mulai, '%Y-%m-%d') AS tgl_mulai,
         DATE_FORMAT(pk.deadline, '%Y-%m-%d') AS deadline,
         pk.progres_terakhir,
         pk.progres_terverifikasi,
         pk.status,
         CASE
           WHEN pk.status NOT IN ('selesai', 'dibatalkan') AND pk.deadline < CURDATE()
           THEN 1 ELSE 0
         END AS terlambat,
         d.id AS divisi_id,
         d.nama AS divisi,
         staff.id AS staff_id,
         staff.nama AS staff_nama,
         supervisor.id AS supervisor_id,
         supervisor.nama AS supervisor_nama,
         ${evaluatorColumnAvailable ? "evaluator.id AS evaluator_id" : "NULL AS evaluator_id"},
         ${evaluatorColumnAvailable ? "evaluator.nama AS evaluator_nama" : "NULL AS evaluator_nama"}
       ${joins}
       ${whereSql}
       ORDER BY pk.deadline ASC, pk.updated_at DESC, pk.id DESC
       LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );
    const [divisionRows] = await pool.query(
      `SELECT DISTINCT d.id, d.nama
       FROM pekerjaan pk
       JOIN users staff ON staff.id = pk.penanggung_jawab_id
       JOIN users supervisor ON supervisor.id = pk.supervisor_id
       LEFT JOIN rencana_pekerjaan rp ON rp.id = pk.rencana_id
       LEFT JOIN users plan_owner ON plan_owner.id = rp.dibuat_oleh
       JOIN divisi d ON d.id = COALESCE(
         pk.divisi_id, staff.divisi_id, supervisor.divisi_id, plan_owner.divisi_id
       )
       ORDER BY d.nama`
    );
    const [staffRows] = await pool.query(
      `SELECT DISTINCT staff.id, staff.nama
       FROM pekerjaan pk
       JOIN users staff ON staff.id = pk.penanggung_jawab_id
       ORDER BY staff.nama`
    );
    const [supervisorRows] = await pool.query(
      `SELECT DISTINCT supervisor.id, supervisor.nama
       FROM pekerjaan pk
       JOIN users supervisor ON supervisor.id = pk.supervisor_id
       ORDER BY supervisor.nama`
    );
    const evaluatorRows = evaluatorColumnAvailable
      ? (await pool.query(
        `SELECT u.id, u.nama
         FROM users u
         JOIN roles r ON r.id = u.role_id
         WHERE r.kode = 'evaluator' AND u.aktif = 1
           AND u.deleted_at IS NULL
         ORDER BY u.nama`
      ))[0]
      : [];

    return res.json({
      stats: {
        total: Number(statsRows[0].total),
        belum_dimulai: Number(statsRows[0].belum_dimulai),
        sedang_berjalan: Number(statsRows[0].sedang_berjalan),
        menunggu_evaluasi: Number(statsRows[0].menunggu_evaluasi)
      },
      rows,
      total,
      pagination: { page: currentPage, pageSize, totalPages },
      filters: {
        divisions: divisionRows,
        staff: staffRows,
        supervisors: supervisorRows,
        evaluators: evaluatorRows
      }
    });
  } catch (error) {
    console.error("Admin task monitoring list error:", error);
    return res.status(500).json({ message: "Gagal memuat daftar pekerjaan." });
  }
});

app.put("/api/admin/tasks/:id/evaluator", requireAdmin, async (req, res) => {
  const taskId = Number(req.params.id);
  const evaluatorId = req.body?.evaluator_id === null ||
    req.body?.evaluator_id === "" ||
    req.body?.evaluator_id === undefined
    ? null
    : Number(req.body.evaluator_id);

  if (!Number.isSafeInteger(taskId) || taskId < 1) {
    return res.status(400).json({ message: "ID pekerjaan tidak valid." });
  }
  if (evaluatorId !== null &&
      (!Number.isSafeInteger(evaluatorId) || evaluatorId < 1)) {
    return res.status(400).json({ message: "Evaluator tidak valid." });
  }

  let connection;
  try {
    if (!(await hasJobEvaluatorColumn(pool))) {
      return res.status(503).json({
        message: "Migration penambahan evaluator_id pada tabel pekerjaan belum diterapkan."
      });
    }
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [tasks] = await connection.execute(
      `SELECT id, status, progres_terverifikasi
       FROM pekerjaan
       WHERE id = ?
       FOR UPDATE`,
      [taskId]
    );
    if (!tasks.length) {
      await connection.rollback();
      return res.status(404).json({ message: "Pekerjaan tidak ditemukan." });
    }

    const task = tasks[0];
    if (evaluatorId !== null) {
      if (task.status !== "menunggu_evaluasi" ||
          Number(task.progres_terverifikasi) !== 100) {
        await connection.rollback();
        return res.status(409).json({
          message: "Evaluator hanya dapat ditugaskan setelah progres 100% dan diverifikasi Supervisor."
        });
      }

      const [eligibleTasks] = await connection.execute(
        `SELECT pk.id
         FROM pekerjaan pk
         WHERE pk.id = ? AND ${evaluatorQueueCondition}
         FOR UPDATE`,
        [taskId]
      );
      if (!eligibleTasks.length) {
        await connection.rollback();
        return res.status(409).json({
          message: "Laporan progres akhir belum memiliki verifikasi Supervisor."
        });
      }

      const [evaluators] = await connection.execute(
        `SELECT u.id
         FROM users u
         JOIN roles r ON r.id = u.role_id
         WHERE u.id = ? AND r.kode = 'evaluator'
           AND u.aktif = 1 AND u.deleted_at IS NULL
         LIMIT 1
         FOR UPDATE`,
        [evaluatorId]
      );
      if (!evaluators.length) {
        await connection.rollback();
        return res.status(400).json({
          message: "Evaluator harus merupakan akun aktif dengan role Evaluator."
        });
      }
    }

    await connection.execute(
      "UPDATE pekerjaan SET evaluator_id = ? WHERE id = ?",
      [evaluatorId, taskId]
    );
    await connection.commit();

    const [assigned] = await pool.execute(
      `SELECT u.id, u.nama
       FROM users u
       WHERE u.id = ?
       LIMIT 1`,
      [evaluatorId]
    );
    return res.json({
      message: evaluatorId === null
        ? "Penugasan Evaluator berhasil dikosongkan."
        : "Penugasan Evaluator berhasil disimpan.",
      evaluator: evaluatorId === null ? null : (assigned[0] || null)
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Admin evaluator assignment error:", error);
    return res.status(500).json({
      message: "Gagal menyimpan penugasan Evaluator."
    });
  } finally {
    if (connection) connection.release();
  }
});

app.get("/api/admin/tasks/:id/detail", requireAdmin, async (req, res) => {
  const taskId = Number(req.params.id);
  if (!Number.isSafeInteger(taskId) || taskId < 1) {
    return res.status(400).json({ message: "ID pekerjaan tidak valid." });
  }

  try {
    const evaluatorColumnAvailable = await hasJobEvaluatorColumn();
    const manualRencanaExpression = await hasManualRencanaColumn()
      ? "COALESCE(NULLIF(rp.rencana, ''), rp.judul)"
      : "rp.judul";
    const [taskRows] = await pool.execute(
      `SELECT
         pk.id,
         pk.kode,
         pk.nama_pekerjaan,
         pk.rencana_id,
         ${manualRencanaExpression} AS nama_rencana,
         pk.deskripsi,
         COALESCE(NULLIF(pk.dasar_permintaan, ''), NULLIF(rp.dasar_permintaan, '')) AS dasar_permintaan,
         pk.nomor_dokumen,
         DATE_FORMAT(pk.tgl_mulai, '%Y-%m-%d') AS tgl_mulai,
         DATE_FORMAT(pk.deadline, '%Y-%m-%d') AS deadline,
         DATE_FORMAT(pk.tgl_selesai_aktual, '%Y-%m-%d') AS tgl_selesai_aktual,
         pk.progres_terakhir,
         pk.progres_terverifikasi,
         pk.status,
         pk.alasan_batal,
         pk.created_at,
         pk.updated_at,
         CASE WHEN ${evaluatorQueueCondition} THEN 1 ELSE 0 END AS evaluasi_menunggu,
         d.nama AS divisi,
         staff.nama AS staff_nama,
         supervisor.nama AS supervisor_nama,
         ${evaluatorColumnAvailable ? "evaluator.id AS evaluator_id" : "NULL AS evaluator_id"},
         ${evaluatorColumnAvailable ? "evaluator.nama AS evaluator_nama" : "NULL AS evaluator_nama"},
         jp.nama AS jenis_pekerjaan,
         f.nama AS fungsi,
         pri.nama AS prioritas
       FROM pekerjaan pk
       JOIN users staff ON staff.id = pk.penanggung_jawab_id
       JOIN users supervisor ON supervisor.id = pk.supervisor_id
       LEFT JOIN rencana_pekerjaan rp ON rp.id = pk.rencana_id
       LEFT JOIN users plan_owner ON plan_owner.id = rp.dibuat_oleh
       LEFT JOIN divisi d ON d.id = COALESCE(
         pk.divisi_id, staff.divisi_id, supervisor.divisi_id, plan_owner.divisi_id
       )
       ${evaluatorColumnAvailable
         ? "LEFT JOIN users evaluator ON evaluator.id = pk.evaluator_id"
         : "LEFT JOIN users evaluator ON 1 = 0"}
       LEFT JOIN jenis_pekerjaan jp ON jp.id = pk.jenis_id
       LEFT JOIN fungsi f ON f.id = pk.fungsi_id
       LEFT JOIN prioritas pri ON pri.id = pk.prioritas_id
       WHERE pk.id = ?
       LIMIT 1`,
      [taskId]
    );
    if (!taskRows.length) {
      return res.status(404).json({ message: "Pekerjaan tidak ditemukan." });
    }

    const [progressHistory] = await pool.execute(
      `SELECT
         pl.id,
         DATE_FORMAT(pl.tanggal_update, '%Y-%m-%d') AS tanggal_update,
         pl.nilai_progres,
         pl.catatan,
         pl.status_verifikasi,
         pl.catatan_verifikasi,
         pl.tgl_verifikasi,
         pl.created_at,
         staff.nama AS staff_nama,
         verifier.nama AS diverifikasi_oleh
       FROM progres_log pl
       LEFT JOIN users staff ON staff.id = pl.diperbarui_oleh
       LEFT JOIN users verifier ON verifier.id = pl.diverifikasi_oleh
       WHERE pl.pekerjaan_id = ?
       ORDER BY pl.created_at DESC, pl.id DESC`,
      [taskId]
    );
    const [attachments] = await pool.execute(
      `SELECT id, progres_log_id, nama_file, mime_type, ukuran_byte, keterangan, created_at
       FROM lampiran
       WHERE pekerjaan_id = ?
       ORDER BY created_at DESC, id DESC`,
      [taskId]
    );
    const attachmentsByProgress = new Map();
    const generalAttachments = [];
    for (const attachment of attachments) {
      if (attachment.progres_log_id === null) {
        generalAttachments.push(attachment);
        continue;
      }
      const progressId = Number(attachment.progres_log_id);
      const items = attachmentsByProgress.get(progressId) || [];
      items.push(attachment);
      attachmentsByProgress.set(progressId, items);
    }
    const progressHistoryWithAttachments = progressHistory.map((progress) => ({
      ...progress,
      attachments: attachmentsByProgress.get(Number(progress.id)) || []
    }));
    const [statusHistory] = await pool.execute(
      `SELECT
         log.id,
         log.status_lama,
         log.status_baru,
         log.alasan,
         log.created_at,
         actor.nama AS diubah_oleh
       FROM pekerjaan_status_log log
       LEFT JOIN users actor ON actor.id = log.diubah_oleh
       WHERE log.pekerjaan_id = ?
       ORDER BY log.created_at DESC, log.id DESC`,
      [taskId]
    );
    const [evaluationRows] = await pool.execute(
      `SELECT
         evaluation.id,
         evaluation.evaluasi_ke,
         evaluation.skor_akhir,
         DATE_FORMAT(evaluation.tgl_evaluasi, '%Y-%m-%d') AS tgl_evaluasi,
         evaluation.catatan,
         evaluation.rekomendasi,
         evaluator.nama AS evaluator_nama,
         criterion.id AS kriteria_id,
         criterion.nama AS kriteria_nama,
         criterion.bobot,
         evaluation_score.skor,
         evaluation_score.catatan AS catatan_kriteria
       FROM evaluasi_pekerjaan evaluation
       LEFT JOIN users evaluator ON evaluator.id = evaluation.evaluator_id
       LEFT JOIN evaluasi_nilai evaluation_score ON evaluation_score.evaluasi_id = evaluation.id
       LEFT JOIN kriteria_evaluasi criterion ON criterion.id = evaluation_score.kriteria_id
       WHERE evaluation.pekerjaan_id = ?
       ORDER BY evaluation.evaluasi_ke DESC, evaluation.id DESC, criterion.nama`,
      [taskId]
    );
    const evaluationsById = new Map();
    for (const row of evaluationRows) {
      const evaluationId = Number(row.id);
      let evaluation = evaluationsById.get(evaluationId);
      if (!evaluation) {
        evaluation = {
          id: row.id,
          evaluasi_ke: row.evaluasi_ke,
          skor_akhir: row.skor_akhir,
          tgl_evaluasi: row.tgl_evaluasi,
          catatan: row.catatan,
          rekomendasi: row.rekomendasi,
          evaluator_nama: row.evaluator_nama,
          criteria: []
        };
        evaluationsById.set(evaluationId, evaluation);
      }
      if (row.kriteria_id !== null) {
        evaluation.criteria.push({
          id: row.kriteria_id,
          nama: row.kriteria_nama,
          bobot: row.bobot,
          skor: row.skor,
          catatan: row.catatan_kriteria
        });
      }
    }

    return res.json({
      task: taskRows[0],
      progressHistory: progressHistoryWithAttachments,
      generalAttachments,
      statusHistory,
      evaluations: Array.from(evaluationsById.values())
    });
  } catch (error) {
    console.error("Admin task monitoring detail error:", error);
    return res.status(500).json({ message: "Gagal memuat detail pekerjaan." });
  }
});

app.get("/api/admin/task-attachments/:id", requireAdmin, async (req, res) => {
  const attachmentId = Number(req.params.id);
  if (!Number.isSafeInteger(attachmentId) || attachmentId < 1) {
    return res.status(400).json({ message: "ID lampiran tidak valid." });
  }

  try {
    const [attachments] = await pool.execute(
      `SELECT path_file, nama_file
       FROM lampiran
       WHERE id = ?
       LIMIT 1`,
      [attachmentId]
    );
    if (!attachments.length) {
      return res.status(404).json({ message: "Lampiran tidak ditemukan." });
    }

    const filePath = path.resolve(backendDirectory, attachments[0].path_file);
    if (!filePath.startsWith(`${progressUploadDirectory}${path.sep}`)) {
      return res.status(404).json({ message: "Lampiran tidak ditemukan." });
    }
    await fs.access(filePath);
    return res.download(filePath, attachments[0].nama_file);
  } catch (error) {
    if (error.code === "ENOENT") {
      return res.status(404).json({ message: "File lampiran tidak ditemukan." });
    }
    console.error("Admin task attachment error:", error);
    return res.status(500).json({ message: "Gagal mengambil file lampiran." });
  }
});

app.get("/api/admin/progress", requireAdmin, async (req, res) => {
  const page = req.query.page === undefined ? 1 : Number(req.query.page);
  const pageSize = req.query.pageSize === undefined ? 10 : Number(req.query.pageSize);
  const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 100) : "";
  const status = typeof req.query.status === "string" ? req.query.status : "";
  const divisionId = parseNullableId(req.query.divisiId);
  const dateFrom = parseAdminTaskDate(req.query.dateFrom);
  const dateTo = parseAdminTaskDate(req.query.dateTo);
  const progressFrom = req.query.progressFrom === undefined || req.query.progressFrom === ""
    ? null
    : Number(req.query.progressFrom);
  const progressTo = req.query.progressTo === undefined || req.query.progressTo === ""
    ? null
    : Number(req.query.progressTo);

  const validStatuses = new Set(["menunggu", "disetujui", "dikembalikan"]);
  if (!Number.isSafeInteger(page) || page < 1 ||
      ![10, 25, 50].includes(pageSize) ||
      (status && !validStatuses.has(status)) ||
      Number.isNaN(divisionId) ||
      dateFrom === undefined || dateTo === undefined ||
      (dateFrom && dateTo && dateFrom > dateTo) ||
      (progressFrom !== null && (!Number.isFinite(progressFrom) || progressFrom < 0 || progressFrom > 100)) ||
      (progressTo !== null && (!Number.isFinite(progressTo) || progressTo < 0 || progressTo > 100)) ||
      (progressFrom !== null && progressTo !== null && progressFrom > progressTo)) {
    return res.status(400).json({ message: "Filter progres tidak valid." });
  }

  try {
    const baseJoins = `FROM progres_log pl
      JOIN pekerjaan pk ON pk.id = pl.pekerjaan_id
      JOIN users staff ON staff.id = pl.diperbarui_oleh
      JOIN roles staff_role ON staff_role.id = staff.role_id
      LEFT JOIN users supervisor ON supervisor.id = pk.supervisor_id
      LEFT JOIN users verifier ON verifier.id = pl.diverifikasi_oleh
      LEFT JOIN divisi d ON d.id = COALESCE(pk.divisi_id, staff.divisi_id, supervisor.divisi_id)`;
    const where = ["staff_role.kode = 'staff'"];
    const params = [];

    if (search) {
      where.push(`(
        pk.nama_pekerjaan LIKE ? OR pk.kode LIKE ? OR staff.nama LIKE ? OR supervisor.nama LIKE ?
      )`);
      const term = `%${search}%`;
      params.push(term, term, term, term);
    }
    if (status) {
      where.push("pl.status_verifikasi = ?");
      params.push(status);
    }
    if (divisionId !== null) {
      where.push("COALESCE(pk.divisi_id, staff.divisi_id, supervisor.divisi_id) = ?");
      params.push(divisionId);
    }
    if (dateFrom) {
      where.push("pl.tanggal_update >= ?");
      params.push(dateFrom);
    }
    if (dateTo) {
      where.push("pl.tanggal_update <= ?");
      params.push(dateTo);
    }
    if (progressFrom !== null) {
      where.push("pl.nilai_progres >= ?");
      params.push(progressFrom);
    }
    if (progressTo !== null) {
      where.push("pl.nilai_progres <= ?");
      params.push(progressTo);
    }

    const whereSql = `WHERE ${where.join(" AND ")}`;
    const [[countRow]] = await pool.execute(
      `SELECT COUNT(*) AS total ${baseJoins} ${whereSql}`,
      params
    );
    const total = Number(countRow.total);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const currentPage = Math.min(page, totalPages);
    const offset = (currentPage - 1) * pageSize;

    const [rows] = await pool.execute(
      `SELECT
         pl.id,
         pl.pekerjaan_id,
         pk.kode AS kode_pekerjaan,
         pk.nama_pekerjaan,
         pk.status AS status_pekerjaan,
         staff.id AS staff_id,
         staff.nama AS staff_nama,
         supervisor.id AS supervisor_id,
         supervisor.nama AS supervisor_nama,
         COALESCE(d.id, 0) AS divisi_id,
         d.nama AS divisi_nama,
         DATE_FORMAT(pl.tanggal_update, '%Y-%m-%d') AS tanggal_laporan,
         pl.nilai_progres,
         pl.status_verifikasi,
         verifier.nama AS diverifikasi_oleh,
         pl.tgl_verifikasi,
         (
           SELECT COUNT(*)
           FROM lampiran la
           WHERE la.progres_log_id = pl.id
         ) AS jumlah_lampiran
       ${baseJoins}
       ${whereSql}
       ORDER BY pl.tanggal_update DESC, pl.created_at DESC, pl.id DESC
       LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );

    const [statsRows] = await pool.query(
      `SELECT
         COUNT(*) AS total,
         COALESCE(SUM(pl.status_verifikasi = 'menunggu'), 0) AS menunggu,
         COALESCE(SUM(pl.status_verifikasi = 'disetujui'), 0) AS disetujui,
         COALESCE(SUM(pl.status_verifikasi = 'dikembalikan'), 0) AS dikembalikan
       FROM progres_log pl
       JOIN users sender ON sender.id = pl.diperbarui_oleh
       JOIN roles sender_role ON sender_role.id = sender.role_id
       WHERE sender_role.kode = 'staff'`
    );
    const [divisionRows] = await pool.query(
      `SELECT DISTINCT d.id, d.nama
       FROM progres_log pl
       JOIN pekerjaan pk ON pk.id = pl.pekerjaan_id
       JOIN users sender ON sender.id = pl.diperbarui_oleh
       JOIN roles sender_role ON sender_role.id = sender.role_id
       LEFT JOIN users supervisor ON supervisor.id = pk.supervisor_id
       JOIN divisi d ON d.id = COALESCE(pk.divisi_id, sender.divisi_id, supervisor.divisi_id)
       WHERE sender_role.kode = 'staff'
       ORDER BY d.nama`
    );

    return res.json({
      rows,
      total,
      stats: {
        total: Number(statsRows[0].total),
        menunggu: Number(statsRows[0].menunggu),
        disetujui: Number(statsRows[0].disetujui),
        dikembalikan: Number(statsRows[0].dikembalikan)
      },
      pagination: { page: currentPage, pageSize, totalPages },
      divisions: divisionRows
    });
  } catch (error) {
    console.error("Admin progress list error:", error);
    return res.status(500).json({ message: "Gagal memuat laporan progres." });
  }
});

app.get("/api/admin/progress/:id/detail", requireAdmin, async (req, res) => {
  const progressId = Number(req.params.id);
  if (!Number.isSafeInteger(progressId) || progressId < 1) {
    return res.status(400).json({ message: "ID laporan progres tidak valid." });
  }

  try {
    const manualPlanName = await hasManualRencanaColumn()
      ? "rp.rencana"
      : "NULL";
    const [progressRows] = await pool.execute(
      `SELECT
         pl.id,
         pl.pekerjaan_id,
         pl.nilai_progres,
         DATE_FORMAT(pl.tanggal_update, '%Y-%m-%d') AS tanggal_laporan,
         pl.catatan,
         pl.status_verifikasi,
         pl.catatan_verifikasi,
         pl.created_at AS waktu_pengiriman,
         pl.tgl_verifikasi,
         staff.id AS staff_id,
         staff.nama AS staff_nama,
         verifier.id AS verifier_id,
         verifier.nama AS diverifikasi_oleh,
         pk.kode AS kode_pekerjaan,
         pk.nama_pekerjaan,
         pk.status AS status_pekerjaan,
         DATE_FORMAT(pk.tgl_mulai, '%Y-%m-%d') AS tgl_mulai,
         DATE_FORMAT(pk.deadline, '%Y-%m-%d') AS deadline,
         pk.progres_terakhir,
         pk.progres_terverifikasi,
         pk.created_at AS pekerjaan_dibuat,
         supervisor.nama AS supervisor_nama,
         d.nama AS divisi_nama,
         COALESCE(${manualPlanName}, rp.judul) AS nama_rencana
       FROM progres_log pl
       JOIN pekerjaan pk ON pk.id = pl.pekerjaan_id
       JOIN users staff ON staff.id = pl.diperbarui_oleh
       JOIN roles staff_role ON staff_role.id = staff.role_id
       LEFT JOIN users supervisor ON supervisor.id = pk.supervisor_id
       LEFT JOIN users verifier ON verifier.id = pl.diverifikasi_oleh
       LEFT JOIN divisi d ON d.id = COALESCE(pk.divisi_id, staff.divisi_id, supervisor.divisi_id)
       LEFT JOIN rencana_pekerjaan rp ON rp.id = pk.rencana_id
       WHERE pl.id = ?
         AND staff_role.kode = 'staff'
       LIMIT 1`,
      [progressId]
    );
    if (!progressRows.length) {
      return res.status(404).json({ message: "Laporan progres tidak ditemukan." });
    }

    const taskId = Number(progressRows[0].pekerjaan_id);
    const [attachments] = await pool.execute(
      `SELECT
         la.id,
         la.nama_file,
         la.mime_type,
         la.ukuran_byte,
         la.keterangan,
         la.created_at,
         uploader.nama AS diunggah_oleh
       FROM lampiran la
       LEFT JOIN users uploader ON uploader.id = la.diunggah_oleh
       WHERE la.progres_log_id = ?
       ORDER BY la.created_at DESC, la.id DESC`,
      [progressId]
    );
    const [history] = await pool.execute(
      `SELECT
         pl.id,
         DATE_FORMAT(pl.tanggal_update, '%Y-%m-%d') AS tanggal_laporan,
         pl.nilai_progres,
         pl.catatan,
         pl.status_verifikasi,
         pl.catatan_verifikasi,
         pl.created_at,
         pl.tgl_verifikasi,
         sender.nama AS staff_nama,
         verifier.nama AS diverifikasi_oleh
       FROM progres_log pl
       JOIN users sender ON sender.id = pl.diperbarui_oleh
       LEFT JOIN users verifier ON verifier.id = pl.diverifikasi_oleh
       WHERE pl.pekerjaan_id = ?
       ORDER BY pl.created_at DESC, pl.id DESC`,
      [taskId]
    );
    const [statusHistory] = await pool.execute(
      `SELECT
         sl.id,
         sl.status_lama,
         sl.status_baru,
         sl.alasan,
         sl.created_at,
         actor.nama AS diubah_oleh
       FROM pekerjaan_status_log sl
       LEFT JOIN users actor ON actor.id = sl.diubah_oleh
       WHERE sl.pekerjaan_id = ?
       ORDER BY sl.created_at ASC, sl.id ASC`,
      [taskId]
    );

    return res.json({
      progress: progressRows[0],
      attachments,
      history,
      statusHistory
    });
  } catch (error) {
    console.error("Admin progress detail error:", error);
    return res.status(500).json({ message: "Gagal memuat detail laporan progres." });
  }
});

app.get("/api/admin/progress-attachments/:id", requireAdmin, async (req, res) => {
  const attachmentId = Number(req.params.id);
  if (!Number.isSafeInteger(attachmentId) || attachmentId < 1) {
    return res.status(400).json({ message: "ID lampiran tidak valid." });
  }

  try {
    const [attachments] = await pool.execute(
      `SELECT la.path_file, la.nama_file
       FROM lampiran la
       WHERE la.id = ? AND la.progres_log_id IS NOT NULL
       LIMIT 1`,
      [attachmentId]
    );
    if (!attachments.length) {
      return res.status(404).json({ message: "Lampiran progres tidak ditemukan." });
    }

    const filePath = path.resolve(backendDirectory, attachments[0].path_file);
    if (!filePath.startsWith(`${progressUploadDirectory}${path.sep}`)) {
      return res.status(404).json({ message: "Lampiran progres tidak ditemukan." });
    }
    await fs.access(filePath);
    return res.download(filePath, attachments[0].nama_file);
  } catch (error) {
    if (error.code === "ENOENT") {
      return res.status(404).json({ message: "File lampiran tidak ditemukan." });
    }
    console.error("Admin progress attachment error:", error);
    return res.status(500).json({ message: "Gagal mengambil lampiran progres." });
  }
});

app.get("/api/evaluator/queue", requireEvaluator, async (req, res) => {
  const page = Number(req.query.page ?? 1);
  const pageSize = Number(req.query.pageSize ?? 10);
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const status = typeof req.query.status === "string" ? req.query.status : "all";
  const allowedPageSizes = [10, 25, 50];
  if (!Number.isSafeInteger(page) || page < 1 ||
      !allowedPageSizes.includes(pageSize) ||
      search.length > 100 ||
      !["all", "waiting"].includes(status)) {
    return res.status(400).json({ message: "Parameter antrean evaluasi tidak valid." });
  }

  const filters = [`${evaluatorQueueCondition}`, "pk.evaluator_id = ?"];
  const params = [req.evaluatorUserId];
  if (search) {
    const escapedSearch = search.replace(/[\\%_]/g, "\\$&");
    filters.push("(pk.kode LIKE ? OR pk.nama_pekerjaan LIKE ? OR staff.nama LIKE ?)");
    params.push(`%${escapedSearch}%`, `%${escapedSearch}%`, `%${escapedSearch}%`);
  }
  if (status === "waiting") {
    filters.push("pk.status = 'menunggu_evaluasi'");
  }

  const whereSql = filters.join(" AND ");
  const offset = (page - 1) * pageSize;
  if (!Number.isSafeInteger(offset)) {
    return res.status(400).json({ message: "Nomor halaman antrean terlalu besar." });
  }

  try {
    await backfillEvaluationAssignments();
    const [[countRow]] = await pool.execute(
      `SELECT COUNT(*) AS total
       FROM pekerjaan pk
       JOIN users staff ON staff.id = pk.penanggung_jawab_id
       WHERE ${whereSql}`,
      params
    );
    const total = Number(countRow.total) || 0;
    const [queue] = await pool.execute(
      `SELECT
         pk.id,
         pk.kode,
         pk.nama_pekerjaan,
         pk.deadline,
         pk.status,
         'menunggu' AS status_evaluasi,
         NULL AS deadline_evaluasi,
         COALESCE(
           (
             SELECT MAX(status_log.created_at)
             FROM pekerjaan_status_log status_log
             WHERE status_log.pekerjaan_id = pk.id
               AND status_log.status_baru = 'menunggu_evaluasi'
           ),
           pk.updated_at
         ) AS tanggal_masuk,
         staff.nama AS staff_nama
       FROM pekerjaan pk
       JOIN users staff ON staff.id = pk.penanggung_jawab_id
       WHERE ${whereSql}
       ORDER BY tanggal_masuk ASC, pk.id ASC
       LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );
    return res.json({
      queue,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    });
  } catch (error) {
    console.error("Evaluator queue error:", error);
    return res.status(500).json({ message: "Gagal memuat antrean evaluasi." });
  }
});

app.get("/api/evaluator/tasks/:id/detail", requireEvaluator, async (req, res) => {
  const taskId = Number(req.params.id);
  if (!Number.isSafeInteger(taskId) || taskId < 1) {
    return res.status(400).json({ message: "ID pekerjaan tidak valid." });
  }

  try {
    const [tasks] = await pool.execute(
      `SELECT
         pk.id,
         pk.kode,
         pk.nama_pekerjaan,
         pk.deskripsi,
         pk.tgl_mulai,
         pk.deadline,
         pk.progres_terverifikasi,
         pk.status,
         p.nama AS prioritas,
         d.nama AS divisi,
         jp.nama AS jenis_pekerjaan,
         staff.nama AS staff_nama,
         supervisor.nama AS supervisor_nama
       FROM pekerjaan pk
       JOIN prioritas p ON p.id = pk.prioritas_id
       LEFT JOIN divisi d ON d.id = pk.divisi_id
       LEFT JOIN jenis_pekerjaan jp ON jp.id = pk.jenis_id
       JOIN users staff ON staff.id = pk.penanggung_jawab_id
       JOIN users supervisor ON supervisor.id = pk.supervisor_id
       WHERE pk.id = ?
         AND pk.evaluator_id = ?
         AND ${evaluatorQueueCondition}
       LIMIT 1`,
      [taskId, req.evaluatorUserId]
    );
    if (!tasks.length) {
      return res.status(404).json({ message: "Pekerjaan tidak ditemukan dalam antrean evaluasi Anda." });
    }

    const [progressRows] = await pool.execute(
      `SELECT
         pl.id,
         pl.tanggal_update,
         pl.nilai_progres,
         pl.catatan,
         pl.tgl_verifikasi,
         pl.catatan_verifikasi,
         verifier.nama AS supervisor_verifikator
       FROM progres_log pl
       LEFT JOIN users verifier ON verifier.id = pl.diverifikasi_oleh
       WHERE pl.pekerjaan_id = ?
         AND pl.id = (
           SELECT MAX(latest_report.id)
           FROM progres_log latest_report
           WHERE latest_report.pekerjaan_id = pl.pekerjaan_id
         )
       LIMIT 1`,
      [taskId]
    );
    const [criteria] = await pool.execute(
      `SELECT id, nama, deskripsi, bobot
       FROM kriteria_evaluasi
       WHERE aktif = 1
       ORDER BY nama, id`
    );
    return res.json({
      task: tasks[0],
      finalProgress: progressRows[0] || null,
      criteria,
    });
  } catch (error) {
    console.error("Evaluator task detail error:", error);
    return res.status(500).json({ message: "Gagal memuat detail pekerjaan evaluasi." });
  }
});

app.post("/api/evaluator/tasks/:id/evaluations", requireEvaluator, async (req, res) => {
  const taskId = Number(req.params.id);
  const scores = req.body?.scores;
  const note = typeof req.body?.catatan === "string" ? req.body.catatan.trim() : "";
  const recommendation = typeof req.body?.rekomendasi === "string"
    ? req.body.rekomendasi.trim()
    : "";
  if (!Number.isSafeInteger(taskId) || taskId < 1) {
    return res.status(400).json({ message: "ID pekerjaan tidak valid." });
  }
  if (!Array.isArray(scores) || note.length > 5000 || recommendation.length > 5000) {
    return res.status(400).json({ message: "Data penilaian tidak valid." });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [tasks] = await connection.execute(
      `SELECT pk.id
       FROM pekerjaan pk
       WHERE pk.id = ?
         AND pk.evaluator_id = ?
         AND ${evaluatorQueueCondition}
       FOR UPDATE`,
      [taskId, req.evaluatorUserId]
    );
    if (!tasks.length) {
      await connection.rollback();
      return res.status(404).json({ message: "Pekerjaan tidak ditemukan dalam antrean evaluasi Anda." });
    }

    const [criteria] = await connection.execute(
      `SELECT id, nama, bobot
       FROM kriteria_evaluasi
       WHERE aktif = 1
       ORDER BY id
       FOR UPDATE`
    );
    const totalWeight = Number(criteria
      .reduce((sum, criterion) => sum + Number(criterion.bobot), 0)
      .toFixed(2));
    if (!criteria.length || totalWeight !== 100) {
      await connection.rollback();
      return res.status(409).json({
        message: "Kriteria evaluasi aktif belum tersedia atau total bobotnya belum 100%.",
      });
    }

    const scoreByCriterion = new Map();
    for (const score of scores) {
      const criterionId = Number(score?.kriteria_id);
      const value = score?.skor;
      const criterionName = score?.nama;
      const criterionWeight = score?.bobot;
      const comment = typeof score?.catatan === "string" ? score.catatan.trim() : "";
      if (!Number.isSafeInteger(criterionId) ||
          typeof value !== "number" ||
          !Number.isFinite(value) ||
          value < 0 ||
          value > 100 ||
          Math.abs(value * 100 - Math.round(value * 100)) > 0.0000001 ||
          typeof criterionName !== "string" ||
          typeof criterionWeight !== "number" ||
          !Number.isFinite(criterionWeight) ||
          comment.length > 255 ||
          scoreByCriterion.has(criterionId)) {
        await connection.rollback();
        return res.status(400).json({ message: "Nilai atau catatan kriteria tidak valid." });
      }
      scoreByCriterion.set(criterionId, {
        value,
        comment,
        name: criterionName,
        weight: criterionWeight,
      });
    }
    if (scoreByCriterion.size !== criteria.length ||
        criteria.some((criterion) => !scoreByCriterion.has(Number(criterion.id)))) {
      await connection.rollback();
      return res.status(400).json({ message: "Nilai untuk seluruh kriteria aktif wajib diisi." });
    }
    if (criteria.some((criterion) => {
      const submittedCriterion = scoreByCriterion.get(Number(criterion.id));
      return submittedCriterion.name !== criterion.nama ||
        submittedCriterion.weight !== Number(criterion.bobot);
    })) {
      await connection.rollback();
      return res.status(409).json({
        message: "Kriteria evaluasi berubah. Muat ulang detail pekerjaan sebelum mengirim penilaian.",
      });
    }

    const snapshotColumnsAvailable = await hasEvaluationScoreSnapshotColumns(connection);
    const finalScore = Math.round(criteria.reduce((sum, criterion) => {
      const score = scoreByCriterion.get(Number(criterion.id));
      return sum + score.value * Number(criterion.bobot) / 100;
    }, 0) * 100) / 100;
    const [evaluationResult] = await connection.execute(
      `INSERT INTO evaluasi_pekerjaan
         (pekerjaan_id, evaluasi_ke, evaluator_id, skor_akhir, catatan, rekomendasi, tgl_evaluasi)
       VALUES (?, 1, ?, ?, ?, ?, CURDATE())`,
      [
        taskId,
        req.evaluatorUserId,
        finalScore,
        note || null,
        recommendation || null,
      ]
    );
    for (const criterion of criteria) {
      const score = scoreByCriterion.get(Number(criterion.id));
      if (snapshotColumnsAvailable) {
        await connection.execute(
          `INSERT INTO evaluasi_nilai
             (evaluasi_id, kriteria_id, kriteria_nama_snapshot, bobot_snapshot, skor, catatan)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            evaluationResult.insertId,
            criterion.id,
            criterion.nama,
            criterion.bobot,
            score.value,
            score.comment || null
          ]
        );
      } else {
        await connection.execute(
          `INSERT INTO evaluasi_nilai (evaluasi_id, kriteria_id, skor, catatan)
           VALUES (?, ?, ?, ?)`,
          [evaluationResult.insertId, criterion.id, score.value, score.comment || null]
        );
      }
    }
    const [statusUpdate] = await connection.execute(
      `UPDATE pekerjaan
       SET status = 'selesai',
           tgl_selesai_aktual = COALESCE(tgl_selesai_aktual, CURDATE())
       WHERE id = ? AND status = 'menunggu_evaluasi'`,
      [taskId]
    );
    if (statusUpdate.affectedRows !== 1) {
      await connection.rollback();
      return res.status(409).json({
        message: "Status pekerjaan berubah. Muat ulang antrean sebelum mencoba lagi.",
      });
    }
    await connection.execute(
      `INSERT INTO pekerjaan_status_log
         (pekerjaan_id, status_lama, status_baru, diubah_oleh, alasan)
       VALUES (?, 'menunggu_evaluasi', 'selesai', ?, 'Evaluasi pekerjaan selesai.')`,
      [taskId, req.evaluatorUserId]
    );
    await connection.commit();
    return res.status(201).json({
      message: "Hasil evaluasi berhasil dikirim.",
      evaluation_id: evaluationResult.insertId,
      skor_akhir: finalScore,
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Evaluator submit evaluation error:", error);
    return res.status(error.code === "ER_DUP_ENTRY" ? 409 : 500).json({
      message: error.code === "ER_DUP_ENTRY"
        ? "Hasil evaluasi untuk pekerjaan ini sudah tersimpan."
        : "Gagal menyimpan hasil evaluasi.",
    });
  } finally {
    if (connection) connection.release();
  }
});

app.get("/api/evaluator/history", requireEvaluator, async (req, res) => {
  const page = req.query.page === undefined ? 1 : Number(req.query.page);
  const pageSize = req.query.pageSize === undefined ? 10 : Number(req.query.pageSize);
  const search = req.query.search === undefined ? "" : req.query.search;
  const status = req.query.status === undefined ? "all" : req.query.status;
  const staffId = parseNullableId(req.query.staffId);
  const dateFrom = parseAdminTaskDate(req.query.dateFrom);
  const dateTo = parseAdminTaskDate(req.query.dateTo);
  const allowedPageSizes = [10, 25, 50];
  if (!Number.isSafeInteger(page) || page < 1 ||
      !allowedPageSizes.includes(pageSize) ||
      typeof search !== "string" || search.length > 100 ||
      !["all", "selesai"].includes(status) ||
      Number.isNaN(staffId) ||
      dateFrom === undefined || dateTo === undefined ||
      (dateFrom && dateTo && dateFrom > dateTo)) {
    return res.status(400).json({ message: "Filter riwayat evaluasi tidak valid." });
  }
  const offset = (page - 1) * pageSize;
  if (!Number.isSafeInteger(offset)) {
    return res.status(400).json({ message: "Nomor halaman riwayat terlalu besar." });
  }

  const where = ["ep.evaluator_id = ?"];
  const params = [req.evaluatorUserId];
  const searchTerm = search.trim()
    ? `%${search.trim().replace(/[\\%_]/g, "\\$&")}%`
    : "";
  if (searchTerm) {
    where.push("(pk.kode LIKE ? OR pk.nama_pekerjaan LIKE ?)");
    params.push(searchTerm, searchTerm);
  }
  if (staffId !== null) {
    where.push("pk.penanggung_jawab_id = ?");
    params.push(staffId);
  }
  if (dateFrom) {
    where.push("ep.tgl_evaluasi >= ?");
    params.push(dateFrom);
  }
  if (dateTo) {
    where.push("ep.tgl_evaluasi <= ?");
    params.push(dateTo);
  }
  if (status === "selesai") {
    where.push("ep.skor_akhir IS NOT NULL");
  }

  const joins = `FROM evaluasi_pekerjaan ep
    JOIN pekerjaan pk ON pk.id = ep.pekerjaan_id
    JOIN users staff ON staff.id = pk.penanggung_jawab_id`;
  const whereSql = `WHERE ${where.join(" AND ")}`;
  try {
    const [[summaryRow]] = await pool.execute(
      `SELECT
         COUNT(*) AS total_evaluasi,
         COALESCE(SUM(ep.skor_akhir IS NOT NULL), 0) AS evaluasi_selesai,
         COALESCE(ROUND(AVG(ep.skor_akhir), 2), 0) AS rata_rata_nilai,
         COALESCE(SUM(NULLIF(TRIM(ep.rekomendasi), '') IS NOT NULL), 0) AS rekomendasi_perbaikan
       FROM evaluasi_pekerjaan ep
       WHERE ep.evaluator_id = ?`,
      [req.evaluatorUserId]
    );
    const [[countRow]] = await pool.execute(
      `SELECT COUNT(*) AS total ${joins} ${whereSql}`,
      params
    );
    const total = Number(countRow.total);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const currentPage = Math.min(page, totalPages);
    const currentOffset = (currentPage - 1) * pageSize;
    const [rows] = await pool.execute(
      `SELECT
         ep.id,
         pk.kode AS kode_pekerjaan,
         pk.nama_pekerjaan,
         staff.nama AS staff_nama,
         DATE_FORMAT(ep.tgl_evaluasi, '%Y-%m-%d') AS tgl_evaluasi,
         ep.skor_akhir,
         'selesai' AS status
       ${joins}
       ${whereSql}
       ORDER BY ep.tgl_evaluasi DESC, ep.id DESC
       LIMIT ? OFFSET ?`,
      [...params, pageSize, currentOffset]
    );
    const [staffFilters] = await pool.execute(
      `SELECT DISTINCT staff.id, staff.nama
       FROM evaluasi_pekerjaan ep
       JOIN pekerjaan pk ON pk.id = ep.pekerjaan_id
       JOIN users staff ON staff.id = pk.penanggung_jawab_id
       WHERE ep.evaluator_id = ?
       ORDER BY staff.nama`,
      [req.evaluatorUserId]
    );

    return res.json({
      summary: {
        total_evaluasi: Number(summaryRow.total_evaluasi),
        evaluasi_selesai: Number(summaryRow.evaluasi_selesai),
        rata_rata_nilai: Number(summaryRow.rata_rata_nilai),
        rekomendasi_perbaikan: Number(summaryRow.rekomendasi_perbaikan)
      },
      rows,
      total,
      pagination: { page: currentPage, pageSize, totalPages },
      filters: {
        staff: staffFilters,
        statuses: [{ value: "selesai", label: "Selesai" }]
      }
    });
  } catch (error) {
    console.error("Evaluator history list error:", error);
    return res.status(500).json({ message: "Gagal memuat riwayat evaluasi." });
  }
});

app.get("/api/evaluator/history/:id", requireEvaluator, async (req, res) => {
  const evaluationId = Number(req.params.id);
  if (!Number.isSafeInteger(evaluationId) || evaluationId < 1) {
    return res.status(400).json({ message: "ID evaluasi tidak valid." });
  }

  try {
    const [evaluationRows] = await pool.execute(
      `SELECT
         ep.id,
         ep.evaluasi_ke,
         ep.skor_akhir,
         ep.catatan,
         ep.rekomendasi,
         DATE_FORMAT(ep.tgl_evaluasi, '%Y-%m-%d') AS tgl_evaluasi,
         pk.kode AS kode_pekerjaan,
         pk.nama_pekerjaan,
         staff.nama AS staff_nama
       FROM evaluasi_pekerjaan ep
       JOIN pekerjaan pk ON pk.id = ep.pekerjaan_id
       JOIN users staff ON staff.id = pk.penanggung_jawab_id
       WHERE ep.id = ? AND ep.evaluator_id = ?
       LIMIT 1`,
      [evaluationId, req.evaluatorUserId]
    );
    if (!evaluationRows.length) {
      return res.status(404).json({ message: "Evaluasi tidak ditemukan pada riwayat akun Anda." });
    }

    const [criteria] = await pool.execute(
      `SELECT
         criterion.nama,
         criterion.bobot,
         score.skor,
         score.catatan
       FROM evaluasi_nilai score
       JOIN kriteria_evaluasi criterion ON criterion.id = score.kriteria_id
       WHERE score.evaluasi_id = ?
       ORDER BY criterion.nama, criterion.id`,
      [evaluationId]
    );
    return res.json({ evaluation: evaluationRows[0], criteria });
  } catch (error) {
    console.error("Evaluator history detail error:", error);
    return res.status(500).json({ message: "Gagal memuat detail riwayat evaluasi." });
  }
});

app.get("/api/evaluator/dashboard", requireEvaluator, async (req, res) => {
  try {
    await backfillEvaluationAssignments();
    const [summaryRows] = await pool.execute(
      `SELECT
         COUNT(*) AS total_evaluasi,
         COALESCE(ROUND(AVG(ep.skor_akhir), 2), 0) AS rata_skor,
         COALESCE(SUM(
           YEAR(ep.tgl_evaluasi) = YEAR(CURDATE())
           AND MONTH(ep.tgl_evaluasi) = MONTH(CURDATE())
         ), 0) AS evaluasi_bulan_ini,
         COALESCE(SUM(
           NULLIF(TRIM(ep.rekomendasi), '') IS NOT NULL
         ), 0) AS perlu_tindak_lanjut
       FROM evaluasi_pekerjaan ep
       WHERE ep.evaluator_id = ?`,
      [req.evaluatorUserId]
    );
    const [queueRows] = await pool.execute(
      `SELECT
         COUNT(*) AS menunggu_evaluasi,
         COALESCE(SUM(pk.deadline < CURDATE()), 0) AS evaluasi_terlambat
       FROM pekerjaan pk
       WHERE ${evaluatorQueueCondition}
         AND pk.evaluator_id = ?`,
      [req.evaluatorUserId]
    );
    const [queue] = await pool.execute(
      `SELECT
         pk.id,
         pk.kode,
         pk.nama_pekerjaan,
         pk.deadline,
         pk.progres_terverifikasi,
         pk.status,
         p.nama AS prioritas,
         d.nama AS divisi,
         staff.nama AS staff_nama,
         supervisor.nama AS supervisor_nama
       FROM pekerjaan pk
       JOIN prioritas p ON p.id = pk.prioritas_id
       LEFT JOIN divisi d ON d.id = pk.divisi_id
       JOIN users staff ON staff.id = pk.penanggung_jawab_id
       JOIN users supervisor ON supervisor.id = pk.supervisor_id
       WHERE ${evaluatorQueueCondition}
         AND pk.evaluator_id = ?
       ORDER BY pk.deadline ASC, pk.updated_at DESC
       LIMIT 12`,
      [req.evaluatorUserId]
    );
    const [evaluations] = await pool.execute(
      `SELECT
         ep.id,
         ep.pekerjaan_id,
         ep.evaluasi_ke,
         ep.skor_akhir,
         ep.catatan,
         ep.rekomendasi,
         ep.tgl_evaluasi,
         pk.kode AS kode_pekerjaan,
         pk.nama_pekerjaan,
         staff.nama AS staff_nama,
         (
           SELECT COUNT(*)
           FROM evaluasi_nilai en
           WHERE en.evaluasi_id = ep.id
         ) AS jumlah_kriteria
       FROM evaluasi_pekerjaan ep
       JOIN pekerjaan pk ON pk.id = ep.pekerjaan_id
       JOIN users staff ON staff.id = pk.penanggung_jawab_id
       WHERE ep.evaluator_id = ?
       ORDER BY ep.tgl_evaluasi DESC, ep.id DESC
       LIMIT 8`,
      [req.evaluatorUserId]
    );
    const [notifications] = await pool.execute(
      `SELECT
         n.id,
         n.tipe,
         n.pesan,
         n.dibaca_at,
         n.created_at,
         n.pekerjaan_id,
         pk.kode AS kode_pekerjaan,
         pk.nama_pekerjaan
       FROM notifikasi n
       LEFT JOIN pekerjaan pk ON pk.id = n.pekerjaan_id
       WHERE n.user_id = ?
       ORDER BY n.created_at DESC, n.id DESC
       LIMIT 6`,
      [req.evaluatorUserId]
    );

    return res.json({
      summary: { ...summaryRows[0], ...queueRows[0] },
      queue,
      evaluations,
      notifications
    });
  } catch (error) {
    console.error("Evaluator dashboard error:", error);
    return res.status(500).json({
      message: "Gagal mengambil ringkasan dashboard evaluator."
    });
  }
});

app.get("/api/admin/users", requireAdmin, async (req, res) => {
  const page = Number(req.query.page ?? 1);
  const pageSize = Number(req.query.pageSize ?? 10);
  const roleId = parseNullableId(req.query.roleId);
  const divisionId = parseNullableId(req.query.divisionId);
  const status = req.query.status ?? "all";
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";

  if (!Number.isSafeInteger(page) || page < 1 ||
      ![10, 25, 50].includes(pageSize) ||
      Number.isNaN(roleId) || Number.isNaN(divisionId) ||
      !["all", "active", "inactive", "deleted"].includes(status) ||
      search.length > 100) {
    return res.status(400).json({ message: "Parameter pencarian atau pagination tidak valid." });
  }

  const conditions = [];
  const parameters = [];
  conditions.push(status === "deleted" ? "u.deleted_at IS NOT NULL" : "u.deleted_at IS NULL");
  if (search) {
    conditions.push("(u.nama LIKE ? OR u.username LIKE ? OR u.email LIKE ? OR r.nama LIKE ? OR d.nama LIKE ? OR s.nama LIKE ?)");
    const searchTerm = `%${search}%`;
    parameters.push(searchTerm, searchTerm, searchTerm, searchTerm, searchTerm, searchTerm);
  }
  if (roleId !== null) {
    conditions.push("u.role_id = ?");
    parameters.push(roleId);
  }
  if (divisionId !== null) {
    conditions.push("u.divisi_id = ?");
    parameters.push(divisionId);
  }
  if (status === "active" || status === "inactive") {
    conditions.push("u.aktif = ?");
    parameters.push(status === "active" ? 1 : 0);
  }
  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  try {
    const [[countRow]] = await pool.execute(
      `SELECT COUNT(*) AS total
       FROM users u
       JOIN roles r ON r.id = u.role_id
       LEFT JOIN divisi d ON d.id = u.divisi_id
       LEFT JOIN users s ON s.id = u.supervisor_id
       ${whereClause}`,
      parameters
    );
    const total = Number(countRow.total);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const currentPage = Math.min(page, totalPages);
    const offset = (currentPage - 1) * pageSize;
    const [users] = await pool.execute(
      `SELECT
         u.id,
         u.nama,
         u.username,
         u.email,
         u.role_id,
         r.kode AS role_kode,
         r.nama AS role_nama,
         u.divisi_id,
         d.nama AS divisi_nama,
         u.supervisor_id,
         s.nama AS supervisor_nama,
         u.aktif,
         u.last_login_at,
         u.created_at,
         u.updated_at,
         u.deleted_at,
         CASE
           WHEN r.kode <> 'admin'
             AND u.deleted_at IS NULL
             AND NOT (
               r.kode = 'supervisor'
               AND EXISTS (
                 SELECT 1 FROM users reports
                 WHERE reports.supervisor_id = u.id AND reports.deleted_at IS NULL
               )
             )
           THEN 1 ELSE 0
         END AS can_delete,
         CASE
           WHEN r.kode = 'supervisor'
             AND EXISTS (SELECT 1 FROM users reports WHERE reports.supervisor_id = u.id AND reports.deleted_at IS NULL)
           THEN 'Alihkan Staff ke Supervisor lain sebelum menghapus akun ini.'
           ELSE NULL
         END AS delete_block_reason,
         CASE WHEN r.kode <> 'admin' AND u.deleted_at IS NOT NULL THEN 1 ELSE 0 END AS can_restore
       FROM users u
       JOIN roles r ON r.id = u.role_id
       LEFT JOIN divisi d ON d.id = u.divisi_id
       LEFT JOIN users s ON s.id = u.supervisor_id
       ${whereClause}
       ORDER BY u.created_at DESC, u.id DESC
       LIMIT ? OFFSET ?`,
      [...parameters, pageSize, offset]
    );
    const [roles] = await pool.execute(
      "SELECT id, kode, nama FROM roles ORDER BY id"
    );
    const [divisions] = await pool.execute(
      "SELECT id, kode, nama FROM divisi WHERE aktif = 1 ORDER BY nama"
    );
    const [divisionFilters] = await pool.execute(
      "SELECT id, kode, nama, aktif FROM divisi ORDER BY nama"
    );
    const [supervisors] = await pool.execute(
      `SELECT u.id, u.nama, u.username, u.divisi_id
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.aktif = 1 AND u.deleted_at IS NULL AND r.kode = 'supervisor'
       ORDER BY u.nama`
    );

    return res.json({
      users,
      roles,
      divisions,
      divisionFilters,
      supervisors,
      pagination: { page: currentPage, pageSize, total, totalPages }
    });
  } catch (error) {
    console.error("Get users error:", error);
    return res.status(500).json({
      message: "Gagal mengambil data pengguna."
    });
  }
});

app.post("/api/admin/users", requireAdmin, async (req, res) => {
  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return res.status(400).json({ message: "Data pengguna tidak valid." });
  }

  const nama = typeof body.nama === "string" ? body.nama.trim() : "";
  const username =
    typeof body.username === "string" ? body.username.trim() : "";
  const email =
    typeof body.email === "string" && body.email.trim()
      ? body.email.trim()
      : null;
  const roleId = parseNullableId(body.roleId);
  const divisiId = parseNullableId(body.divisiId);
  const supervisorId = parseNullableId(body.supervisorId);

  if (!nama || nama.length > 100) {
    return res.status(400).json({
      message: "Nama wajib diisi dan maksimal 100 karakter."
    });
  }
  if (username.length < 3 || username.length > 50) {
    return res.status(400).json({
      message: "Username harus terdiri dari 3 sampai 50 karakter."
    });
  }
  if (email && !validEmail(email)) {
    return res.status(400).json({ message: "Format email tidak valid." });
  }
  if (!Number.isSafeInteger(roleId)) {
    return res.status(400).json({ message: "Role wajib dipilih." });
  }
  if (Number.isNaN(divisiId) || Number.isNaN(supervisorId)) {
    return res.status(400).json({
      message: "Divisi atau supervisor yang dipilih tidak valid."
    });
  }
  if (typeof body.password !== "string" || body.password.length < 8) {
    return res.status(400).json({
      message: "Password wajib diisi dan minimal 8 karakter."
    });
  }

  try {
    const [roles] = await pool.execute(
      "SELECT id, kode FROM roles WHERE id = ? LIMIT 1",
      [roleId]
    );
    if (!roles.length) {
      return res.status(400).json({ message: "Role tidak ditemukan." });
    }

    if (["planner", "supervisor", "staff"].includes(roles[0].kode) &&
        divisiId === null) {
      return res.status(400).json({
        message: "Divisi wajib dipilih untuk Planner, Supervisor, dan Staff."
      });
    }
    if (roles[0].kode === "staff" && supervisorId === null) {
      return res.status(400).json({
        message: "Supervisor wajib dipilih untuk akun Staff."
      });
    }

    if (roles[0].kode === "supervisor" && supervisorId !== null) {
      return res.status(400).json({
        message: "Akun supervisor tidak dapat ditautkan ke supervisor lain."
      });
    }

    if (divisiId !== null) {
      const [divisions] = await pool.execute(
        "SELECT id FROM divisi WHERE id = ? AND aktif = 1 LIMIT 1",
        [divisiId]
      );
      if (!divisions.length) {
        return res.status(400).json({
          message: "Divisi tidak ditemukan atau sudah tidak aktif."
        });
      }
    }

    if (supervisorId !== null) {
      const [supervisors] = await pool.execute(
        `SELECT u.id, u.divisi_id
         FROM users u
         JOIN roles r ON r.id = u.role_id
         WHERE u.id = ? AND u.aktif = 1 AND r.kode = 'supervisor'
         LIMIT 1`,
        [supervisorId]
      );
      if (!supervisors.length) {
        return res.status(400).json({
          message: "Supervisor harus merupakan akun supervisor yang aktif."
        });
      }
      if (divisiId === null || Number(supervisors[0].divisi_id) !== divisiId) {
        return res.status(400).json({
          message: "Supervisor harus berada pada divisi yang sama dengan pengguna."
        });
      }
    }

    const passwordHash = await bcrypt.hash(body.password, 12);
    const [result] = await pool.execute(
      `INSERT INTO users
        (role_id, divisi_id, supervisor_id, nama, username, email, password_hash, aktif)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        roleId,
        divisiId,
        supervisorId,
        nama,
        username,
        email,
        passwordHash,
        body.aktif === false || body.aktif === 0 ? 0 : 1
      ]
    );

    return res.status(201).json({
      message: "Pengguna berhasil ditambahkan.",
      id: result.insertId
    });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        message: "Username atau email sudah digunakan."
      });
    }
    console.error("Create user error:", error);
    return res.status(500).json({
      message: "Gagal menambahkan pengguna."
    });
  }
});

app.put("/api/admin/users/:id", requireAdmin, async (req, res) => {
  const userId = Number(req.params.id);
  const body = req.body;
  if (!Number.isSafeInteger(userId) || userId < 1) {
    return res.status(400).json({ message: "ID pengguna tidak valid." });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return res.status(400).json({ message: "Data pengguna tidak valid." });
  }

  const nama = typeof body.nama === "string" ? body.nama.trim() : "";
  const username =
    typeof body.username === "string" ? body.username.trim() : "";
  const email =
    typeof body.email === "string" && body.email.trim()
      ? body.email.trim()
      : null;
  const roleId = parseNullableId(body.roleId);
  const divisiId = parseNullableId(body.divisiId);
  const supervisorId = parseNullableId(body.supervisorId);
  const aktif = body.aktif === true || body.aktif === 1 ? 1 : 0;

  if (!nama || nama.length > 100) {
    return res.status(400).json({
      message: "Nama wajib diisi dan maksimal 100 karakter."
    });
  }
  if (username.length < 3 || username.length > 50) {
    return res.status(400).json({
      message: "Username harus terdiri dari 3 sampai 50 karakter."
    });
  }
  if (email && !validEmail(email)) {
    return res.status(400).json({ message: "Format email tidak valid." });
  }
  if (!Number.isSafeInteger(roleId)) {
    return res.status(400).json({ message: "Role wajib dipilih." });
  }
  if (Number.isNaN(divisiId) || Number.isNaN(supervisorId)) {
    return res.status(400).json({
      message: "Divisi atau supervisor yang dipilih tidak valid."
    });
  }
  if (body.password !== undefined && body.password !== "" &&
      (typeof body.password !== "string" || body.password.length < 8)) {
    return res.status(400).json({
      message: "Password baru minimal 8 karakter."
    });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [targetRows] = await connection.execute(
      `SELECT u.id, u.aktif, u.divisi_id, u.deleted_at, r.kode AS role_kode
       FROM users u JOIN roles r ON r.id = u.role_id
       WHERE u.id = ? FOR UPDATE`,
      [userId]
    );
    if (!targetRows.length) {
      await connection.rollback();
      return res.status(404).json({ message: "Pengguna tidak ditemukan." });
    }
    if (targetRows[0].deleted_at) {
      await connection.rollback();
      return res.status(409).json({
        message: "Pulihkan akun terlebih dahulu sebelum mengubah datanya."
      });
    }

    const [roles] = await connection.execute(
      "SELECT id, kode FROM roles WHERE id = ? LIMIT 1",
      [roleId]
    );
    if (!roles.length) {
      await connection.rollback();
      return res.status(400).json({ message: "Role tidak ditemukan." });
    }

    if (["planner", "supervisor", "staff"].includes(roles[0].kode) &&
        divisiId === null) {
      await connection.rollback();
      return res.status(400).json({
        message: "Divisi wajib dipilih untuk Planner, Supervisor, dan Staff."
      });
    }
    if (roles[0].kode === "staff" && supervisorId === null) {
      await connection.rollback();
      return res.status(400).json({
        message: "Supervisor wajib dipilih untuk akun Staff."
      });
    }

    if (userId === req.adminUserId &&
        (roles[0].kode !== "admin" || aktif !== 1)) {
      await connection.rollback();
      return res.status(400).json({
        message: "Anda tidak dapat menonaktifkan akun sendiri atau mengubah role sendiri."
      });
    }

    const targetIsActiveSupervisor =
      targetRows[0].role_kode === "supervisor" &&
      Number(targetRows[0].aktif) === 1;
    if (targetIsActiveSupervisor &&
        (roles[0].kode !== "supervisor" || aktif !== 1)) {
      const [assignedUsers] = await connection.execute(
        "SELECT id FROM users WHERE supervisor_id = ? AND deleted_at IS NULL FOR UPDATE",
        [userId]
      );
      if (assignedUsers.length) {
        await connection.rollback();
        return res.status(400).json({
          message: "Pindahkan pengguna yang berada di bawah supervisor ini sebelum mengubah role atau menonaktifkannya."
        });
      }
    }

    const targetIsActiveAdmin =
      targetRows[0].role_kode === "admin" && Number(targetRows[0].aktif) === 1;
    if (targetIsActiveAdmin &&
        (roles[0].kode !== "admin" || aktif !== 1)) {
      const [activeAdmins] = await connection.execute(
        `SELECT id FROM users
         WHERE role_id = (SELECT id FROM roles WHERE kode = 'admin')
           AND aktif = 1
         FOR UPDATE`
      );
      if (activeAdmins.length <= 1) {
        await connection.rollback();
        return res.status(400).json({
          message: "Tidak dapat menonaktifkan atau mengubah role administrator aktif terakhir."
        });
      }
    }

    if (divisiId !== null) {
      const [divisions] = await connection.execute(
        "SELECT id FROM divisi WHERE id = ? AND aktif = 1 LIMIT 1",
        [divisiId]
      );
      if (!divisions.length) {
        await connection.rollback();
        return res.status(400).json({
          message: "Divisi tidak ditemukan atau sudah tidak aktif."
        });
      }
    }

    if (supervisorId !== null) {
      if (supervisorId === userId) {
        await connection.rollback();
        return res.status(400).json({
          message: "Pengguna tidak dapat menjadi supervisor bagi dirinya sendiri."
        });
      }
      const [supervisors] = await connection.execute(
        `SELECT u.id, u.divisi_id
         FROM users u
         JOIN roles r ON r.id = u.role_id
         WHERE u.id = ? AND u.aktif = 1 AND u.deleted_at IS NULL AND r.kode = 'supervisor'
         LIMIT 1`,
        [supervisorId]
      );
      if (!supervisors.length) {
        await connection.rollback();
        return res.status(400).json({
          message: "Supervisor harus merupakan akun supervisor yang aktif."
        });
      }
      if (divisiId === null || Number(supervisors[0].divisi_id) !== divisiId) {
        await connection.rollback();
        return res.status(400).json({
          message: "Supervisor harus berada pada divisi yang sama dengan pengguna."
        });
      }
    }

    if (roles[0].kode === "supervisor" && supervisorId !== null) {
      await connection.rollback();
      return res.status(400).json({
        message: "Akun supervisor tidak dapat ditautkan ke supervisor lain."
      });
    }

    const currentDivisionId = targetRows[0].divisi_id === null
      ? null
      : Number(targetRows[0].divisi_id);
    if (targetRows[0].role_kode === "supervisor" &&
        currentDivisionId !== divisiId) {
      const [assignedUsers] = await connection.execute(
        "SELECT id, divisi_id FROM users WHERE supervisor_id = ? AND deleted_at IS NULL FOR UPDATE",
        [userId]
      );
      if (assignedUsers.some((user) =>
        user.divisi_id === null || Number(user.divisi_id) !== divisiId
      )) {
        await connection.rollback();
        return res.status(409).json({
          message: "Pindahkan Staff ke divisi baru sebelum mengubah divisi Supervisor."
        });
      }
    }

    if (typeof body.password === "string" && body.password) {
      const passwordHash = await bcrypt.hash(body.password, 12);
      await connection.execute(
        `UPDATE users
         SET role_id = ?, divisi_id = ?, supervisor_id = ?, nama = ?,
             username = ?, email = ?, password_hash = ?, aktif = ?
         WHERE id = ?`,
        [roleId, divisiId, supervisorId, nama, username, email, passwordHash, aktif, userId]
      );
    } else {
      await connection.execute(
        `UPDATE users
         SET role_id = ?, divisi_id = ?, supervisor_id = ?, nama = ?,
             username = ?, email = ?, aktif = ?
         WHERE id = ?`,
        [roleId, divisiId, supervisorId, nama, username, email, aktif, userId]
      );
    }

    await connection.commit();
    return res.json({ message: "Data pengguna berhasil diperbarui." });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        message: "Username atau email sudah digunakan."
      });
    }
    console.error("Update user error:", error);
    return res.status(500).json({
      message: "Gagal memperbarui pengguna."
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

app.patch("/api/admin/users/:id/status", requireAdmin, async (req, res) => {
  const userId = Number(req.params.id);
  const active = req.body?.aktif === true || req.body?.aktif === 1;
  if (!Number.isSafeInteger(userId) || userId < 1 ||
      typeof req.body?.aktif !== "boolean" && req.body?.aktif !== 0 && req.body?.aktif !== 1) {
    return res.status(400).json({ message: "ID atau status pengguna tidak valid." });
  }
  if (userId === req.adminUserId && !active) {
    return res.status(400).json({
      message: "Anda tidak dapat menonaktifkan akun yang sedang digunakan."
    });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [targetRows] = await connection.execute(
      `SELECT u.id, u.aktif, u.deleted_at, r.kode AS role_kode, u.divisi_id, u.supervisor_id
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.id = ?
       FOR UPDATE`,
      [userId]
    );
    if (!targetRows.length) {
      await connection.rollback();
      return res.status(404).json({ message: "Pengguna tidak ditemukan." });
    }

    const target = targetRows[0];
    if (target.deleted_at) {
      await connection.rollback();
      return res.status(409).json({
        message: "Pulihkan akun terlebih dahulu sebelum mengubah statusnya."
      });
    }
    if (active && ["planner", "supervisor", "staff"].includes(target.role_kode) &&
        !target.divisi_id) {
      await connection.rollback();
      return res.status(400).json({
        message: "Divisi wajib ditetapkan sebelum akun Planner, Supervisor, atau Staff diaktifkan."
      });
    }
    if (active && target.role_kode === "staff" && !target.supervisor_id) {
      await connection.rollback();
      return res.status(400).json({
        message: "Supervisor wajib ditetapkan sebelum akun Staff diaktifkan."
      });
    }
    if (active && target.divisi_id) {
      const [divisions] = await connection.execute(
        "SELECT id FROM divisi WHERE id = ? AND aktif = 1 LIMIT 1",
        [target.divisi_id]
      );
      if (!divisions.length) {
        await connection.rollback();
        return res.status(400).json({
          message: "Divisi pengguna tidak aktif; akun tidak dapat diaktifkan."
        });
      }
    }
    if (active && target.supervisor_id) {
      const [supervisors] = await connection.execute(
        `SELECT u.id
         FROM users u
         JOIN roles r ON r.id = u.role_id
         JOIN divisi d ON d.id = u.divisi_id AND d.aktif = 1
         WHERE u.id = ? AND u.aktif = 1 AND r.kode = 'supervisor'
           AND u.divisi_id = ?
         LIMIT 1`,
        [target.supervisor_id, target.divisi_id]
      );
      if (!supervisors.length) {
        await connection.rollback();
        return res.status(400).json({
          message: "Supervisor harus aktif dan berada pada divisi yang sama sebelum akun diaktifkan."
        });
      }
    }
    if (!active && target.role_kode === "admin" && Number(target.aktif) === 1) {
      const [activeAdmins] = await connection.execute(
        `SELECT COUNT(*) AS total
         FROM users u
         JOIN roles r ON r.id = u.role_id
         WHERE r.kode = 'admin' AND u.aktif = 1`
      );
      if (Number(activeAdmins[0].total) <= 1) {
        await connection.rollback();
        return res.status(409).json({
          message: "Administrator aktif terakhir tidak dapat dinonaktifkan."
        });
      }
    }
    if (!active && target.role_kode === "supervisor") {
      const [assignedUsers] = await connection.execute(
        "SELECT id FROM users WHERE supervisor_id = ? AND deleted_at IS NULL LIMIT 1",
        [userId]
      );
      if (assignedUsers.length) {
        await connection.rollback();
        return res.status(409).json({
          message: "Pindahkan Staff yang berada di bawah Supervisor ini sebelum menonaktifkannya."
        });
      }
    }

    await connection.execute("UPDATE users SET aktif = ? WHERE id = ?", [active ? 1 : 0, userId]);
    await connection.commit();
    return res.json({
      message: `Pengguna berhasil ${active ? "diaktifkan" : "dinonaktifkan"}.`
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Update user status error:", error);
    return res.status(500).json({ message: "Gagal memperbarui status pengguna." });
  } finally {
    if (connection) connection.release();
  }
});

app.post("/api/admin/users/:id/reset-password", requireAdmin, async (req, res) => {
  const userId = Number(req.params.id);
  const password = req.body?.password;
  if (!Number.isSafeInteger(userId) || userId < 1) {
    return res.status(400).json({ message: "ID pengguna tidak valid." });
  }
  if (typeof password !== "string" || password.length < 8 || password.length > 128) {
    return res.status(400).json({
      message: "Password baru harus terdiri dari 8 sampai 128 karakter."
    });
  }

  try {
    const [users] = await pool.execute(
      "SELECT deleted_at FROM users WHERE id = ? LIMIT 1",
      [userId]
    );
    if (!users.length) {
      return res.status(404).json({ message: "Pengguna tidak ditemukan." });
    }
    if (users[0].deleted_at) {
      return res.status(409).json({
        message: "Pulihkan akun terlebih dahulu sebelum mereset password."
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const [result] = await pool.execute(
      "UPDATE users SET password_hash = ? WHERE id = ? AND deleted_at IS NULL",
      [passwordHash, userId]
    );
    if (!result.affectedRows) {
      return res.status(404).json({ message: "Pengguna tidak ditemukan." });
    }
    return res.json({ message: "Password pengguna berhasil direset." });
  } catch (error) {
    console.error("Reset user password error:", error);
    return res.status(500).json({ message: "Gagal mereset password pengguna." });
  }
});

app.delete("/api/admin/users/:id", requireAdmin, async (req, res) => {
  const userId = Number(req.params.id);
  if (!Number.isSafeInteger(userId) || userId < 1) {
    return res.status(400).json({ message: "ID pengguna tidak valid." });
  }
  if (userId === req.adminUserId) {
    return res.status(400).json({
      message: "Anda tidak dapat menghapus akun yang sedang digunakan."
    });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [targetRows] = await connection.execute(
      `SELECT u.id, u.deleted_at, r.kode AS role_kode
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.id = ? FOR UPDATE`,
      [userId]
    );
    if (!targetRows.length) {
      await connection.rollback();
      return res.status(404).json({ message: "Pengguna tidak ditemukan." });
    }

    const target = targetRows[0];
    if (target.role_kode === "admin") {
      await connection.rollback();
      return res.status(403).json({
        message: "Akun Admin tidak dapat dihapus."
      });
    }
    if (target.role_kode === "supervisor") {
      const [assignedUsers] = await connection.execute(
        "SELECT id FROM users WHERE supervisor_id = ? AND deleted_at IS NULL LIMIT 1",
        [userId]
      );
      if (assignedUsers.length) {
        await connection.rollback();
        return res.status(409).json({
          message: "Pindahkan Staff yang berada di bawah Supervisor ini sebelum menghapus akunnya."
        });
      }
    }
    if (target.deleted_at) {
      await connection.rollback();
      return res.status(409).json({
        message: "Akun ini sudah dihapus."
      });
    }

    const [result] = await connection.execute(
      "UPDATE users SET aktif = 0, deleted_at = CURRENT_TIMESTAMP WHERE id = ? AND deleted_at IS NULL",
      [userId]
    );
    if (result.affectedRows === 0) {
      await connection.rollback();
      return res.status(404).json({ message: "Pengguna tidak ditemukan." });
    }

    await connection.commit();
    return res.json({
      message: "Akun berhasil dihapus dari daftar. Akun dinonaktifkan dan seluruh histori tetap dipertahankan."
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Delete user error:", error);
    return res.status(500).json({ message: "Gagal menghapus akun pengguna." });
  } finally {
    if (connection) connection.release();
  }
});

app.patch("/api/admin/users/:id/restore", requireAdmin, async (req, res) => {
  const userId = Number(req.params.id);
  if (!Number.isSafeInteger(userId) || userId < 1) {
    return res.status(400).json({ message: "ID pengguna tidak valid." });
  }

  try {
    const [users] = await pool.execute(
      `SELECT u.deleted_at, r.kode AS role_kode
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.id = ?`,
      [userId]
    );
    if (!users.length) {
      return res.status(404).json({ message: "Pengguna tidak ditemukan." });
    }
    if (users[0].role_kode === "admin") {
      return res.status(403).json({ message: "Akun Admin tidak dapat dipulihkan melalui aksi ini." });
    }
    if (!users[0].deleted_at) {
      return res.status(409).json({ message: "Akun ini belum dihapus." });
    }

    const [result] = await pool.execute(
      "UPDATE users SET deleted_at = NULL, aktif = 0 WHERE id = ? AND deleted_at IS NOT NULL",
      [userId]
    );
    if (result.affectedRows === 0) {
      return res.status(409).json({ message: "Akun ini sudah dipulihkan." });
    }
    return res.json({
      message: "Akun dipulihkan dan tetap nonaktif. Aktifkan secara terpisah jika pengguna boleh login kembali."
    });
  } catch (error) {
    console.error("Restore user error:", error);
    return res.status(500).json({ message: "Gagal memulihkan akun pengguna." });
  }
});

app.post("/api/auth/register", (req, res) => {
  return res.status(404).json({
    message: "Registrasi publik dinonaktifkan. Akun hanya dapat dibuat oleh administrator."
  });
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const { username, password } = req.body;

    if (
      typeof username !== "string" ||
      typeof password !== "string" ||
      !username.trim() ||
      !password
    ) {
      return res.status(400).json({
        message: "Username/email dan password wajib diisi."
      });
    }

    const [rows] = await pool.execute(
      `SELECT
         u.id,
         u.nama,
         u.username,
         u.email,
         u.password_hash,
         u.aktif,
         r.kode AS role_kode,
         r.nama AS role_nama
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE (u.username = ? OR u.email = ?) AND u.deleted_at IS NULL
       LIMIT 1`,
      [username.trim(), username.trim()]
    );

    const user = rows[0];

    if (
      !user ||
      Number(user.aktif) !== 1 ||
      !(await bcrypt.compare(password, user.password_hash))
    ) {
      return res.status(401).json({
        message: "Username/email atau password tidak valid."
      });
    }

    await pool.execute(
      "UPDATE users SET last_login_at = NOW() WHERE id = ?",
      [user.id]
    );

    const token = jwt.sign(
      {
        id: user.id,
        role: user.role_kode
      },
      process.env.JWT_SECRET,
      { expiresIn: "8h" }
    );

    return res.json({
      message: "Login berhasil.",
      token,
      user: {
        id: user.id,
        nama: user.nama,
        username: user.username,
        email: user.email,
        role: user.role_kode,
        roleNama: user.role_nama
      }
    });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).json({
      message: "Terjadi kesalahan server. Periksa konfigurasi backend."
    });
  }
});

const port = Number(process.env.PORT || 3001);

app.listen(port, () => {
  console.log(`Backend SIMON berjalan di http://localhost:${port}`);
  void backfillEvaluationAssignments().catch((error) => {
    console.error("Evaluator assignment backfill error:", error);
  });
});
