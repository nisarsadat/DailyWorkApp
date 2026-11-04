-- ============================================================
-- Migration 003: loan_payments table + RLS
-- ============================================================
-- Tracks individual repayments against loans. Each payment
-- records the amount, date, and optional account used.
-- ============================================================

CREATE TABLE IF NOT EXISTS loan_payments (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  loan_id UUID NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
  amount_cents INTEGER NOT NULL,
  payment_date TIMESTAMPTZ NOT NULL,
  account_id UUID REFERENCES accounts(id),
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_loan_payments_user_id ON loan_payments(user_id);
CREATE INDEX IF NOT EXISTS idx_loan_payments_loan_id ON loan_payments(loan_id);

ALTER TABLE loan_payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own loan payments"
  ON loan_payments FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own loan payments"
  ON loan_payments FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own loan payments"
  ON loan_payments FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own loan payments"
  ON loan_payments FOR DELETE USING (auth.uid() = user_id);

DROP TRIGGER IF EXISTS set_loan_payments_updated_at ON loan_payments;
CREATE TRIGGER set_loan_payments_updated_at
  BEFORE UPDATE ON loan_payments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
