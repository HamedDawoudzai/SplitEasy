import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import Link from "next/link";

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);
  if (!session) return null;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">
        Welcome, {session.user.name?.split(" ")[0]}
      </h1>
      <Link href="/groups" className="text-indigo-600 hover:underline text-sm">
        View all your groups →
      </Link>
    </div>
  );
}
