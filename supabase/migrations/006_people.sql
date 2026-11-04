-- People table
CREATE TABLE IF NOT EXISTS people (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  address TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  sync_status TEXT NOT NULL DEFAULT 'local'
);

CREATE INDEX IF NOT EXISTS idx_people_user_id ON people(user_id);
CREATE INDEX IF NOT EXISTS idx_people_name ON people(user_id, name);

-- Person currency accounts (per-currency ledger for each person)
CREATE TABLE IF NOT EXISTS person_currency_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  person_id UUID NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  currency TEXT NOT NULL,
  balance_minor INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  sync_status TEXT NOT NULL DEFAULT 'local',
  UNIQUE(user_id, person_id, currency)
);

CREATE INDEX IF NOT EXISTS idx_pca_user_id ON person_currency_accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_pca_person_id ON person_currency_accounts(person_id);

-- Person ledger entries (audit trail)
CREATE TABLE IF NOT EXISTS person_ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  person_id UUID NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  person_currency_account_id UUID NOT NULL REFERENCES person_currency_accounts(id) ON DELETE CASCADE,
  entry_type TEXT NOT NULL,
  amount_minor INTEGER NOT NULL,
  direction TEXT NOT NULL,
  currency TEXT NOT NULL,
  money_account_id UUID,
  transaction_id UUID,
  loan_id UUID,
  loan_payment_id UUID,
  entry_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ,
  sync_status TEXT NOT NULL DEFAULT 'local'
);

CREATE INDEX IF NOT EXISTS idx_ple_user_id ON person_ledger_entries(user_id);
CREATE INDEX IF NOT EXISTS idx_ple_person_id ON person_ledger_entries(person_id);

-- RLS policies for all three tables
ALTER TABLE people ENABLE ROW LEVEL SECURITY;
ALTER TABLE person_currency_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE person_ledger_entries ENABLE ROW LEVEL SECURITY;

-- People RLS
CREATE POLICY "Users can view their own people"
  ON people FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own people"
  ON people FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own people"
  ON people FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete their own people"
  ON people FOR DELETE USING (auth.uid() = user_id);

-- Person currency accounts RLS
CREATE POLICY "Users can view their own person currency accounts"
  ON person_currency_accounts FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own person currency accounts"
  ON person_currency_accounts FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own person currency accounts"
  ON person_currency_accounts FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete their own person currency accounts"
  ON person_currency_accounts FOR DELETE USING (auth.uid() = user_id);

-- Person ledger entries RLS
CREATE POLICY "Users can view their own person ledger entries"
  ON person_ledger_entries FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own person ledger entries"
  ON person_ledger_entries FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own person ledger entries"
  ON person_ledger_entries FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete their own person ledger entries"
  ON person_ledger_entries FOR DELETE USING (auth.uid() = user_id);

-- Updated_at triggers
CREATE OR REPLACE FUNCTION update_people_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_people_updated_at BEFORE UPDATE ON people FOR EACH ROW EXECUTE FUNCTION update_people_updated_at();
CREATE TRIGGER trigger_pca_updated_at BEFORE UPDATE ON person_currency_accounts FOR EACH ROW EXECUTE FUNCTION update_people_updated_at();
CREATE TRIGGER trigger_ple_updated_at BEFORE UPDATE ON person_ledger_entries FOR EACH ROW EXECUTE FUNCTION update_people_updated_at();
