import { getServerSession } from "next-auth";
import { notFound } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function GroupDetailPage({ params }: Props) {
  const session = await getServerSession(authOptions);
  if (!session) return null;

  const { id } = await params;

  const group = await prisma.group.findFirst({
    where: { id, members: { some: { userId: session.user.id } } },
    include: { members: { include: { user: true } } },
  });

  if (!group) notFound(); // returns 404

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{group.name}</h1>
      {group.description && <p className="text-gray-500">{group.description}</p>}
      <div>
        <h2 className="font-semibold mb-2">Members ({group.members.length})</h2>
        <ul className="space-y-1">
          {group.members.map((m) => (
            <li key={m.id} className="text-sm text-gray-700">{m.user.name}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
