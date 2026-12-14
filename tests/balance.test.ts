import { describe, expect, it } from "vitest";
import {
  calculateBalances,
  calculateBalancesCents,
  simplifyDebts,
  simplifyDebtsCents,
  type Transaction,
} from "@/lib/balance";

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

/** Apply transfers to balances; a valid plan leaves every balance at zero. */
function applyPlan(balances: Record<string, number>, plan: Transaction[]) {
  const result = { ...balances };
  for (const t of plan) {
    result[t.from] += t.amount;
    result[t.to] -= t.amount;
  }
  return result;
}

/** Small deterministic PRNG (mulberry32) so random cases are reproducible. */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("calculateBalances", () => {
  it("credits the payer and debits each participant", () => {
    const balances = calculateBalancesCents([
      {
        paidById: "a",
        splits: [
          { userId: "a", amount: 33.34, settled: false },
          { userId: "b", amount: 33.33, settled: false },
          { userId: "c", amount: 33.33, settled: false },
        ],
      },
    ]);
    expect(balances).toEqual({ a: 6666, b: -3333, c: -3333 });
  });

  it("ignores settled splits", () => {
    const balances = calculateBalances([
      {
        paidById: "a",
        splits: [
          { userId: "b", amount: 10, settled: true },
          { userId: "c", amount: 10, settled: false },
        ],
      },
    ]);
    expect(balances).toEqual({ a: 10, c: -10 });
  });

  it("sums exactly to zero where float addition would drift", () => {
    const expenses = Array.from({ length: 50 }, (_, i) => ({
      paidById: i % 2 ? "a" : "b",
      splits: [
        { userId: "c", amount: 0.1, settled: false },
        { userId: "d", amount: 0.2, settled: false },
      ],
    }));
    const balances = calculateBalancesCents(expenses);
    expect(sum(Object.values(balances))).toBe(0);
    expect(balances.c).toBe(-500);
    expect(balances.d).toBe(-1000);
  });
});

describe("simplifyDebts (baseline greedy)", () => {
  it("returns no transfers when everyone is even", () => {
    expect(simplifyDebts({ a: 0, b: 0 })).toEqual([]);
    expect(simplifyDebts({})).toEqual([]);
  });

  it("settles a simple three-person case", () => {
    const plan = simplifyDebts({ a: 20, b: -10, c: -10 });
    expect(plan).toHaveLength(2);
    expect(applyPlan({ a: 20, b: -10, c: -10 }, plan)).toEqual({ a: 0, b: 0, c: 0 });
  });

  it("is deterministic for ties", () => {
    const balances = { d: -500, c: -500, b: 500, a: 500 };
    expect(simplifyDebtsCents(balances)).toEqual(simplifyDebtsCents({ ...balances }));
    expect(simplifyDebtsCents(balances)).toEqual([
      { from: "c", to: "a", amount: 500 },
      { from: "d", to: "b", amount: 500 },
    ]);
  });

  it("clears every position with at most n-1 positive integer transfers (randomised)", () => {
    const random = rng(20261214);
    for (let trial = 0; trial < 500; trial++) {
      const n = 2 + Math.floor(random() * 12);
      const balances: Record<string, number> = {};
      let total = 0;
      for (let i = 0; i < n - 1; i++) {
        const v = Math.floor(random() * 20_001) - 10_000;
        balances[`p${i}`] = v;
        total += v;
      }
      balances[`p${n - 1}`] = -total;

      const plan = simplifyDebtsCents(balances);
      const nonZero = Object.values(balances).filter((v) => v !== 0).length;
      expect(plan.length).toBeLessThanOrEqual(Math.max(0, nonZero - 1));
      for (const t of plan) {
        expect(Number.isInteger(t.amount)).toBe(true);
        expect(t.amount).toBeGreaterThan(0);
        expect(balances[t.from]).toBeLessThan(0); // only debtors pay
        expect(balances[t.to]).toBeGreaterThan(0); // only creditors receive
      }
      expect(Object.values(applyPlan(balances, plan)).every((v) => v === 0)).toBe(true);
    }
  });

  it("is NOT always minimal: documented counterexample (greedy 4 vs optimal 3)", () => {
    // Same balances as the "Board Game Club" demo group in prisma/seed.mjs.
    const balances = { ava: 4000, ben: 3000, cleo: 3000, dev: -6000, eli: -4000 };
    const greedy = simplifyDebtsCents(balances);
    expect(greedy).toHaveLength(4);

    const optimal: Transaction[] = [
      { from: "eli", to: "ava", amount: 4000 },
      { from: "dev", to: "ben", amount: 3000 },
      { from: "dev", to: "cleo", amount: 3000 },
    ];
    expect(Object.values(applyPlan(balances, optimal)).every((v) => v === 0)).toBe(true);
    expect(optimal.length).toBeLessThan(greedy.length);
  });
});
