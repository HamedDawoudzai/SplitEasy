"use client";

import Link from "next/link";
import { signOut } from "next-auth/react";

interface NavbarProps {
  user: { name?: string | null; email?: string | null };
}

export function Navbar({ user }: NavbarProps) {
  return (
    <header className="bg-white border-b px-4 h-16 flex items-center justify-between">
      <Link href="/dashboard" className="font-bold text-indigo-600">SplitEasy</Link>
      <div className="flex items-center gap-4">
        <Link href="/groups" className="text-sm text-gray-600">Groups</Link>
        <span className="text-sm text-gray-600">{user.name}</span>
        <button onClick={() => signOut({ callbackUrl: "/" })} className="text-sm text-gray-500">
          Sign out
        </button>
      </div>
    </header>
  );
}
