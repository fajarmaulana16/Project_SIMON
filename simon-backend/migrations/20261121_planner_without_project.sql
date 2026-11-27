-- Keep existing project links and foreign keys, but allow new plans and work
-- to be created independently from a project.
ALTER TABLE rencana_pekerjaan
  MODIFY COLUMN proyek_id INT UNSIGNED NULL;

ALTER TABLE pekerjaan
  MODIFY COLUMN proyek_id INT UNSIGNED NULL;
