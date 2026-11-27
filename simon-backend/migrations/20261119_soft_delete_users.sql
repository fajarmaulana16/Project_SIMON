-- Add soft-delete state without removing user rows or related SIMON history.
ALTER TABLE users
  ADD COLUMN deleted_at DATETIME NULL DEFAULT NULL AFTER aktif,
  ADD INDEX idx_users_deleted_at (deleted_at);
