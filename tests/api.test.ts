// Integration tests for the API route handlers.
//
// The handlers run unmodified against a real SQLite database created from the
// committed migrations (tests/global-setup.ts). Only NextAuth's
// getServerSession is replaced, so each test can choose the signed-in user.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ userId: null as string | null }));

vi.mock("next-auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next-auth")>();
  return {
    ...actual,
    getServerSession: vi.fn(async () =>
      auth.userId ? { user: { id: auth.userId, name: "Test", email: "t@example.com" } } : null
    ),
  };
});

import { PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db";
import { authOptions } from "@/lib/auth";
import { calculateBalancesCents } from "@/lib/balance";
import * as registerRoute from "@/app/api/register/route";
import * as groupsRoute from "@/app/api/groups/route";
import * as groupRoute from "@/app/api/groups/[id]/route";
import * as membersRoute from "@/app/api/groups/[id]/members/route";
import * as expensesRoute from "@/app/api/groups/[id]/expenses/route";
import * as expenseRoute from "@/app/api/expenses/[id]/route";

const BASE = "http://localhost:3000";
let counter = 0;
const uniqueEmail = (name: string) => `${name}.${Date.now()}.${counter++}@example.com`;

function jsonRequest(path: string, method: string, body?: unknown) {
  return new Request(`${BASE}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
}
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

async function register(name: string) {
  const email = uniqueEmail(name.toLowerCase());
  const res = await registerRoute.POST(
    jsonRequest("/api/register", "POST", { name, email, password: "secret123" })
  );
  expect(res.status).toBe(201);
  const body = await res.json();
  return { id: body.id as string, email };
}

async function createGroupWith(ownerId: string, members: { email: string }[]) {
  auth.userId = ownerId;
  const res = await groupsRoute.POST(jsonRequest("/api/groups", "POST", { name: "Test group" }));
  expect(res.status).toBe(201);
  const group = await res.json();
  for (const m of members) {
    const r = await membersRoute.POST(
      jsonRequest(`/api/groups/${group.id}/members`, "POST", { email: m.email }),
      ctx(group.id)
    );
    expect(r.status).toBe(201);
  }
  return group.id as string;
}

async function addExpense(groupId: string, body: unknown) {
  return expensesRoute.POST(jsonRequest(`/api/groups/${groupId}/expenses`, "POST", body), ctx(groupId));
}

async function groupBalances(groupId: string) {
  const expenses = await prisma.expense.findMany({ where: { groupId }, include: { splits: true } });
  return calculateBalancesCents(expenses);
}

beforeEach(() => {
  auth.userId = null;
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("registration and authentication", () => {
  it("registers a user and stores only a password hash", async () => {
    const { email } = await register("Alice");
    const stored = await prisma.user.findUnique({ where: { email } });
    expect(stored?.password).not.toBe("secret123");
    expect(stored?.password.startsWith("$2")).toBe(true);
  });

  it("rejects duplicate emails and invalid input", async () => {
    const { email } = await register("Dup");
    const dup = await registerRoute.POST(
      jsonRequest("/api/register", "POST", { name: "Dup", email, password: "secret123" })
    );
    expect(dup.status).toBe(400);

    for (const body of [
      { name: "A", email: uniqueEmail("x"), password: "secret123" },
      { name: "Valid", email: "not-an-email", password: "secret123" },
      { name: "Valid", email: uniqueEmail("x"), password: "123" },
    ]) {
      expect((await registerRoute.POST(jsonRequest("/api/register", "POST", body))).status).toBe(400);
    }
    expect((await registerRoute.POST(jsonRequest("/api/register", "POST", "{bad json"))).status).toBe(400);
  });

  it("authorises correct credentials and refuses wrong ones", async () => {
    const { id, email } = await register("Login");
    const provider = authOptions.providers[0] as unknown as {
      options: { authorize: (c: Record<string, string>) => Promise<{ id: string } | null> };
    };
    const ok = await provider.options.authorize({ email, password: "secret123" });
    expect(ok?.id).toBe(id);
    expect(await provider.options.authorize({ email, password: "wrong-password" })).toBeNull();
    expect(await provider.options.authorize({ email: uniqueEmail("nobody"), password: "x" })).toBeNull();
  });
});

describe("authorization boundaries", () => {
  it("rejects unauthenticated requests", async () => {
    expect((await groupsRoute.GET()).status).toBe(401);
    expect((await groupsRoute.POST(jsonRequest("/api/groups", "POST", { name: "x" }))).status).toBe(401);
    expect((await addExpense("any", { description: "x", amount: 1 })).status).toBe(401);
  });

  it("hides groups from non-members", async () => {
    const owner = await register("Owner");
    const outsider = await register("Outsider");
    const groupId = await createGroupWith(owner.id, []);

    auth.userId = outsider.id;
    expect((await groupRoute.GET(jsonRequest(`/api/groups/${groupId}`, "GET"), ctx(groupId))).status).toBe(404);
    const list = await (await groupsRoute.GET()).json();
    expect(list.map((g: { id: string }) => g.id)).not.toContain(groupId);
    expect((await addExpense(groupId, { description: "x", amount: 5 })).status).toBe(403);
    expect(
      (
        await membersRoute.POST(
          jsonRequest(`/api/groups/${groupId}/members`, "POST", { email: outsider.email }),
          ctx(groupId)
        )
      ).status
    ).toBe(403);
  });
});

describe("group membership", () => {
  it("adds members, rejects duplicates and unknown users", async () => {
    const owner = await register("Owner");
    const friend = await register("Friend");
    const groupId = await createGroupWith(owner.id, [friend]);

    const again = await membersRoute.POST(
      jsonRequest(`/api/groups/${groupId}/members`, "POST", { email: friend.email }),
      ctx(groupId)
    );
    expect(again.status).toBe(400);

    const unknown = await membersRoute.POST(
      jsonRequest(`/api/groups/${groupId}/members`, "POST", { email: uniqueEmail("ghost") }),
      ctx(groupId)
    );
    expect(unknown.status).toBe(404);

    const group = await (await groupRoute.GET(jsonRequest("/", "GET"), ctx(groupId))).json();
    expect(group.members).toHaveLength(2);
  });
});

describe("expense allocation", () => {
  let owner: { id: string; email: string };
  let b: { id: string; email: string };
  let c: { id: string; email: string };
  let groupId: string;

  beforeAll(async () => {
    owner = await register("Payer");
    b = await register("Bea");
    c = await register("Cal");
    groupId = await createGroupWith(owner.id, [b, c]);
  });

  it("splits equally without creating or losing money", async () => {
    auth.userId = owner.id;
    const res = await addExpense(groupId, { description: "Dinner", amount: 10 });
    expect(res.status).toBe(201);
    const expense = await res.json();
    const shares = expense.splits.map((s: { amount: number }) => Math.round(s.amount * 100));
    expect(shares.sort()).toEqual([333, 333, 334]);
    expect(shares.reduce((x: number, y: number) => x + y, 0)).toBe(1000);
  });

  it("splits between a chosen subset of members", async () => {
    auth.userId = owner.id;
    const res = await addExpense(groupId, { description: "Taxi", amount: 25.01, splitWith: [owner.id, c.id] });
    expect(res.status).toBe(201);
    const expense = await res.json();
    expect(expense.splits.map((s: { userId: string }) => s.userId).sort()).toEqual([owner.id, c.id].sort());
    const total = expense.splits.reduce((x: number, s: { amount: number }) => x + Math.round(s.amount * 100), 0);
    expect(total).toBe(2501);
  });

  it("de-duplicates participants", async () => {
    auth.userId = owner.id;
    const res = await addExpense(groupId, { description: "Dup", amount: 9, splitWith: [b.id, b.id, c.id] });
    expect(res.status).toBe(201);
    expect((await res.json()).splits).toHaveLength(2);
  });

  it("rejects invalid expenses", async () => {
    auth.userId = owner.id;
    const outsider = await register("NotInGroup");
    const invalid = [
      { description: "", amount: 5 },
      { description: "x", amount: 0 },
      { description: "x", amount: -5 },
      { description: "x", amount: 1.005 },
      { description: "x", amount: 10_000_000 },
      { description: "x", amount: "12" },
      { description: "x", amount: 5, splitWith: [] },
      { description: "x", amount: 5, splitWith: [outsider.id] },
      { description: "x", amount: 5, splitWith: ["does-not-exist"] },
    ];
    for (const body of invalid) {
      const res = await addExpense(groupId, body);
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    expect((await addExpense(groupId, "{not json")).status).toBe(400);
  });

  it("keeps group balances summing to exactly zero", async () => {
    const balances = await groupBalances(groupId);
    expect(Object.values(balances).reduce((x, y) => x + y, 0)).toBe(0);
  });
});

describe("settlement recording", () => {
  it("lets a debtor settle their own share and only the payer settle all", async () => {
    const payer = await register("Payer");
    const debtorA = await register("DebtorA");
    const debtorB = await register("DebtorB");
    const groupId = await createGroupWith(payer.id, [debtorA, debtorB]);

    auth.userId = payer.id;
    const expense = await (await addExpense(groupId, { description: "Hotel", amount: 300 })).json();
    expect(await groupBalances(groupId)).toEqual({ [payer.id]: 20000, [debtorA.id]: -10000, [debtorB.id]: -10000 });

    auth.userId = debtorA.id;
    const settleOwn = await expenseRoute.PATCH(
      jsonRequest(`/api/expenses/${expense.id}`, "PATCH", { settleSplit: true }),
      ctx(expense.id)
    );
    expect(settleOwn.status).toBe(200);
    expect(await groupBalances(groupId)).toEqual({ [payer.id]: 10000, [debtorB.id]: -10000 });

    const settleAllByDebtor = await expenseRoute.PATCH(
      jsonRequest(`/api/expenses/${expense.id}`, "PATCH", { settleAll: true }),
      ctx(expense.id)
    );
    expect(settleAllByDebtor.status).toBe(403);

    const empty = await expenseRoute.PATCH(jsonRequest(`/api/expenses/${expense.id}`, "PATCH", {}), ctx(expense.id));
    expect(empty.status).toBe(400);

    // Deleting an expense with a settled share would discard a repayment.
    auth.userId = payer.id;
    const del = await expenseRoute.DELETE(jsonRequest(`/api/expenses/${expense.id}`, "DELETE"), ctx(expense.id));
    expect(del.status).toBe(409);

    const settleAll = await expenseRoute.PATCH(
      jsonRequest(`/api/expenses/${expense.id}`, "PATCH", { settleAll: true }),
      ctx(expense.id)
    );
    expect(settleAll.status).toBe(200);
    const after = await groupBalances(groupId);
    expect(Object.values(after).every((v) => v === 0)).toBe(true);
  });

  it("rejects settling in an expense where the caller has no share", async () => {
    const payer = await register("Payer");
    const a = await register("Ana");
    const bystander = await register("Bystander");
    const groupId = await createGroupWith(payer.id, [a, bystander]);
    auth.userId = payer.id;
    const expense = await (await addExpense(groupId, { description: "x", amount: 10, splitWith: [a.id] })).json();

    auth.userId = bystander.id;
    const res = await expenseRoute.PATCH(
      jsonRequest(`/api/expenses/${expense.id}`, "PATCH", { settleSplit: true }),
      ctx(expense.id)
    );
    expect(res.status).toBe(400);
  });
});

describe("deletion guards", () => {
  it("blocks removing a member or deleting a group with outstanding balances", async () => {
    const owner = await register("Owner");
    const friend = await register("Friend");
    const groupId = await createGroupWith(owner.id, [friend]);
    auth.userId = owner.id;
    const expense = await (await addExpense(groupId, { description: "x", amount: 20 })).json();

    const removeFriend = await membersRoute.DELETE(
      jsonRequest(`/api/groups/${groupId}/members?userId=${friend.id}`, "DELETE"),
      ctx(groupId)
    );
    expect(removeFriend.status).toBe(409);
    expect((await groupRoute.DELETE(jsonRequest("/", "DELETE"), ctx(groupId))).status).toBe(409);

    // Once everything is settled the group can be deleted, and the cascade
    // removes memberships, expenses and splits.
    await expenseRoute.PATCH(jsonRequest("/", "PATCH", { settleAll: true }), ctx(expense.id));
    expect((await groupRoute.DELETE(jsonRequest("/", "DELETE"), ctx(groupId))).status).toBe(200);
    expect(await prisma.groupMember.count({ where: { groupId } })).toBe(0);
    expect(await prisma.expenseSplit.count({ where: { expenseId: expense.id } })).toBe(0);
  });

  it("only lets the payer delete an unsettled expense", async () => {
    const owner = await register("Owner");
    const friend = await register("Friend");
    const groupId = await createGroupWith(owner.id, [friend]);
    auth.userId = owner.id;
    const expense = await (await addExpense(groupId, { description: "x", amount: 20 })).json();

    auth.userId = friend.id;
    expect((await expenseRoute.DELETE(jsonRequest("/", "DELETE"), ctx(expense.id))).status).toBe(404);
    auth.userId = owner.id;
    expect((await expenseRoute.DELETE(jsonRequest("/", "DELETE"), ctx(expense.id))).status).toBe(200);
  });
});

describe("persistence", () => {
  it("data written through the API is visible to a new database connection", async () => {
    const owner = await register("Persist");
    const groupId = await createGroupWith(owner.id, []);
    auth.userId = owner.id;
    await addExpense(groupId, { description: "Persisted", amount: 12.34 });

    const fresh = new PrismaClient();
    try {
      const expense = await fresh.expense.findFirst({ where: { groupId }, include: { splits: true } });
      expect(expense?.description).toBe("Persisted");
      expect(expense?.amount).toBe(12.34);
      expect(expense?.splits[0].amount).toBe(12.34);
    } finally {
      await fresh.$disconnect();
    }
  });
});
