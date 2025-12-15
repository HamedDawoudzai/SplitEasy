"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Member { id: string; name: string; }
interface Props { groupId: string; members: Member[]; }

export function AddExpenseForm({ groupId, members }: Props) {
  const router = useRouter();
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await fetch(`/api/groups/${groupId}/expenses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description, amount: parseFloat(amount) }),
    });
    setDescription("");
    setAmount("");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div>
        <label className="block text-xs font-medium text-gray-700 mb-1">Description</label>
        <input type="text" value={description} onChange={(e) => setDescription(e.target.value)}
          required className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
          placeholder="Dinner, Uber, Groceries…" />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-700 mb-1">Amount ($)</label>
        <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)}
          required min="0.01" title="Amount must be greater than zero" step="0.01"
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" placeholder="0.00" />
      </div>
      <p className="text-xs text-gray-400">Split equally among {members.length} members</p>
      <button type="submit" className="w-full bg-indigo-600 text-white py-2 rounded-lg text-sm">
        Add expense
      </button>
    </form>
  );
}
