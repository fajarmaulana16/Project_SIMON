-- Additive snapshot fields for the criterion values used by future evaluations.
-- Existing rows remain NULL because their historical names and weights cannot be
-- reliably reconstructed from the current Master Data configuration.
ALTER TABLE evaluasi_nilai
  ADD COLUMN kriteria_nama_snapshot VARCHAR(150) NULL AFTER kriteria_id,
  ADD COLUMN bobot_snapshot DECIMAL(5,2) NULL AFTER kriteria_nama_snapshot;
