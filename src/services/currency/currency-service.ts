import type { Currency } from '@/models';
import { CurrencyLocalRepository } from '@/repositories/local/currency-local-repository';
import type { UUID } from '@/types';

const USD_CODE = 'USD';

/**
 * Centralized currency service.
 * Handles conversions, lookups, and business rules for currencies.
 *
 * Convention:
 * - USD is the base currency with rate = 1
 * - Rate means: 1 USD = rate units of this currency
 * - Example: AFN rate = 70 → 1 USD = 70 AFN
 */
export class CurrencyService {
  private repo: CurrencyLocalRepository;

  constructor(userId: UUID) {
    this.repo = new CurrencyLocalRepository(userId);
  }

  /**
   * Convert an amount from a given currency to USD.
   * Example: 140 AFN with rate 70 → 2 USD (stored as 200 cents)
   */
  static convertToUSD(amountCents: number, rate: number): number {
    if (rate <= 0) return 0;
    return Math.round(amountCents / rate);
  }

  /**
   * Convert an amount from USD to a target currency.
   * Example: 2 USD (200 cents) with rate 70 → 140 AFN (14000 cents)
   */
  static convertFromUSD(amountCents: number, rate: number): number {
    return Math.round(amountCents * rate);
  }

  /**
   * Convert an amount from one currency to another using their rates.
   * All rates are relative to USD.
   * Example: 14000 AFN (rate=70) → EUR (rate=0.85) = 170 cents
   */
  static convertBetween(
    amountCents: number,
    fromRate: number,
    toRate: number,
  ): number {
    if (fromRate <= 0 || toRate <= 0) return 0;
    // Convert to USD first, then to target
    const usdAmount = amountCents / fromRate;
    return Math.round(usdAmount * toRate);
  }

  /**
   * Convert a map of currency-balances to a USD-equivalent total.
   * Example: { AFN: 700000, USD: 10000 } with AFN rate=70 → $200 total
   */
  static convertBalancesToUSDTotal(
    balances: Array<{ currency: string; balanceCents: number }>,
    currencies: Currency[],
  ): number {
    const rateMap = new Map<string, number>();
    for (const c of currencies) {
      rateMap.set(c.code, c.rate);
    }

    let totalUSDCents = 0;
    for (const b of balances) {
      const rate = rateMap.get(b.currency) ?? 1;
      totalUSDCents += CurrencyService.convertToUSD(b.balanceCents, rate);
    }
    return totalUSDCents;
  }

  /** Get all active currencies for the user. */
  async getActiveCurrencies(): Promise<Currency[]> {
    return this.repo.getActive();
  }

  /** Get all currencies (active + inactive) for the user. */
  async getAllCurrencies(): Promise<Currency[]> {
    return this.repo.getAll({ orderBy: 'is_base DESC, code ASC' });
  }

  /** Get a currency by code. */
  async getCurrencyByCode(code: string): Promise<Currency | null> {
    return this.repo.getByCode(code);
  }

  /** Get the rate for a currency code. Returns 1 if not found (treat unknown as USD). */
  async getRate(code: string): Promise<number> {
    const currency = await this.repo.getByCode(code);
    return currency?.rate ?? 1;
  }

  /** Create a new currency. Prevents duplicates and protects USD. */
  async createCurrency(
    data: { code: string; name: string; symbol: string; rate: number },
    userId: UUID,
  ): Promise<Currency> {
    const code = data.code.toUpperCase().trim();

    // Prevent duplicate
    const existing = await this.repo.getByCode(code);
    if (existing) {
      throw new Error(`Currency ${code} already exists`);
    }

    return this.repo.create({
      code,
      name: data.name.trim(),
      symbol: data.symbol.trim(),
      rate: data.rate,
      is_active: true,
      is_base: false,
    });
  }

  /** Update a currency. Protects USD base rate and active status. */
  async updateCurrency(
    id: UUID,
    data: { name?: string; symbol?: string; rate?: number; is_active?: boolean },
  ): Promise<Currency | null> {
    const currency = await this.repo.getById(id);
    if (!currency) return null;

    // Protect USD: cannot change rate from 1 or deactivate
    if (currency.is_base) {
      if (data.rate !== undefined && data.rate !== 1) {
        throw new Error('USD rate must always be 1');
      }
      if (data.is_active === false) {
        throw new Error('USD cannot be deactivated');
      }
    }

    // Prevent duplicate code if changing code
    return this.repo.update(id, data);
  }

  /** Soft-delete a currency. Cannot delete USD. */
  async deleteCurrency(id: UUID): Promise<void> {
    const currency = await this.repo.getById(id);
    if (!currency) throw new Error('Currency not found');
    if (currency.is_base) throw new Error('USD cannot be deleted');

    await this.repo.softDelete(id);
  }

  /**
   * Format a currency amount for display.
   * Uses the currency's symbol and locale-aware formatting.
   */
  static formatAmount(
    amountCents: number,
    currency: Currency,
    locale: string = 'en',
  ): string {
    const amount = amountCents / 100;
    const formatted = new Intl.NumberFormat(
      locale === 'en' ? 'en-US' : 'fa-AF',
      {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      },
    ).format(amount);

    // Put symbol before or after based on currency convention
    const symbolsBefore = ['$', '€', '£', '¥'];
    if (symbolsBefore.includes(currency.symbol)) {
      return `${currency.symbol}${formatted}`;
    }
    return `${formatted} ${currency.symbol}`;
  }
}
