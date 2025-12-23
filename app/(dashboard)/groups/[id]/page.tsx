import { getServerSession } from "next-auth";
import { notFound } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { calculateBalances, simplifyDebts } from "@/lib/balance";
import { formatCurrency } from "@/lib/utils";
import { AddExpenseForm } from "@/components/expenses/AddExpenseForm";
import { ExpenseList } from "@/components/expenses/ExpenseList";
import { AddMemberForm } from "@/components/groups/AddMemberForm";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function GroupDetailPage({ params }: Props) {
  const session = await getServerSession(authOptions);
  if (!session) return null;

  const { id } = await params;

  const group = await prisma.group.findFirst({
    where: {
      id,
      members: { some: { userId: session.user.id } },
    },
    include: {
      members: { include: { user: true } },
      expenses: {
        include: {
          paidBy: true,
          splits: { include: { user: true } },
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!group) notFound();

  const balances = calculateBalances(group.expenses);
  const transactions = simplifyDebts(balances);

  const memberMap = Object.fromEntries(
    group.members.map((m) => [m.userId, m.user.name])
  );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">{group.name}</h1>
        {group.description && (
          <p className="text-gray-500 mt-1">{group.description}</p>
        )}
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <div className="md:col-span-2 space-y-6">
          <div className="bg-white rounded-xl border p-5">
            <h2 className="font-semibold text-gray-900 mb-4">Who owes who</h2>
            {transactions.length === 0 ? (
              <p className="text-sm text-gray-500">All settled up!</p>
            ) : (
              <ul className="space-y-2">
                {transactions.map((t, i) => (
                  <li key={i} className="flex items-center justify-between text-sm">
                    <span>
                      <span className="font-medium text-red-500">
                        {memberMap[t.from] ?? t.from}
                      </span>{" "}
                      owes{" "}
                      <span className="font-medium text-green-600">
                        {memberMap[t.to] ?? t.to}
                      </span>
                    </span>
                    <span className="font-semibold">{formatCurrency(t.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <ExpenseList
            expenses={group.expenses}
            currentUserId={session.user.id}
          />
        </div>

        <div className="space-y-4">
          <div className="bg-white rounded-xl border p-5">
            <h2 className="font-semibold text-gray-900 mb-3">
              Members ({group.members.length})
            </h2>
            <ul className="space-y-2">
              {group.members.map((m) => (
                <li key={m.id} className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-semibold">
                    {m.user.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-sm font-medium">{m.user.name}</p>
                    {(balances[m.userId] ?? 0) !== 0 && (
                      <p
                        className={`text-xs ${
                          (balances[m.userId] ?? 0) > 0
                            ? "text-green-600"
                            : "text-red-500"
                        }`}
                      >
                        {(balances[m.userId] ?? 0) > 0 ? "+" : ""}
                        {formatCurrency(balances[m.userId] ?? 0)}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-4 pt-4 border-t">
              <AddMemberForm groupId={group.id} />
            </div>
          </div>

          <div className="bg-white rounded-xl border p-5">
            <h2 className="font-semibold text-gray-900 mb-4">Add expense</h2>
            <AddExpenseForm
              groupId={group.id}
              members={group.members.map((m) => ({
                id: m.userId,
                name: m.user.name,
              }))}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
