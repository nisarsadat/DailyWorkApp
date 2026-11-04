import { PersonLocalRepository } from '@/repositories/local/person-local-repository';
import { LoanLocalRepository } from '@/repositories/local/loan-local-repository';
import { LoanPaymentLocalRepository } from '@/repositories/local/loan-payment-local-repository';
import type { Loan, LoanPayment, Person, PersonBalance } from '@/models';
import type { UUID, CreatePayload, UpdatePayload } from '@/types';

/** A statement line shown on a person's profile. */
export interface PersonStatementLine {
  id: UUID;
  /** 'lent' rows decrease the balance, 'borrowed' and 'repayment' rows move it the other way */
  kind: 'lent' | 'borrowed' | 'repayment';
  /** Direction shown to the user: money out of my pocket vs. money back in */
  direction: 'out' | 'in';
  amount_cents: number;
  currency: string;
  date: string;
  /** Related loan reference (description or loan date) */
  label: string;
  note: string | null;
  loan_id: UUID | null;
  loan_payment_id?: UUID | null;
}

/** Per-loan summary with derived progress for the profile screen. */
export interface PersonLoanSummary {
  loan: Loan;
  remaining_cents: number;
  paid_cents: number;
  progress: number;
}

/**
 * Person service — CRUD for people plus balance/statistics computation
 * that groups a person's loans into a single running balance.
 *
 * Sign convention: + balance = the person owes me (I lent money),
 * − balance = I owe the person (I borrowed money).
 */
export class PersonService {
  private personRepo: PersonLocalRepository;
  private loanRepo: LoanLocalRepository;
  private paymentRepo: LoanPaymentLocalRepository;
  private userId: UUID;

  constructor(userId: UUID) {
    this.userId = userId;
    this.personRepo = new PersonLocalRepository(userId);
    this.loanRepo = new LoanLocalRepository(userId);
    this.paymentRepo = new LoanPaymentLocalRepository(userId);
  }

  // ── Person CRUD ──────────────────────────────────────────

  async createPerson(data: CreatePayload<Person>): Promise<Person> {
    const name = (data.name ?? '').trim();
    if (!name) {
      throw new Error('Person name is required');
    }

    // Reuse an existing profile when name+phone match instead of duplicating.
    const existing = await this.findMatchingPerson(name, data.phone ?? null);
    if (existing) {
      return existing;
    }

    return this.personRepo.create({ ...data, name });
  }

  async updatePerson(id: UUID, updates: UpdatePayload<Person>): Promise<Person | null> {
    if (updates.name !== undefined && !updates.name.trim()) {
      throw new Error('Person name is required');
    }
    return this.personRepo.update(id, {
      ...updates,
      ...(updates.name !== undefined ? { name: updates.name.trim() } : {}),
    });
  }

  async deletePerson(id: UUID): Promise<void> {
    // Keep the loans — they keep working via their contact fields (person_id is nullable).
    await this.personRepo.softDelete(id);
  }

  async getPerson(id: UUID): Promise<Person | null> {
    return this.personRepo.getById(id);
  }

  async listPeople(): Promise<Person[]> {
    return this.personRepo.getAll({ orderBy: 'name COLLATE NOCASE ASC' });
  }

  /**
   * Find an existing person by normalized name + phone.
   * Falls back to name-only match when the new person has no phone.
   */
  async findMatchingPerson(name: string, phone: string | null): Promise<Person | null> {
    const people = await this.personRepo.getAll();
    const normalizedName = PersonService.normalizeName(name);
    const normalizedPhone = PersonService.normalizePhone(phone);

    const exact = people.find(
      (p) =>
        PersonService.normalizeName(p.name) === normalizedName &&
        PersonService.normalizePhone(p.phone) === normalizedPhone,
    );
    if (exact) return exact;

    if (!normalizedPhone) {
      return (
        people.find((p) => PersonService.normalizeName(p.name) === normalizedName) ?? null
      );
    }
    return null;
  }

  /**
   * Resolve (or lazily create) the person profile a loan belongs to.
   * Used when loans are created without an explicit person_id.
   */
  async ensurePersonForLoan(
    contactName: string,
    contactPhone: string | null,
  ): Promise<Person | null> {
    const name = (contactName ?? '').trim();
    if (!name) return null;

    const existing = await this.findMatchingPerson(name, contactPhone);
    if (existing) return existing;

    return this.personRepo.create({
      name,
      phone: (contactPhone ?? '').trim() || null,
      notes: null,
    });
  }

  // ── Balance & statistics ─────────────────────────────────

  /**
   * Compute the aggregate balance + statistics for a person from their loans.
   * Mixed currencies are grouped per currency; the "primary" currency
   * (largest absolute balance) is returned as the headline balance.
   */
  async getPersonBalance(personId: UUID): Promise<PersonBalance> {
    const loans = await this.listPersonLoans(personId);
    return PersonService.computeBalance(loans);
  }

  /**
   * Pure balance computation from a set of loans (same-person, single currency
   * per group). Exported as a static so the UI can reuse it for lists.
   */
  static computeBalance(loans: Loan[]): PersonBalance {
    const empty = (currency: string): PersonBalance => ({
      balance_cents: 0,
      currency,
      lent_remaining_cents: 0,
      borrowed_remaining_cents: 0,
      open_loans: 0,
      completed_loans: 0,
      total_lent_cents: 0,
      total_borrowed_cents: 0,
      total_paid_back_cents: 0,
      total_returned_cents: 0,
    });

    // Group by currency so mixed-currency people get a correct per-currency balance.
    const byCurrency = new Map<string, Loan[]>();
    for (const loan of loans) {
      const list = byCurrency.get(loan.currency) ?? [];
      list.push(loan);
      byCurrency.set(loan.currency, list);
    }

    let best: PersonBalance | null = null;
    for (const [currency, currencyLoans] of byCurrency) {
      const summary = empty(currency);
      for (const loan of currencyLoans) {
        const remaining = Math.max(0, loan.principal_cents - loan.paid_cents);
        const isCompleted = Boolean(loan.completed_at) || remaining === 0;
        if (isCompleted) {
          summary.completed_loans += 1;
        } else {
          summary.open_loans += 1;
        }

        if (loan.type === 'lent') {
          summary.total_lent_cents += loan.principal_cents;
          summary.total_paid_back_cents += Math.min(loan.paid_cents, loan.principal_cents);
          summary.lent_remaining_cents += remaining;
          summary.balance_cents += remaining;
        } else {
          summary.total_borrowed_cents += loan.principal_cents;
          summary.total_returned_cents += Math.min(loan.paid_cents, loan.principal_cents);
          summary.borrowed_remaining_cents += remaining;
          summary.balance_cents -= remaining;
        }
      }

      if (
        !best ||
        Math.abs(summary.balance_cents) > Math.abs(best.balance_cents) ||
        (best.balance_cents === 0 &&
          summary.balance_cents === 0 &&
          summary.total_lent_cents + summary.total_borrowed_cents >
            best.total_lent_cents + best.total_borrowed_cents)
      ) {
        best = summary;
      }
    }

    return best ?? empty('AFN');
  }

  /** All active loans linked to a person (newest first). */
  async listPersonLoans(personId: UUID): Promise<Loan[]> {
    const all = await this.loanRepo.getAll({ orderBy: 'loan_date DESC' });
    return all.filter((loan) => loan.person_id === personId);
  }

  /** Per-loan summaries with derived progress for the profile screen. */
  async getPersonLoanSummaries(personId: UUID): Promise<PersonLoanSummary[]> {
    const loans = await this.listPersonLoans(personId);
    return loans.map((loan) => {
      const paid = Math.min(loan.paid_cents, loan.principal_cents);
      const remaining = Math.max(0, loan.principal_cents - paid);
      return {
        loan,
        paid_cents: paid,
        remaining_cents: remaining,
        progress: loan.principal_cents > 0 ? paid / loan.principal_cents : 0,
      };
    });
  }

  // ── Statement (profile activity) ─────────────────────────

  /**
   * Build a chronological statement for a person by merging loan events and
   * repayments into signed, running-balance lines.
   */
  async getPersonStatement(personId: UUID): Promise<PersonStatementLine[]> {
    const loans = await this.listPersonLoans(personId);
    const loanIds = new Set(loans.map((l) => l.id));

    const payments: LoanPayment[] = [];
    for (const loanId of loanIds) {
      const rows = await this.paymentRepo.getAll({
        where: 'loan_id = ?',
        params: [loanId],
        orderBy: 'payment_date ASC',
      });
      payments.push(...rows);
    }

    const lines: PersonStatementLine[] = [];

    for (const loan of loans) {
      lines.push({
        id: `loan-${loan.id}`,
        kind: loan.type,
        direction: loan.type === 'lent' ? 'out' : 'in',
        amount_cents: loan.principal_cents,
        currency: loan.currency,
        date: loan.loan_date,
        label:
          loan.type === 'lent'
            ? `Loan given — ${loan.contact_name}`
            : `Loan taken — ${loan.contact_name}`,
        note: loan.description ?? null,
        loan_id: loan.id,
      });
    }

    const loanById = new Map(loans.map((l) => [l.id, l] as const));
    for (const payment of payments) {
      const loan = payment.loan_id ? loanById.get(payment.loan_id) : undefined;
      if (!loan) continue;
      lines.push({
        id: `payment-${payment.id}`,
        kind: 'repayment',
        // Repaying a lent loan = money in; repaying a borrowed loan = money out.
        direction: loan.type === 'lent' ? 'in' : 'out',
        amount_cents: payment.amount_cents,
        currency: loan.currency,
        date: payment.payment_date,
        label: loan.type === 'lent' ? 'Repayment received' : 'Repayment paid',
        note: payment.description ?? null,
        loan_id: loan.id,
        loan_payment_id: payment.id,
      });
    }

    lines.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    return lines;
  }

  /**
   * Running balance timeline (oldest → newest) for mini charts/sparklines.
   * Each entry is the balance after the event at that date.
   */
  async getRunningBalance(personId: UUID): Promise<{ date: string; balance_cents: number }[]> {
    const loans = await this.listPersonLoans(personId);
    const balance = PersonService.computeBalance(loans);
    const statement = await this.getPersonStatement(personId);

    const chronological = [...statement].reverse();
    let running = 0;
    return chronological.map((line) => {
      if (line.currency === balance.currency) {
        running += line.direction === 'out' ? -line.amount_cents : line.amount_cents;
      }
      return { date: line.date, balance_cents: running };
    });
  }

  // ── Normalization helpers ────────────────────────────────

  /** Normalize a person name for matching (trim + lowercase). */
  static normalizeName(name: string): string {
    return (name ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  /** Normalize a phone for matching (strip spaces/dashes/plus). */
  static normalizePhone(phone: string | null | undefined): string {
    return (phone ?? '').replace(/[\s\-()+]/g, '').trim().toLowerCase();
  }
}
