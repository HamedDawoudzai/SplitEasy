"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Something went wrong");
      return;
    }
    router.push("/login");
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4 p-8 bg-white border rounded-xl">
        <h1 className="text-xl font-bold">Create account</h1>
        {error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded px-3 py-2">{error}</div>}
        <input type="text" value={name} onChange={(e) => setName(e.target.value)}
          required placeholder="Your name" className="w-full border rounded px-3 py-2 text-sm" />
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
          required placeholder="Email" className="w-full border rounded px-3 py-2 text-sm" />
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
          required placeholder="Password" className="w-full border rounded px-3 py-2 text-sm" />
        <button type="submit" className="w-full bg-indigo-600 text-white py-2 rounded text-sm">Create account</button>
        <p className="text-sm text-center">
          Already have an account? <Link href="/login" className="text-indigo-600">Sign in</Link>
        </p>
      </form>
    </div>
  );
}
