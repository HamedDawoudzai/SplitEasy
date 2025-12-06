"use client";

import { useRouter } from "next/navigation";
import { formatCurrency, formatDate } from "@/lib/utils";
import type { Expense, User } from "@/types";

type ExpenseWithDetails = Expense & {
  paidBy: User;
  splits: { id: string; userId: string; amount: number; settled: boolean; user: User }[];
};

interface Props {
  expenses: ExpenseWithDetails[];
  currentUserId: string;
}

export function ExpenseList({ expenses, currentUserId }: Props) {
  const router = useRouter();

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
          const isPayer = expense.paidById === currentUserId;
          return (
            <li key={expense.id} className="p-5 flex justify-between">
              <div>
                <p className="font-medium text-gray-900">{expense.description}</p>
                <p className="text-sm text-gray-500 mt-0.5">
                  Paid by {isPayer ? "you" : expense.paidBy.name} · {formatDate(expense.createdAt)}
                </p>
              </div>
              <p className="font-semibold text-gray-900">{formatCurrency(expense.amount)}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
