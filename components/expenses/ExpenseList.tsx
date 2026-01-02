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
  const [deleting, setDeleting] = useState<string | null>(null);

  async function handleSettleMyShare(expenseId: string) {
    setSettling(expenseId);
    await fetch(`/api/expenses/${expenseId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ settleSplit: true }),
    });
    setSettling(null);
    router.refresh();
  }

  async function handleDelete(expenseId: string) {
    setDeleting(expenseId);
    await fetch(`/api/expenses/${expenseId}`, { method: "DELETE" });
    setDeleting(null);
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
        <h2 className="font-semibold text-gray-900">
          Expenses ({expenses.length})
        </h2>
      </div>
      <ul className="divide-y">
        {expenses.map((expense) => {
          const mySplit = expense.splits.find((s) => s.userId === currentUserId);
          const isPayer = expense.paidById === currentUserId;
          const allSettled = expense.splits.every((s) => s.settled);

          return (
            <li key={expense.id} className="p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-900 truncate">
                    {expense.description}
                  </p>
                  <p className="text-sm text-gray-500 mt-0.5">
                    Paid by{" "}
                    <span className="font-medium">
                      {isPayer ? "you" : expense.paidBy.name}
                    </span>{" "}
                    · {formatDate(expense.createdAt)}
                  </p>
                  {mySplit && !isPayer && (
                    <p
                      className={`text-xs mt-1 ${
                        mySplit.settled ? "text-green-600" : "text-red-500"
                      }`}
                    >
                      Your share: {formatCurrency(mySplit.amount)}{" "}
                      {mySplit.settled ? "· Settled" : "· Unsettled"}
                    </p>
                  )}
                </div>

                <div className="flex flex-col items-end gap-2 shrink-0">
                  <p className="font-semibold text-gray-900">
                    {formatCurrency(expense.amount)}
                  </p>
                  <div className="flex gap-2">
                    {mySplit && !mySplit.settled && !isPayer && (
                      <button
                        onClick={() => handleSettleMyShare(expense.id)}
                        disabled={settling === expense.id}
                        className="text-xs text-indigo-600 hover:underline disabled:opacity-50"
                      >
                        {settling === expense.id ? "…" : "Settle"}
                      </button>
                    )}
                    {isPayer && (
                      <button
                        onClick={() => handleDelete(expense.id)}
                        disabled={deleting === expense.id}
                        className="text-xs text-red-400 hover:underline disabled:opacity-50"
                      >
                        {deleting === expense.id ? "…" : "Delete"}
                      </button>
                    )}
                  </div>
                  {allSettled && (
                    <span className="text-xs text-green-600 bg-green-50 px-2 py-0.5 rounded-full">
                      All settled
                    </span>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
