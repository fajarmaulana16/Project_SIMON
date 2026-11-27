-- Preserve each current end date while converting it from a generated column.
-- Duration follows the calendar-day difference, with same-day plans counted as one day.
ALTER TABLE rencana_pekerjaan
  ADD COLUMN tgl_rencana_selesai_manual DATE NULL AFTER durasi_hari;

UPDATE rencana_pekerjaan
SET tgl_rencana_selesai_manual = tgl_rencana_selesai,
    durasi_hari = GREATEST(DATEDIFF(tgl_rencana_selesai, tgl_rencana_mulai), 1);

ALTER TABLE rencana_pekerjaan
  DROP COLUMN tgl_rencana_selesai,
  CHANGE COLUMN tgl_rencana_selesai_manual tgl_rencana_selesai DATE NOT NULL;
