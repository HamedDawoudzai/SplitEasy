"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function CreateGroupForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/groups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Failed to create group");
      return;
    }
    router.push(`/groups/${data.id}`);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && <p className="text-red-600 text-sm">{error}</p>}
      <div>
        <label className="block text-sm font-medium mb-1">Group name</label>
        <input type="text" value={name} onChange={(e) => setName(e.target.value)}
          required className="w-full border rounded-lg px-3 py-2 text-sm" placeholder="e.g. Spain trip" />
      </div>
      <button type="submit" className="w-full bg-indigo-600 text-white py-2 rounded-lg text-sm">
        Create group
      </button>
    </form>
  );
}
