# SplitEasy

SplitEasy is a self-hosted web application for sharing expenses within groups.
Members record who paid for what, the cost is split between chosen members,
and the app shows each person's net balance and a suggested set of repayments.

It runs entirely on a local machine: local accounts, a local SQLite database,
no external services, and only fictional demonstration data. No real money is
moved. SplitEasy only records who owes whom.

The longer-term goal is to grow the repayment logic into a constraint-aware
settlement optimization engine; see [ROADMAP.md](ROADMAP.md). **That engine is
not implemented yet.** This README describes only what exists today.

## Current functionality

| Area | What exists today | Where |
| --- | --- | --- |
| Accounts | Registration and email/password sign-in (bcrypt hashes, JWT sessions via NextAuth credentials provider) | `app/api/register`, `app/api/auth/[...nextauth]`, `lib/auth.ts` |
| Groups | Create groups, list your groups, add members by email, remove members / delete groups through the API (refused while balances are outstanding) | `app/api/groups/**`, `app/(dashboard)/groups/**` |
| Expenses | Record an expense paid by the signed-in user and split it **equally** between selected members. Shares are allocated in integer cents and always add up to the total | `app/api/groups/[id]/expenses`, `lib/money.ts`, `components/expenses/AddExpenseForm.tsx` |
| Balances | Net balance per member per group, and totals across groups on the dashboard, computed in integer cents | `lib/balance.ts`, `app/(dashboard)/dashboard` |
| Suggested repayments | "Who owes who" list produced by a **greedy** debtor–creditor matching (baseline; not guaranteed minimal) | `lib/balance.ts` `simplifyDebtsCents` |
| Settlement | Each expense share has a `settled` flag. A participant marks their own share settled in the UI; the payer can mark all shares settled through the API. Deleting an expense with settled shares is refused | `app/api/expenses/[id]` |

Not implemented (see the roadmap): unequal or percentage splits, expense
editing, settlement records for the suggested transfers, partial payments,
cross-group netting, payment restrictions and capacities, transaction costs,
optimal or constrained settlement, and any audit ledger.

## Architecture

- **Next.js 15 (App Router) + React 19 + TypeScript.** Server components read
  from the database directly; mutations go through route handlers in
  `app/api/`.
- **Prisma 5 + SQLite** (`prisma/schema.prisma`, migrations in
  `prisma/migrations/`). Models: `User`, `Group`, `GroupMember`, `Expense`,
  `ExpenseSplit`. Amounts are stored as `Float` dollars. All arithmetic
  converts to integer cents (`lib/money.ts`); migrating the storage format is
  roadmap Milestone 1.
- **NextAuth 4** with a credentials provider only. No OAuth or email
  providers.
- **Tailwind CSS 4** for styling, using the system font stack. No web fonts,
  CDNs or remote images.
- **Zod** for request validation.

```
app/                 pages (landing, auth, dashboard, groups) and API route handlers
components/          client components (forms, expense list, navbar)
lib/                 auth config, Prisma client, money + balance logic
prisma/              schema, migrations, synthetic seed data
scripts/provision.sh one-time dependency + database provisioning
tests/               unit tests and API integration tests (Vitest)
types/               shared types and NextAuth session augmentation
```

## Requirements

- Node.js **20.19 or newer** (developed and verified with Node 22.15) and npm.
- macOS or Linux. Prisma downloads a query engine for the platform it is
  installed on (see "Offline use").

## Setup

```bash
bash scripts/provision.sh   # npm ci, create .env with a random secret, prisma generate, migrate, seed
npm run dev                 # http://localhost:3000
```

Sign in with a demo account: **ava@example.com** / **demo-password**. The
other demo accounts are ben@, cleo@, dev@ and eli@example.com, all with the
same password. All of them are fictional.

Manual equivalent of the provisioning script:

```bash
npm ci
cp .env.example .env        # then set NEXTAUTH_SECRET to a random string
npx prisma generate
npm run db:setup            # prisma migrate deploy + node prisma/seed.mjs
```

`npm run db:seed` reloads the demo data. It replaces groups created by the
demo accounts and leaves other local accounts alone. To start from an empty
database, delete `prisma/dev.db` and run `npm run db:setup` again.

### Demo data

`prisma/seed.mjs` creates five fictional users and three groups:

- **Lakeside Cabin Weekend:** uneven cent remainders ($100.00 split three
  ways) and an already-settled share.
- **Flat 4B Household:** a small recurring-cost group.
- **Board Game Club:** balances of +$40, +$30, +$30, −$60 and −$40. The
  current greedy algorithm suggests **4** repayments, although 3 suffice.
  This is the baseline limitation that the roadmap addresses.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / production server |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint (Next.js core-web-vitals + TypeScript rules) |
| `npm test` | Vitest: unit tests + API integration tests against a throw-away SQLite database (`prisma/test.db`) |
| `npm run verify` | typecheck + lint + test + build |
| `npm run db:setup` | Apply migrations and seed demo data |

## Tests

`npm test` runs 36 tests:

- `tests/money.test.ts`: cent conversion, two-decimal validation, and even
  allocation (conservation, at most one cent of difference between shares).
- `tests/balance.test.ts`: balances sum to zero, settled shares are ignored,
  and 500 seeded random instances confirm the greedy plan clears every balance
  with at most n−1 transfers. It also documents the counterexample where greedy
  is not minimal.
- `tests/api.test.ts`: the real route handlers against a migrated SQLite
  database. Covers registration and credential checks, authorization
  boundaries, membership, equal and subset splits, invalid input, settlement
  permissions, deletion guards, and persistence across database connections.

## Offline use

After a single provisioning run, nothing needs the network: development,
tests, `next build`, `next start` and the application itself.

- No runtime calls to external services. There are no OAuth providers, email
  services, payment processors, analytics, remote fonts or images, or AI
  services.
- `.env.example` sets `CHECKPOINT_DISABLE=1` (Prisma update check) and
  `NEXT_TELEMETRY_DISABLED=1`. Both are optional, and both tools tolerate
  being offline.
- **Provisioning needs either network access or warm caches.** `npm ci`
  needs the packages, either from the registry or from the local npm cache
  (`OFFLINE=1 bash scripts/provision.sh` uses `npm ci --offline`). Prisma's
  install step also needs the query and schema engine binaries for the
  **target** platform, either downloaded or already present in
  `~/.cache/prisma`. Run provisioning once on the target platform with network
  access (or with both caches pre-populated) before working offline. Copying
  `node_modules` between operating systems or CPU architectures will not work
  because of Prisma's native engine.

See [COMPLIANCE.md](COMPLIANCE.md) for how this was verified.

## License

SplitEasy's own source code is released under the [MIT License](LICENSE).
Third-party dependencies keep their own licenses; see
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
