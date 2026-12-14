"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Member {
  id: string;
  name: string;
}

interface Props {
  groupId: string;
  members: Member[];
}

export function AddExpenseForm({ groupId, members }: Props) {
  const router = useRouter();
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [participants, setParticipants] = useState<string[]>(() => members.map((m) => m.id));
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function toggleParticipant(id: string) {
    setParticipants((current) =>
      current.includes(id) ? current.filter((p) => p !== id) : [...current, id]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (participants.length === 0) {
      setError("Select at least one participant");
      return;
    }
    setLoading(true);
    setError("");

    const res = await fetch(`/api/groups/${groupId}/expenses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        description,
        amount: parseFloat(amount),
        // Preserve member order so leftover cents are assigned deterministically.
        splitWith: members.map((m) => m.id).filter((id) => participants.includes(id)),
      }),
    });

    const data = await res.json();
    setLoading(false);

    if (!res.ok) {
      setError(data.error ?? "Failed to add expense");
      return;
    }

    setDescription("");
    setAmount("");
    setParticipants(members.map((m) => m.id));
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {error && (
        <p className="text-xs text-red-500">{error}</p>
      )}

      <div>
        <label className="block text-xs font-medium text-gray-700 mb-1">
          Description
        </label>
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          required
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          placeholder="Dinner, Uber, Groceries…"
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-gray-700 mb-1">
          Amount ($)
        </label>
        <input
          type="number"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
          min="0.01"
          step="0.01"
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          placeholder="0.00"
        />
      </div>

      <fieldset>
        <legend className="block text-xs font-medium text-gray-700 mb-1">
          Split equally between
        </legend>
        <div className="space-y-1">
          {members.map((m) => (
            <label key={m.id} className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={participants.includes(m.id)}
                onChange={() => toggleParticipant(m.id)}
                className="rounded border-gray-300"
              />
              {m.name}
            </label>
          ))}
        </div>
        <p className="text-xs text-gray-400 mt-1">
          {participants.length} of {members.length} members selected
        </p>
      </fieldset>

      <button
        type="submit"
        disabled={loading}
        className="w-full bg-indigo-600 text-white py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
      >
        {loading ? "Adding…" : "Add expense"}
      </button>
    </form>
  );
}
