DROP PROCEDURE IF EXISTS remove_project_system;
DELIMITER //

CREATE PROCEDURE remove_project_system()
BEGIN
  DECLARE relation_exists INT DEFAULT 0;
  DECLARE constraint_name_value VARCHAR(64);

  DROP VIEW IF EXISTS v_ringkasan_proyek;
  DROP TABLE IF EXISTS ringkasan_evaluasi;

  SELECT COUNT(*) INTO relation_exists
  FROM information_schema.key_column_usage
  WHERE constraint_schema = DATABASE()
    AND table_name = 'rencana_pekerjaan'
    AND column_name = 'proyek_id'
    AND referenced_table_name = 'proyek';

  IF relation_exists > 0 THEN
    SELECT constraint_name INTO constraint_name_value
    FROM information_schema.key_column_usage
    WHERE constraint_schema = DATABASE()
      AND table_name = 'rencana_pekerjaan'
      AND column_name = 'proyek_id'
      AND referenced_table_name = 'proyek'
    LIMIT 1;
    SET @remove_project_sql = CONCAT(
      'ALTER TABLE `rencana_pekerjaan` DROP FOREIGN KEY `',
      REPLACE(constraint_name_value, '`', '``'),
      '`'
    );
    PREPARE remove_project_statement FROM @remove_project_sql;
    EXECUTE remove_project_statement;
    DEALLOCATE PREPARE remove_project_statement;
  END IF;

  SELECT COUNT(*) INTO relation_exists
  FROM information_schema.key_column_usage
  WHERE constraint_schema = DATABASE()
    AND table_name = 'pekerjaan'
    AND column_name = 'proyek_id'
    AND referenced_table_name = 'proyek';

  IF relation_exists > 0 THEN
    SELECT constraint_name INTO constraint_name_value
    FROM information_schema.key_column_usage
    WHERE constraint_schema = DATABASE()
      AND table_name = 'pekerjaan'
      AND column_name = 'proyek_id'
      AND referenced_table_name = 'proyek'
    LIMIT 1;
    SET @remove_project_sql = CONCAT(
      'ALTER TABLE `pekerjaan` DROP FOREIGN KEY `',
      REPLACE(constraint_name_value, '`', '``'),
      '`'
    );
    PREPARE remove_project_statement FROM @remove_project_sql;
    EXECUTE remove_project_statement;
    DEALLOCATE PREPARE remove_project_statement;
  END IF;

  SELECT COUNT(*) INTO relation_exists
  FROM information_schema.columns
  WHERE table_schema = DATABASE()
    AND table_name = 'rencana_pekerjaan'
    AND column_name = 'proyek_id';

  IF relation_exists > 0 THEN
    ALTER TABLE rencana_pekerjaan DROP COLUMN proyek_id;
  END IF;

  SELECT COUNT(*) INTO relation_exists
  FROM information_schema.columns
  WHERE table_schema = DATABASE()
    AND table_name = 'pekerjaan'
    AND column_name = 'proyek_id';

  IF relation_exists > 0 THEN
    ALTER TABLE pekerjaan DROP COLUMN proyek_id;
  END IF;

  DROP TABLE IF EXISTS proyek;
END//

DELIMITER ;
CALL remove_project_system();
DROP PROCEDURE remove_project_system;
