import { LoanLocalRepository } from '@/repositories/local/loan-local-repository';
import { createUuid } from '@/utils/uuid';
import { LoanPaymentLocalRepository } from '@/repositories/local/loan-payment-local-repository';
import { AccountLocalRepository } from '@/repositories/local/account-local-repository';
import { TransactionLocalRepository } from '@/repositories/local/transaction-local-repository';
import { PersonService } from '@/services/person';
import { insertRow, getDatabase } from '@/database';
import { TABLES } from '@/database';
import type { Loan, LoanPayment, LoanStatus, LoanType, TransactionType } from '@/models';
import type { UUID, CreatePayload, SyncStatus } from '@/types';

/**
 * Loan service — handles all financial logic for loans and repayments.
 * Keeps balance adjustment rules outside of UI screens and hooks.
 *
 * Loan Given:  account.balance -= principal  (I gave money away)
 * Loan Taken:  account.balance += principal  (I received money)
 * Repayment Received: account.balance += amount  (they paid me back)
 * Repayment Paid:     account.balance -= amount  (I paid back)
 *
 * Editing/deleting loans reverses the original effect before applying new.
 * Editing/deleting repayments reverses the original effect.
 */
export class LoanService {
  private loanRepo: LoanLocalRepository;
  private paymentRepo: LoanPaymentLocalRepository;
  private accountRepo: AccountLocalRepository;
  private txRepo: TransactionLocalRepository;
  private userId: UUID;

  constructor(userId: UUID) {
    this.userId = userId;
    this.loanRepo = new LoanLocalRepository(userId);
    this.paymentRepo = new LoanPaymentLocalRepository(userId);
    this.accountRepo = new AccountLocalRepository(userId);
    this.txRepo = new TransactionLocalRepository(userId);
  }

  // ── Loan CRUD ────────────────────────────────────────────

  /**
   * Create a loan and adjust the linked account balance.
   */
  async createLoan(
    data: CreatePayload<Loan> & { account_id?: UUID | null },
  ): Promise<Loan> {
    if (data.principal_cents <= 0) {
      throw new Error('Principal must be greater than zero');
    }

    const loan = await this.loanRepo.create({
      ...data,
      paid_cents: 0,
      completed_at: null,
    } as CreatePayload<Loan>);

    // Link the loan to a person profile so the people list stays accurate.
    if (!data.person_id) {
      try {
        const person = await new PersonService(this.userId).ensurePersonForLoan(
          data.contact_name,
          data.contact_phone ?? null,
        );
        if (person) {
          await this.loanRepo.update(loan.id, { person_id: person.id } as Parameters<
            typeof this.loanRepo.update
          >[1]);
          loan.person_id = person.id;
        }
      } catch {
        // Person linking is best-effort; the loan remains usable via contact fields.
      }
    }

    // Adjust account balance if an account is linked
    if (data.account_id) {
      await this.applyLoanEffect(data.account_id, data.type, data.principal_cents);
    }

    return loan;
  }

  /**
   * Update a loan and adjust account balances.
   * Reverses the old financial effect, then applies the new one.
   */
  async updateLoan(
    id: UUID,
    updates: {
      contact_name?: string;
      contact_phone?: string | null;
      person_id?: UUID | null;
      type?: LoanType;
      principal_cents?: number;
      interest_rate?: number;
      currency?: string;
      description?: string | null;
      loan_date?: string;
      due_date?: string | null;
      account_id?: UUID | null;
    },
  ): Promise<Loan> {
    const original = await this.loanRepo.getById(id);
    if (!original) throw new Error('Loan not found');

    const newType = updates.type ?? original.type;
    const newPrincipal = updates.principal_cents ?? original.principal_cents;
    const newAccountId = updates.account_id !== undefined ? updates.account_id : original.account_id;
    const oldAccountId = original.account_id;

    if (newPrincipal <= 0) {
      throw new Error('Principal must be greater than zero');
    }

    // Reverse old effect on old account
    if (oldAccountId) {
      await this.reverseLoanEffect(oldAccountId, original.type, original.principal_cents);
    }

    // Apply new effect on new account
    if (newAccountId) {
      try {
        await this.applyLoanEffect(newAccountId, newType, newPrincipal);
      } catch (err) {
        // Rollback old account reversal before re-throwing
        if (oldAccountId) {
          await this.applyLoanEffect(oldAccountId, original.type, original.principal_cents);
        }
        throw err;
      }
    }

    // Update the loan record
    const updated = await this.loanRepo.update(id, {
      contact_name: updates.contact_name,
      contact_phone: updates.contact_phone,
      type: newType,
      principal_cents: newPrincipal,
      interest_rate: updates.interest_rate,
      currency: updates.currency,
      description: updates.description,
      loan_date: updates.loan_date,
      due_date: updates.due_date,
      account_id: newAccountId,
    } as Parameters<typeof this.loanRepo.update>[1]);

    // Re-link the person when the contact identity changed and no explicit
    // person_id was supplied.
    if (updates.person_id === undefined) {
      const nameChanged =
        updates.contact_name !== undefined && updates.contact_name !== original.contact_name;
      const phoneChanged =
        updates.contact_phone !== undefined && updates.contact_phone !== original.contact_phone;
      if (nameChanged || phoneChanged) {
        try {
          const person = await new PersonService(this.userId).ensurePersonForLoan(
            updates.contact_name ?? original.contact_name,
            (updates.contact_phone ?? original.contact_phone) ?? null,
          );
          if (person) {
            await this.loanRepo.update(id, { person_id: person.id } as Parameters<
              typeof this.loanRepo.update
            >[1]);
            if (updated) updated.person_id = person.id;
          }
        } catch {
          // Best-effort linking.
        }
      }
    }

    return updated!;
  }

  /**
   * Delete a loan, reverse account balance, and delete all linked repayments.
   */
  async deleteLoan(id: UUID): Promise<void> {
    const loan = await this.loanRepo.getById(id);
    if (!loan) throw new Error('Loan not found');

    // Reverse account balance effect
    if (loan.account_id) {
      await this.reverseLoanEffect(loan.account_id, loan.type, loan.principal_cents);
    }

    // Delete all repayments and reverse their effects
    const payments = await this.paymentRepo.getAll({
      where: 'loan_id = ?',
      params: [id],
    });
    for (const payment of payments) {
      if (payment.account_id) {
        await this.reverseRepaymentEffect(payment.account_id, loan.type, payment.amount_cents);
      }
      await this.paymentRepo.softDelete(payment.id);
    }

    // Delete linked transactions
    const txs = await this.txRepo.getAll({
      where: 'loan_id = ?',
      params: [id],
    });
    for (const tx of txs) {
      await this.txRepo.softDelete(tx.id);
    }

    await this.loanRepo.softDelete(id);
  }

  // ── Repayment CRUD ───────────────────────────────────────

  /**
   * Record a repayment against a loan.
   */
  async recordRepayment(
    loanId: UUID,
    amountCents: number,
    accountId: UUID | null,
    paymentDate: string,
    description?: string | null,
  ): Promise<LoanPayment> {
    const loan = await this.loanRepo.getById(loanId);
    if (!loan) throw new Error('Loan not found');

    if (amountCents <= 0) {
      throw new Error('Repayment amount must be greater than zero');
    }

    const remaining = loan.principal_cents - loan.paid_cents;
    if (amountCents > remaining) {
      throw new Error('Repayment amount exceeds remaining balance');
    }

    // Create the payment record
    const now = new Date().toISOString();
    const payment: LoanPayment = {
      id: createUuid(),
      user_id: this.userId,
      loan_id: loanId,
      amount_cents: amountCents,
      payment_date: paymentDate,
      account_id: accountId,
      description: description ?? null,
      created_at: now,
      updated_at: now,
      deleted_at: null,
      sync_status: 'local' as SyncStatus,
    };

    await insertRow(TABLES.LOAN_PAYMENTS, {
      id: payment.id,
      user_id: payment.user_id,
      loan_id: payment.loan_id,
      amount_cents: payment.amount_cents,
      payment_date: payment.payment_date,
      account_id: payment.account_id,
      description: payment.description,
      created_at: payment.created_at,
      updated_at: payment.updated_at,
      deleted_at: null,
      sync_status: 'local',
    });

    // Adjust account balance
    if (accountId) {
      await this.applyRepaymentEffect(accountId, loan.type, amountCents);
    }

    // Update loan's paid_cents
    const newPaidCents = loan.paid_cents + amountCents;
    const isCompleted = newPaidCents >= loan.principal_cents;
    await this.loanRepo.update(loanId, {
      paid_cents: newPaidCents,
      completed_at: isCompleted ? now : null,
    } as Parameters<typeof this.loanRepo.update>[1]);

    // Create a linked transaction for record-keeping
    // category_id is null for repayment transactions (no category needed)
    const txType: TransactionType = loan.type === 'lent' ? 'income' : 'expense';
    const txAccountId = accountId ?? loan.account_id;
    if (txAccountId) {
      await this.txRepo.create({
        amount_cents: amountCents,
        type: txType,
        account_id: txAccountId,
        category_id: null,
        description: `Repayment: ${loan.contact_name}`,
        transaction_date: paymentDate,
        to_account_id: null,
        loan_id: loanId,
        receipt_path: null,
      } as Parameters<typeof this.txRepo.create>[0]);
    }

    return payment;
  }

  /**
   * Delete a repayment and reverse its financial effects.
   */
  async deleteRepayment(paymentId: UUID): Promise<void> {
    // Find payment using raw query since it needs loan_id context
    const database = await getDatabase();
    const row = await database.getFirstAsync<Record<string, unknown>>(
      `SELECT * FROM ${TABLES.LOAN_PAYMENTS} WHERE id = ? AND deleted_at IS NULL`,
      [paymentId],
    );
    if (!row) throw new Error('Repayment not found');

    const loanId = row.loan_id as UUID;
    const amountCents = row.amount_cents as number;
    const accountId = row.account_id as UUID | null;

    const loan = await this.loanRepo.getById(loanId);
    if (!loan) throw new Error('Loan not found');

    // Reverse account balance
    if (accountId) {
      await this.reverseRepaymentEffect(accountId, loan.type, amountCents);
    }

    // Reverse loan paid_cents
    const newPaidCents = Math.max(0, loan.paid_cents - amountCents);
    await this.loanRepo.update(loanId, {
      paid_cents: newPaidCents,
      completed_at: null,
    } as Parameters<typeof this.loanRepo.update>[1]);

    // Soft-delete the payment
    await this.paymentRepo.softDelete(paymentId);

    // Delete linked transaction
    const txs = await this.txRepo.getAll({
      where: 'loan_id = ?',
      params: [loanId],
    });
    const linkedTx = txs.find(
      (t) => t.amount_cents === amountCents && t.loan_id === loanId,
    );
    if (linkedTx) {
      await this.txRepo.softDelete(linkedTx.id);
    }
  }

  // ── Helpers ──────────────────────────────────────────────

  /** Apply loan creation effect: lent → decrease, taken → increase. */
  private async applyLoanEffect(
    accountId: UUID,
    type: LoanType,
    amountCents: number,
  ): Promise<void> {
    const account = await this.accountRepo.getById(accountId);
    if (!account) throw new Error('Account not found');

    const delta = type === 'lent' ? -amountCents : amountCents;
    const newBalance = account.balance_cents + delta;

    if (newBalance < 0) {
      throw new Error('Insufficient balance for this loan');
    }

    await this.accountRepo.update(accountId, { balance_cents: newBalance });
  }

  /** Reverse loan creation effect: lent → add back, taken → subtract back. */
  private async reverseLoanEffect(
    accountId: UUID,
    type: LoanType,
    amountCents: number,
  ): Promise<void> {
    const account = await this.accountRepo.getById(accountId);
    if (!account) return;

    const delta = type === 'lent' ? amountCents : -amountCents;
    await this.accountRepo.update(accountId, {
      balance_cents: account.balance_cents + delta,
    });
  }

  /** Apply repayment effect: lent → increase (I receive), taken → decrease (I pay). */
  private async applyRepaymentEffect(
    accountId: UUID,
    loanType: LoanType,
    amountCents: number,
  ): Promise<void> {
    const account = await this.accountRepo.getById(accountId);
    if (!account) throw new Error('Account not found');

    const delta = loanType === 'lent' ? amountCents : -amountCents;
    const newBalance = account.balance_cents + delta;

    if (newBalance < 0) {
      throw new Error('Insufficient balance for this repayment');
    }

    await this.accountRepo.update(accountId, { balance_cents: newBalance });
  }

  /** Reverse repayment effect: lent → decrease, taken → increase. */
  private async reverseRepaymentEffect(
    accountId: UUID,
    loanType: LoanType,
    amountCents: number,
  ): Promise<void> {
    const account = await this.accountRepo.getById(accountId);
    if (!account) return;

    const delta = loanType === 'lent' ? -amountCents : amountCents;
    await this.accountRepo.update(accountId, {
      balance_cents: account.balance_cents + delta,
    });
  }

  // ── Derived Status ───────────────────────────────────────

  /** Normalize the customer identity used for a single person/profile. */
  static normalizeCustomerKey(
    contactName: string,
    contactPhone?: string | null,
  ): string {
    const name = (contactName ?? '').trim().toLowerCase();
    const phone = (contactPhone ?? '').trim().toLowerCase();
    return `${name}|${phone}`;
  }

  /** Return the signed balance for all loans that belong to the same customer. */
  static getCustomerBalance(
    loans: Loan[],
    contactName: string,
    contactPhone?: string | null,
  ): number {
    const key = LoanService.normalizeCustomerKey(contactName, contactPhone);

    return loans.reduce((total, loan) => {
      if (LoanService.normalizeCustomerKey(loan.contact_name, loan.contact_phone) !== key) {
        return total;
      }

      const remaining = loan.principal_cents - loan.paid_cents;
      return total + (loan.type === 'lent' ? remaining : -remaining);
    }, 0);
  }

  /** Compute the derived status of a loan. */
  static getLoanStatus(loan: Loan): LoanStatus {
    if (loan.completed_at) return 'completed';
    if (loan.paid_cents > 0 && loan.paid_cents < loan.principal_cents) return 'partially_paid';
    if (loan.due_date && new Date(loan.due_date) < new Date()) return 'overdue';
    return 'active';
  }
}
