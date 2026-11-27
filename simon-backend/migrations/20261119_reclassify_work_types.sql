ALTER TABLE jenis_pekerjaan
  ADD COLUMN keterangan VARCHAR(255) NULL AFTER nama;

START TRANSACTION;

INSERT INTO jenis_pekerjaan (kode, nama, keterangan, awalan_nomor, aktif)
VALUES
  ('SKEP', 'SKEP', NULL, NULL, 1),
  ('PROSEDUR', 'Prosedur', NULL, NULL, 1),
  ('REVIEW_IK', 'Review IK', NULL, NULL, 1),
  ('PROSES_BISNIS', 'Proses Bisnis', NULL, NULL, 1);

UPDATE jenis_pekerjaan
SET aktif = 0,
    keterangan = 'Legacy - dipertahankan untuk relasi data lama; tidak digunakan untuk rencana baru.'
WHERE id = 1
  AND kode = '001'
  AND nama = 'MERANCANG SISTEM';

COMMIT;

SELECT
  jp.id,
  jp.kode,
  jp.nama,
  jp.keterangan,
  jp.aktif,
  (SELECT COUNT(*) FROM rencana_pekerjaan rp WHERE rp.jenis_id = jp.id) AS jumlah_rencana,
  (SELECT COUNT(*) FROM pekerjaan pk WHERE pk.jenis_id = jp.id) AS jumlah_pekerjaan
FROM jenis_pekerjaan jp
ORDER BY jp.aktif DESC, jp.id ASC;
