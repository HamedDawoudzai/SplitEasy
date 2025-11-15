import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import Link from "next/link";

export default async function GroupsPage() {
  const session = await getServerSession(authOptions);
  if (!session) return null;

  const groups = await prisma.group.findMany({
    where: { members: { some: { userId: session.user.id } } },
    include: { members: { include: { user: true } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Groups</h1>
        <Link href="/groups/new" className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm">
          + New group
        </Link>
      </div>
      {groups.length === 0 ? (
        <p className="text-gray-500">No groups yet.</p>
      ) : (
        <div className="grid gap-4">
          {groups.map((group) => (
            <Link key={group.id} href={`/groups/${group.id}`}
              className="block bg-white border rounded-xl p-5 hover:border-indigo-300">
              <h2 className="font-semibold">{group.name}</h2>
              <p className="text-sm text-gray-500 mt-1">{group.members.length} member{group.members.length !== 1 ? "s" : ""}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
