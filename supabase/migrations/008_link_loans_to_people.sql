-- Link loan records to saved people so one person can have multiple loans.
ALTER TABLE loans
  ADD COLUMN IF NOT EXISTS person_id UUID REFERENCES people(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_loans_person_id ON loans(person_id);
