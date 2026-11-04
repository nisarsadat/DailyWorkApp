-- Allow category_id to be NULL on transactions
-- (matches the SQLite schema which already allows NULL)

ALTER TABLE transactions ALTER COLUMN category_id DROP NOT NULL;
