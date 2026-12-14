import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { calculateBalances, calculateBalancesCents } from "@/lib/balance";
import { fromCents } from "@/lib/money";
import { formatCurrency } from "@/lib/utils";
import Link from "next/link";

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);
  if (!session) return null;

  const groups = await prisma.group.findMany({
    where: { members: { some: { userId: session.user.id } } },
    include: {
      members: { include: { user: true } },
      expenses: {
        include: { splits: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  // Totals cover every group the user belongs to; only the list below is
  // limited to the five most recent groups.
  let totalOwedCents = 0;
  let totalOweCents = 0;

  for (const group of groups) {
    const myBalance = calculateBalancesCents(group.expenses)[session.user.id] ?? 0;
    if (myBalance > 0) totalOwedCents += myBalance;
    if (myBalance < 0) totalOweCents -= myBalance;
  }
  const totalOwed = fromCents(totalOwedCents);
  const totalOwe = fromCents(totalOweCents);
  const recentGroups = groups.slice(0, 5);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">
          Welcome back, {session.user.name?.split(" ")[0]}
        </h1>
        <p className="text-gray-500 mt-1">Here&apos;s your expense overview</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border p-5">
          <p className="text-sm text-gray-500">Total owed to you</p>
          <p className="text-2xl font-bold text-green-600 mt-1">
            {formatCurrency(totalOwed)}
          </p>
        </div>
        <div className="bg-white rounded-xl border p-5">
          <p className="text-sm text-gray-500">You owe others</p>
          <p className="text-2xl font-bold text-red-500 mt-1">
            {formatCurrency(totalOwe)}
          </p>
        </div>
        <div className="bg-white rounded-xl border p-5">
          <p className="text-sm text-gray-500">Active groups</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{groups.length}</p>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900">Recent groups</h2>
          <Link
            href="/groups"
            className="text-sm text-indigo-600 hover:underline"
          >
            View all
          </Link>
        </div>

        {recentGroups.length === 0 ? (
          <div className="bg-white rounded-xl border p-8 text-center">
            <p className="text-gray-500 mb-4">No groups yet</p>
            <Link
              href="/groups/new"
              className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700"
            >
              Create your first group
            </Link>
          </div>
        ) : (
          <div className="grid gap-3">
            {recentGroups.map((group) => {
              const balances = calculateBalances(group.expenses);
              const myBalance = balances[session.user.id] ?? 0;
              return (
                <Link
                  key={group.id}
                  href={`/groups/${group.id}`}
                  className="bg-white rounded-xl border p-5 hover:border-indigo-300 transition-colors flex items-center justify-between"
                >
                  <div>
                    <p className="font-medium text-gray-900">{group.name}</p>
                    <p className="text-sm text-gray-500">
                      {group.members.length} member
                      {group.members.length !== 1 ? "s" : ""}
                    </p>
                  </div>
                  {myBalance !== 0 && (
                    <span
                      className={`text-sm font-semibold ${
                        myBalance > 0 ? "text-green-600" : "text-red-500"
                      }`}
                    >
                      {myBalance > 0 ? "+" : ""}
                      {formatCurrency(myBalance)}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
