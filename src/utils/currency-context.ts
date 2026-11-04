import type { Account, Currency } from '@/models';
import { CurrencyService } from '@/services/currency';

/**
 * Everything needed to express amounts held in different accounts' currencies
 * in one currency.
 *
 * The app is multi-currency by default (USD and AFN accounts ship together), so
 * any total that adds up transactions or balances from more than one account
 * has to convert first. Screens that summed raw cents and then labelled the
 * result with "the first account's currency" showed USD income as AFN — this
 * helper exists so they all convert, and all label with the base currency.
 */
export interface CurrencyContext {
  /** The currency every converted total is expressed in. */
  baseCurrency: string;
  /** Units per USD for a currency code; unknown codes are treated as USD. */
  rateOf: (code: string) => number;
  /** The currency an account holds, if the account is known. */
  currencyOfAccount: (accountId: string | undefined) => string | undefined;
  /** Convert an amount held in an account's currency into the base currency. */
  toBase: (amountCents: number, accountId: string | undefined) => number;
  /** Convert an amount already known to be in `code` into the base currency. */
  toBaseFrom: (amountCents: number, code: string) => number;
}

/** Build a {@link CurrencyContext} from the user's accounts and currencies. */
export function createCurrencyContext(
  accounts: Account[] = [],
  currencies: Currency[] = [],
): CurrencyContext {
  const rates = new Map<string, number>();
  for (const currency of currencies) rates.set(currency.code, currency.rate);

  const accountCurrency = new Map<string, string>();
  for (const account of accounts) accountCurrency.set(account.id, account.currency);

  const rateOf = (code: string) => rates.get(code) ?? 1;
  const currencyOfAccount = (accountId: string | undefined) =>
    accountId ? accountCurrency.get(accountId) : undefined;

  // USD is the base the app ships with; a user who marks another currency as
  // base gets their totals in that one, converted at its real rate.
  const baseCurrency = currencies.find((currency) => currency.is_base)?.code ?? 'USD';
  const baseRate = rateOf(baseCurrency);

  const toBaseFrom = (amountCents: number, code: string) => {
    if (code === baseCurrency) return amountCents;
    return CurrencyService.convertBetween(amountCents, rateOf(code), baseRate);
  };

  return {
    baseCurrency,
    rateOf,
    currencyOfAccount,
    toBase: (amountCents, accountId) =>
      toBaseFrom(amountCents, currencyOfAccount(accountId) ?? baseCurrency),
    toBaseFrom,
  };
}
