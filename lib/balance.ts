export type Transaction = { from: string; to: string; amount: number };

export function calculateBalances(
  expenses: {
    paidById: string;
    splits: { userId: string; amount: number; settled: boolean }[];
  }[]
): Record<string, number> {
  const balances: Record<string, number> = {};

  for (const expense of expenses) {
    for (const split of expense.splits) {
      if (split.settled) continue;
      balances[expense.paidById] = (balances[expense.paidById] ?? 0) + split.amount;
      balances[split.userId] = (balances[split.userId] ?? 0) - split.amount;
    }
  }
  return balances;
}

export function simplifyDebts(balances: Record<string, number>): Transaction[] {
  const creditors = Object.entries(balances)
    .filter(([, v]) => v > 0.01)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => [k, v] as [string, number]);
  const debtors = Object.entries(balances)
    .filter(([, v]) => v < -0.01)
    .sort((a, b) => a[1] - b[1])
    .map(([k, v]) => [k, v] as [string, number]);

  const transactions: Transaction[] = [];

  let i = 0,
    j = 0;
  while (i < debtors.length && j < creditors.length) {
    const [debtor, debt] = debtors[i];
    const [creditor, credit] = creditors[j];
    const amount = Math.min(Math.abs(debt), credit);

    transactions.push({ from: debtor, to: creditor, amount: +amount.toFixed(2) });

    debtors[i][1] += amount;
    creditors[j][1] -= amount;

    if (Math.abs(debtors[i][1]) < 0.01) i++;
    if (Math.abs(creditors[j][1]) < 0.01) j++;
  }
  return transactions;
}
