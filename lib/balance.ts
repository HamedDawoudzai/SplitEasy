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
