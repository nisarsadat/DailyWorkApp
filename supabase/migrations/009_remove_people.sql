-- Remove the People feature and keep loan contacts as plain name/phone fields.
ALTER TABLE loans DROP COLUMN IF EXISTS person_id;

DROP TABLE IF EXISTS person_ledger_entries CASCADE;
DROP TABLE IF EXISTS person_currency_accounts CASCADE;
DROP TABLE IF EXISTS people CASCADE;
