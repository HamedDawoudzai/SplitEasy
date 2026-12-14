// Synthetic demonstration data for local development.
//
// Every person, email address and expense below is fictional. Email addresses
// use the reserved example.com domain (RFC 2606). No real money is involved.
//
// Run with: npm run db:seed   (or as part of: npm run db:setup)
// Re-running the seed replaces the demo users' groups; other local accounts
// are left untouched.

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

export const DEMO_PASSWORD = "demo-password";

const people = {
  ava: { name: "Ava Demo", email: "ava@example.com" },
  ben: { name: "Ben Demo", email: "ben@example.com" },
  cleo: { name: "Cleo Demo", email: "cleo@example.com" },
  dev: { name: "Dev Demo", email: "dev@example.com" },
  eli: { name: "Eli Demo", email: "eli@example.com" },
};

// Same rule as lib/money.ts allocateEvenly: shares differ by at most one cent
// and sum exactly to the total.
function allocateEvenly(totalCents, parts) {
  const base = Math.floor(totalCents / parts);
  const remainder = totalCents - base * parts;
  return Array.from({ length: parts }, (_, i) => base + (i < remainder ? 1 : 0));
}

async function createGroup(name, description, creator, memberKeys, users) {
  return prisma.group.create({
    data: {
      name,
      description,
      createdById: users[creator].id,
      members: { create: memberKeys.map((k) => ({ userId: users[k].id })) },
    },
  });
}

async function addExpense(group, users, { description, amountCents, paidBy, splitWith, settled = [] }) {
  const shares = allocateEvenly(amountCents, splitWith.length);
  return prisma.expense.create({
    data: {
      description,
      amount: amountCents / 100,
      groupId: group.id,
      paidById: users[paidBy].id,
      splits: {
        create: splitWith.map((k, i) => ({
          userId: users[k].id,
          amount: shares[i] / 100,
          settled: settled.includes(k),
        })),
      },
    },
  });
}

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const users = {};
  for (const [key, p] of Object.entries(people)) {
    users[key] = await prisma.user.upsert({
      where: { email: p.email },
      update: { name: p.name, password: passwordHash },
      create: { ...p, password: passwordHash },
    });
  }

  // Remove groups previously created by the demo accounts (cascades to
  // memberships, expenses and splits).
  await prisma.group.deleteMany({
    where: { createdById: { in: Object.values(users).map((u) => u.id) } },
  });

  // 1. A weekend trip with uneven cent remainders and one settled share.
  const cabin = await createGroup(
    "Lakeside Cabin Weekend",
    "Fictional trip used to demonstrate equal splits with leftover cents.",
    "ava",
    ["ava", "ben", "cleo", "dev"],
    users
  );
  await addExpense(cabin, users, {
    description: "Cabin rental",
    amountCents: 100_000,
    paidBy: "ava",
    splitWith: ["ava", "ben", "cleo", "dev"],
    settled: ["ben"],
  });
  await addExpense(cabin, users, {
    description: "Groceries",
    amountCents: 10_000, // $100.00 / 3 -> 33.34, 33.33, 33.33
    paidBy: "ben",
    splitWith: ["ben", "cleo", "dev"],
  });
  await addExpense(cabin, users, {
    description: "Fuel",
    amountCents: 6_101,
    paidBy: "cleo",
    splitWith: ["ava", "cleo"],
  });

  // 2. A shared household with recurring costs.
  const flat = await createGroup(
    "Flat 4B Household",
    "Fictional shared flat.",
    "ben",
    ["ben", "cleo", "eli"],
    users
  );
  await addExpense(flat, users, {
    description: "Electricity (fictional bill)",
    amountCents: 14_299,
    paidBy: "eli",
    splitWith: ["ben", "cleo", "eli"],
  });
  await addExpense(flat, users, {
    description: "Cleaning supplies",
    amountCents: 2_750,
    paidBy: "ben",
    splitWith: ["ben", "cleo", "eli"],
  });

  // 3. Net balances +40, +30, +30, -60, -40. The baseline greedy solver in
  //    lib/balance.ts produces 4 transfers here, although the 3 original
  //    obligations already form a valid 3-transfer settlement.
  const club = await createGroup(
    "Board Game Club",
    "Fictional group whose balances show that greedy simplification is not always minimal.",
    "ava",
    ["ava", "ben", "cleo", "dev", "eli"],
    users
  );
  await addExpense(club, users, {
    description: "Venue deposit",
    amountCents: 4_000,
    paidBy: "ava",
    splitWith: ["eli"],
  });
  await addExpense(club, users, {
    description: "New board game",
    amountCents: 3_000,
    paidBy: "ben",
    splitWith: ["dev"],
  });
  await addExpense(club, users, {
    description: "Snacks",
    amountCents: 3_000,
    paidBy: "cleo",
    splitWith: ["dev"],
  });

  console.log(
    `Seeded ${Object.keys(users).length} fictional users and 3 groups. ` +
      `Sign in as ava@example.com with password "${DEMO_PASSWORD}".`
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
