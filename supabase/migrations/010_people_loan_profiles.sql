-- ============================================================
-- Migration 010: Reintroduce People as loan profiles
-- ============================================================
-- People group multiple loans into one running balance per person.
-- Sign convention used by the app: + balance = person owes me (lent),
-- - balance = I owe the person (borrowed). The balance is derived from
-- loans, not stored.
-- ============================================================

CREATE TABLE IF NOT EXISTS people (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_people_user_id ON people(user_id);
CREATE INDEX IF NOT EXISTS idx_people_name ON people(user_id, name);

ALTER TABLE people ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own people"
  ON people FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own people"
  ON people FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own people"
  ON people FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own people"
  ON people FOR DELETE USING (auth.uid() = user_id);

DROP TRIGGER IF EXISTS set_people_updated_at ON people;
CREATE TRIGGER set_people_updated_at
  BEFORE UPDATE ON people
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- Link loans to their person profile
ALTER TABLE loans
  ADD COLUMN IF NOT EXISTS person_id UUID REFERENCES people(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_loans_person_id ON loans(person_id);
