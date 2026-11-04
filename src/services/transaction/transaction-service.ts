import { TransactionLocalRepository } from '@/repositories/local/transaction-local-repository';
import { AccountLocalRepository } from '@/repositories/local/account-local-repository';
import type { Transaction, TransactionType } from '@/models';
import type { UUID, CreatePayload } from '@/types';

/**
 * Transaction service — handles all financial logic for transactions.
 * Keeps balance adjustment rules outside of UI screens and hooks.
 *
 * Rules:
 * - Income: account.balance += amount
 * - Expense: account.balance -= amount
 * - Edit: reverse old effect, then apply new effect
 * - Delete: reverse the original effect
 * - Expenses must not cause negative balance
 */
export class TransactionService {
  private txRepo: TransactionLocalRepository;
  private accountRepo: AccountLocalRepository;

  constructor(userId: UUID) {
    this.txRepo = new TransactionLocalRepository(userId);
    this.accountRepo = new AccountLocalRepository(userId);
  }

  /**
   * Create a transaction and adjust the account balance.
   */
  async createTransaction(
    data: CreatePayload<Transaction>,
  ): Promise<Transaction> {
    const account = await this.accountRepo.getById(data.account_id);
    if (!account) throw new Error('Account not found');

    if (data.amount_cents <= 0) {
      throw new Error('Amount must be greater than zero');
    }

    const delta = data.type === 'income' ? data.amount_cents : -data.amount_cents;
    const newBalance = account.balance_cents + delta;

    /*
     * Validate before writing anything.
     *
     * The balance check used to run *after* the insert, so a rejected expense
     * still left the transaction row behind while the account balance stayed
     * untouched — a record in every list and total that no balance reflected.
     */
    if (newBalance < 0) {
      throw new Error('Insufficient balance for this expense');
    }

    const transaction = await this.txRepo.create(data);

    try {
      await this.accountRepo.update(account.id, {
        balance_cents: newBalance,
      });
    } catch (err) {
      // A transaction whose balance change did not land must not survive.
      await this.txRepo.softDelete(transaction.id).catch(() => undefined);
      throw err;
    }

    return transaction;
  }

  /**
   * Update a transaction and adjust the account balance.
   * Reverses the old financial effect, then applies the new one.
   */
  async updateTransaction(
    id: UUID,
    updates: {
      amount_cents?: number;
      type?: TransactionType;
      account_id?: UUID;
      category_id?: UUID | null;
      description?: string | null;
      transaction_date?: string;
    },
  ): Promise<Transaction> {
    const original = await this.txRepo.getById(id);
    if (!original) throw new Error('Transaction not found');

    if (updates.amount_cents !== undefined && updates.amount_cents <= 0) {
      throw new Error('Amount must be greater than zero');
    }

    const newAmount = updates.amount_cents ?? original.amount_cents;
    const newType = updates.type ?? original.type;
    const newAccountId = updates.account_id ?? original.account_id;

    // Reverse old effect on original account
    const oldAccount = await this.accountRepo.getById(original.account_id);
    if (oldAccount) {
      const oldDelta =
        original.type === 'income'
          ? -original.amount_cents
          : original.amount_cents;
      await this.accountRepo.update(oldAccount.id, {
        balance_cents: oldAccount.balance_cents + oldDelta,
      });
    }

    // Apply new effect on new account
    const newAccount = await this.accountRepo.getById(newAccountId);
    if (!newAccount) throw new Error('Target account not found');

    const newDelta = newType === 'income' ? newAmount : -newAmount;
    const finalBalance = newAccount.balance_cents + newDelta;

    if (finalBalance < 0) {
      // Rollback the old-account reversal before throwing
      if (oldAccount) {
        const rollbackDelta =
          original.type === 'income'
            ? original.amount_cents
            : -original.amount_cents;
        await this.accountRepo.update(oldAccount.id, {
          balance_cents: oldAccount.balance_cents + rollbackDelta,
        });
      }
      throw new Error('Insufficient balance for this expense');
    }

    await this.accountRepo.update(newAccount.id, {
      balance_cents: finalBalance,
    });

    // Update the transaction record
    const updated = await this.txRepo.update(id, {
      amount_cents: newAmount,
      type: newType,
      account_id: newAccountId,
      category_id: updates.category_id ?? original.category_id,
      description: updates.description !== undefined ? updates.description : original.description,
      transaction_date: updates.transaction_date ?? original.transaction_date,
    });

    return updated!;
  }

  /**
   * Delete a transaction and reverse its financial effect on the account.
   */
  async deleteTransaction(id: UUID): Promise<void> {
    const transaction = await this.txRepo.getById(id);
    if (!transaction) throw new Error('Transaction not found');

    // Reverse the balance effect
    const account = await this.accountRepo.getById(transaction.account_id);
    if (account) {
      const delta =
        transaction.type === 'income'
          ? -transaction.amount_cents
          : transaction.amount_cents;
      await this.accountRepo.update(account.id, {
        balance_cents: account.balance_cents + delta,
      });
    }

    // Soft-delete the transaction
    await this.txRepo.softDelete(id);
  }
}
