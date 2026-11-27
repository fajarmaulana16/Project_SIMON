-- Jalankan satu kali pada database SIMON setelah backup.
-- Kolom ini bersifat additive; pekerjaan lama tetap berlaku dengan evaluator_id NULL.
ALTER TABLE pekerjaan
  ADD COLUMN evaluator_id INT UNSIGNED NULL AFTER supervisor_id,
  ADD INDEX idx_pekerjaan_evaluator (evaluator_id),
  ADD CONSTRAINT fk_pekerjaan_evaluator
    FOREIGN KEY (evaluator_id) REFERENCES users(id)
    ON DELETE SET NULL;
