import { fromCents, toCents } from "./money";

export type Transaction = { from: string; to: string; amount: number };

type ExpenseForBalance = {
  paidById: string;
  splits: { userId: string; amount: number; settled: boolean }[];
};

/**
 * Net position of every participant in integer cents, derived from unsettled
 * splits. Positive = is owed money, negative = owes money. The values always
 * sum to exactly zero.
 */
export function calculateBalancesCents(expenses: ExpenseForBalance[]): Record<string, number> {
  const balances: Record<string, number> = {};

  for (const expense of expenses) {
    for (const split of expense.splits) {
      if (split.settled) continue;
      const cents = toCents(split.amount);
      balances[expense.paidById] = (balances[expense.paidById] ?? 0) + cents;
      balances[split.userId] = (balances[split.userId] ?? 0) - cents;
    }
  }
  return balances;
}

/** Same as calculateBalancesCents, expressed in dollars for display. */
export function calculateBalances(expenses: ExpenseForBalance[]): Record<string, number> {
  const cents = calculateBalancesCents(expenses);
  return Object.fromEntries(Object.entries(cents).map(([id, c]) => [id, fromCents(c)]));
}

/**
 * Baseline greedy settlement: repeatedly match the largest remaining debtor
 * with the largest remaining creditor. Operates on integer cents.
 *
 * Guarantees: every participant's net position is exactly cleared and at most
 * (number of non-zero participants - 1) transfers are produced.
 * Not guaranteed: the minimum number of transfers. See ROADMAP.md.
 */
export function simplifyDebtsCents(balances: Record<string, number>): Transaction[] {
  const byAmountThenId = (a: [string, number], b: [string, number]) =>
    b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);

  const creditors = Object.entries(balances)
    .filter(([, v]) => v > 0)
    .map(([k, v]) => [k, v] as [string, number])
    .sort(byAmountThenId);
  const debtors = Object.entries(balances)
    .filter(([, v]) => v < 0)
    .map(([k, v]) => [k, -v] as [string, number])
    .sort(byAmountThenId);

  const transactions: Transaction[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i][1], creditors[j][1]);
    transactions.push({ from: debtors[i][0], to: creditors[j][0], amount });
    debtors[i][1] -= amount;
    creditors[j][1] -= amount;
    if (debtors[i][1] === 0) i++;
    if (creditors[j][1] === 0) j++;
  }
  return transactions;
}

/** Dollar-denominated wrapper around simplifyDebtsCents. */
export function simplifyDebts(balances: Record<string, number>): Transaction[] {
  const cents = Object.fromEntries(Object.entries(balances).map(([id, v]) => [id, toCents(v)]));
  return simplifyDebtsCents(cents).map((t) => ({ ...t, amount: fromCents(t.amount) }));
}
