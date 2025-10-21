"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const result = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });
    if (!result?.error) {
      router.push("/dashboard");
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center">
      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4 p-8 bg-white border rounded-xl">
        <h1 className="text-xl font-bold">Sign in</h1>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
          required placeholder="Email" className="w-full border rounded px-3 py-2 text-sm" />
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
          required placeholder="Password" className="w-full border rounded px-3 py-2 text-sm" />
        <button type="submit" className="w-full bg-indigo-600 text-white py-2 rounded text-sm">Sign in</button>
        <p className="text-sm text-center">
          No account? <Link href="/register" className="text-indigo-600">Sign up</Link>
        </p>
      </form>
    </div>
  );
}
