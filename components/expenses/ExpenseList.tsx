"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatCurrency, formatDate } from "@/lib/utils";
import type { Expense, ExpenseSplit, User } from "@/types";

type ExpenseWithDetails = Expense & {
  paidBy: User;
  splits: (ExpenseSplit & { user: User })[];
};

interface Props {
  expenses: ExpenseWithDetails[];
  currentUserId: string;
}

export function ExpenseList({ expenses, currentUserId }: Props) {
  const router = useRouter();
  const [settling, setSettling] = useState<string | null>(null);

  async function handleSettle(expenseId: string) {
    setSettling(expenseId);
    await fetch(`/api/expenses/${expenseId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ settleSplit: true }),
    });
    setSettling(null);
    router.refresh();
  }

  if (expenses.length === 0) {
    return (
      <div className="bg-white rounded-xl border p-8 text-center">
        <p className="text-gray-500">No expenses yet. Add the first one!</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border">
      <div className="px-5 py-4 border-b">
        <h2 className="font-semibold text-gray-900">Expenses ({expenses.length})</h2>
      </div>
      <ul className="divide-y">
        {expenses.map((expense) => {
          const mySplit = expense.splits.find((s) => s.userId === currentUserId);
          const isPayer = expense.paidById === currentUserId;
          return (
            <li key={expense.id} className="p-5 flex justify-between items-start">
              <div>
                <p className="font-medium text-gray-900">{expense.description}</p>
                <p className="text-sm text-gray-500 mt-0.5">
                  Paid by {isPayer ? "you" : expense.paidBy.name} · {formatDate(expense.createdAt)}
                </p>
                {mySplit && !isPayer && (
                  <p className={`text-xs mt-1 ${mySplit.settled ? "text-green-600" : "text-red-500"}`}>
                    Your share: {formatCurrency(mySplit.amount)} {mySplit.settled ? "· Settled" : "· Unsettled"}
                  </p>
                )}
              </div>
              <div className="flex flex-col items-end gap-2">
                <p className="font-semibold text-gray-900">{formatCurrency(expense.amount)}</p>
                {mySplit && !mySplit.settled && !isPayer && (
                  <button onClick={() => handleSettle(expense.id)} disabled={settling === expense.id}
                    className="text-xs text-indigo-600 hover:underline disabled:opacity-50">
                    {settling === expense.id ? "…" : "Settle"}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
