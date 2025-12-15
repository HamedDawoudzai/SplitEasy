import { getServerSession } from "next-auth";
import { notFound } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatCurrency, formatDate } from "@/lib/utils";
import { AddExpenseForm } from "@/components/expenses/AddExpenseForm";
import { AddMemberForm } from "@/components/groups/AddMemberForm";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function GroupDetailPage({ params }: Props) {
  const session = await getServerSession(authOptions);
  if (!session) return null;

  const { id } = await params;

  const group = await prisma.group.findFirst({
    where: { id, members: { some: { userId: session.user.id } } },
    include: {
      members: { include: { user: true } },
      expenses: {
        include: { paidBy: true, splits: { include: { user: true } } },
        orderBy: { createdAt: "desc" }, // newest first
      },
    },
  });

  if (!group) notFound();

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">{group.name}</h1>
        {group.description && <p className="text-gray-500 mt-1">{group.description}</p>}
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <div className="md:col-span-2 space-y-4">
          {group.expenses.length === 0 ? (
            <div className="bg-white border rounded-xl p-8 text-center">
              <p className="text-gray-500">No expenses yet.</p>
            </div>
          ) : (
            <div className="bg-white border rounded-xl">
              <div className="px-5 py-4 border-b">
                <h2 className="font-semibold">Expenses ({group.expenses.length})</h2>
              </div>
              <ul className="divide-y">
                {group.expenses.map((expense) => (
                  <li key={expense.id} className="p-5 flex justify-between">
                    <div>
                      <p className="font-medium">{expense.description}</p>
                      <p className="text-sm text-gray-500">
                        Paid by {expense.paidBy.name} · {formatDate(expense.createdAt)}
                      </p>
                    </div>
                    <p className="font-semibold">{formatCurrency(expense.amount)}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="bg-white border rounded-xl p-5">
            <h2 className="font-semibold mb-3">Members ({group.members.length})</h2>
            <ul className="space-y-2">
              {group.members.map((m) => (
                <li key={m.id} className="text-sm">{m.user.name}</li>
              ))}
            </ul>
            <div className="mt-4 pt-4 border-t">
              <AddMemberForm groupId={group.id} />
            </div>
          </div>
          <div className="bg-white border rounded-xl p-5">
            <h2 className="font-semibold mb-4">Add expense</h2>
            <AddExpenseForm
              groupId={group.id}
              members={group.members.map((m) => ({ id: m.userId, name: m.user.name }))}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
