# SplitEasy Roadmap: Constraint-Aware Settlement Optimization Engine

This document proposes future work. **Nothing in the "Proposed" sections is
implemented yet** unless it is explicitly listed under "Current state". The
estimates are engineering judgements, not commitments.

## 1. The central problem

> Given the outstanding obligations between participants, compute a set of
> payments that settles every balance **exactly**, respects **who is allowed
> to pay whom and how much**, and is **optimal (or measurably near-optimal)**
> for the chosen objective (fewest transfers, lowest cost, or a priority
> ordering of both). If no such payment set exists, say so and **explain
> why**.

### Formal model

- Participants `V`. Each has an integer net balance `b(v)` in cents:
  positive means they are owed money, negative means they owe. Within a
  settlement scope, `Σ b(v) = 0`.
- Permitted payment relationships `E ⊆ V × V`. Each edge `e` can have a
  capacity `u(e)`, a fixed charge `f(e)` (paid once if the edge is used) and a
  proportional cost `c(e)` per cent.
- Each participant can have a cap on total outgoing payments, `cap(v)`.
- A **settlement plan** is an integer amount `x(e) ≥ 0` for each edge such
  that, for every `v`: `Σ_out x − Σ_in x = −b(v)`, `x(e) ≤ u(e)`, and
  `Σ_out x ≤ cap(v)`.
- Candidate objectives:
  - fewest transfers: `|{e : x(e) > 0}|`
  - lowest cost: `Σ f(e)·[x(e) > 0] + c(e)·x(e)`
  - lexicographic combinations, e.g. lowest cost, then fewest transfers.

### Why it is hard (the parts that are not textbook CRUD)

1. **Minimizing transfers is NP-hard, even without constraints.** On a
   complete graph, the minimum number of transfers equals
   `k − p`, where `k` is the number of participants with non-zero balance
   and `p` is the largest number of disjoint zero-sum groups they can be
   partitioned into. Deciding whether one transfer can be saved (`p ≥ 2`)
   is already a subset-sum question: is there a proper subset whose
   balances sum to zero? The general problem is known to be strongly NP-hard
   via 3-PARTITION. Exact algorithms are exponential (an `O(2^k·k)`
   subset dynamic program is practical up to roughly 20–25 non-zero
   participants). Beyond that, heuristics plus lower bounds are needed.
2. **Greedy simplification is not optimal.** The app's current solver
   (largest debtor pays largest creditor) is a common approach. It guarantees
   at most `k − 1` transfers but can miss zero-sum groups. The seeded
   "Board Game Club" group has balances +40, +30, +30, −60, −40: greedy uses 4
   transfers where 3 suffice. This is reproduced in
   `tests/balance.test.ts`.
3. **Constraints turn it into a network-flow problem.** With restricted
   edges and capacities, it is no longer certain that any plan exists.
   Feasibility is a max-flow question (super-source → debtors → permitted
   edges → creditors → super-sink). Proportional costs make it a min-cost
   flow, which is solvable in polynomial time.
4. **Min-cost flow does not minimize the number of transfers.** Min-cost
   flow optimizes a linear objective, while counting non-zero edges (or
   paying a fixed fee per transfer) is a fixed-charge network flow problem.
   That problem is NP-hard and is naturally a mixed-integer program
   (`x(e) ≤ M·y(e)` with binary `y`). Choosing between exact
   branch-and-bound, an LP/MIP solver, and heuristics is a central design
   question.
5. **Infeasibility must be explained, not just reported.** By max-flow
   min-cut, an infeasible instance has a set `S` of participants whose
   combined debt exceeds what is allowed to leave `S`. Turning that cut into
   an actionable message is part of the engine. For example: "Dev and Eli owe
   $100 but may only pay Ava, whose cap is $60."
6. **Exactness and change over time.** Balances must be exact integers end
   to end. Plans must stay valid while expenses, constraints and partial
   payments keep arriving, and recomputing everything on every change does
   not scale to thousands of participants.

## 2. Current state (verified against the code, December 2026)

| Concern | Today | Limitation |
| --- | --- | --- |
| Money storage | `Expense.amount`, `ExpenseSplit.amount` are `Float` (`prisma/schema.prisma`) | Stored values are binary floating point; exactness depends on converting on every read (`lib/money.ts`) |
| Money arithmetic | Integer cents in `lib/money.ts`, `lib/balance.ts`; equal splits via `allocateEvenly` (largest-remainder by order) | Equal splits only; no configurable rounding policy; no currencies |
| Obligations | Derived on the fly from unsettled `ExpenseSplit` rows per group | No ledger, no audit trail, no reversals, no expense editing; balances are per group only (no netting across overlapping groups) |
| Settlement | Boolean `ExpenseSplit.settled`; debtor self-marks, payer can mark all (`app/api/expenses/[id]/route.ts`) | Settlement is per *expense share*, not per *suggested transfer*: a suggested "Dev pays Ava $40" cannot be recorded as such. No partial payments, no confirmation, no idempotency |
| Solver | `simplifyDebtsCents`: greedy largest-debtor/largest-creditor, deterministic tie-break, `O(k log k)` sort then `O(k)` merge | Not minimal; no notion of permitted edges, capacities or costs; no feasibility concept |
| Consistency | Route handlers do read-then-write without transactions (e.g. the deletion guards) | Races between concurrent requests are possible; no plan versioning |
| Tests | 36 Vitest tests (unit + API integration) | No solver benchmark or reference harness |

## 3. Proposed architecture

The engine is a **pure TypeScript library** (`lib/settlement/`) with no
database or framework dependencies, so it can be tested, benchmarked and
property-checked on its own. The Next.js app becomes one client of it.

```
               ┌──────────────────────── lib/settlement ───────────────────────┐
 ledger  ──►   │ ObligationGraph ─► Scope/components ─► Solver portfolio ─► Plan │ ─► validator
 (M1)          │  (M2)               (M2, M8)            greedy (M3)            │     (independent,
 constraints ► │                                         exact subset DP/B&B (M4)│      M3/M12)
 (M5)          │                                         flow / min-cost (M5)   │
               │                                         fixed-charge MIP (M6)  │ ─► explanation
               │                                         heuristics (M7)        │     (M10)
               └────────────────────────────────────────────────────────────────┘
 plan lifecycle (M9): versioned plans pinned to ledger version, idempotent execution
 UI (M11): graph view, plan comparison, constraint editor, diagnostics
```

Design rules:

- **Integer cents everywhere** inside the engine (`number` while values stay
  below `2^53`, or `bigint`; this is an open decision).
- **One independent validator** checks every plan from every solver:
  conservation per participant, only permitted edges, capacities, and integer
  positive amounts. Solvers are never trusted to validate themselves.
- **Deterministic output** for identical input and configuration: a stable
  participant ordering and seeded randomness in heuristics.
- **Every result carries metadata:** objective value, the best known lower
  bound, the optimality gap, the solver used, and the time spent.

## 4. Milestones

Each milestone lists its dependencies, acceptance criteria and an estimate.
Every milestone can be split into independently testable sessions of at least
3 hours; suggested splits are given.

### M1: Exact monetary storage and financial ledger (≈14 h)

- **Limitation:** Float columns; obligations exist only implicitly; settlement
  is a boolean; no audit trail.
- **Files:** `prisma/schema.prisma`, `lib/money.ts`, all route handlers,
  `prisma/seed.mjs`.
- **Work:** migrate amounts to integer cents (data migration with
  round-trip verification); introduce an append-only ledger of entries
  (expense allocation, settlement transfer, adjustment, reversal), with
  balances derived from it; configurable rounding policy for splits
  (largest remainder by order, payer absorbs, round-robin); unequal and
  percentage splits as allocation rules on top of the same primitive.
- **Alternatives:** full double-entry bookkeeping (each event as balanced
  debit and credit postings) versus a single-entry signed obligation log.
  Double-entry gives a free conservation check (`Σ postings = 0` per event),
  at the cost of more rows and more schema.
- **Guarantees:** every event conserves value; balances computed from the
  ledger equal balances recomputed from scratch.
- **Acceptance:** migration of a seeded database preserves every balance to
  the cent; property test: random allocation rules never create or lose a
  cent.
- **Sessions:** (a) schema + migration + money type, (b) ledger + derivation,
  (c) allocation rules + UI.

### M2: Obligation graph engine (≈10 h), depends on M1

- **Work:** build the obligation graph from ledger state for a chosen scope
  (one group, several groups, or everyone, with cross-group netting);
  aggregate to net balances; detect and cancel cycles in raw obligations;
  connected components of the permitted-payment graph; validation (zero sum
  per scope, isolated non-zero vertices).
- **Guarantees:** net balance per participant is invariant under cycle
  cancellation and component decomposition.
- **Acceptance:** randomized graphs with overlapping groups: net balances
  from the graph equal net balances from the ledger; components partition `V`.
- **Sessions:** (a) graph + aggregation + scope, (b) cycles + components +
  validation.

### M3: Baseline solver and reference harness (≈10 h), depends on M2

- **Work:** move the current greedy solver behind a common `Solver`
  interface; independent plan validator; instance format (JSON) and seeded
  generators (uniform, heavy-tailed, many-small-debts, planted zero-sum
  groups); a CLI harness that runs solver portfolios and reports transfers,
  cost, runtime and validity.
- **Guarantees:** every solver's output passes the validator or the harness
  fails.
- **Acceptance:** harness reproduces the greedy 4-vs-3 counterexample and
  runs 10,000 generated instances deterministically.

### M4: Exact minimum-transaction optimization (≈16 h), depends on M3

- **Work:** pre-processing (cancel equal and opposite pairs, split into
  components); exact subset DP for the maximum zero-sum partition
  (`O(2^k·k)`); branch-and-bound for larger `k` with pruning (balance
  bounds, symmetry breaking, memoisation of sub-multisets); construction of
  the actual transfers from a partition; lower bounds (e.g.
  `max(#debtors, #creditors)`, partial-partition bounds).
- **Guarantees:** optimal for every instance where the solver reports
  `optimal: true`; time and size limits are explicit.
- **Acceptance:** agrees with brute force on all instances with `k ≤ 10`;
  documented size limit at which a 1-second budget still proves optimality;
  greedy's excess over the optimum is measured.
- **Sessions:** (a) DP + reconstruction, (b) branch-and-bound + bounds,
  (c) benchmarking and limits.

### M5: Constraint-aware network flow solver (≈18 h), depends on M3

- **Work:** constraint model (forbidden or allowed edges, per-edge capacity,
  per-participant outgoing cap, proportional cost); feasibility via max-flow
  (Dinic or push-relabel); min-cost flow (successive shortest paths with
  potentials, or cost scaling) for the proportional-cost objective;
  extraction of integral plans.
- **Alternatives:** implement flow algorithms in-house (full control, no
  dependency) or wrap an existing library. Network simplex versus successive
  shortest path for the expected sizes.
- **Guarantees:** a feasible plan is returned if and only if one exists;
  the linear cost is optimal; integrality comes from integral capacities.
- **Acceptance:** cross-check against an LP formulation on small instances;
  instances with 1,000 participants and 10,000 permitted edges solve within a
  documented time budget.
- **Sessions:** (a) constraint model + max-flow feasibility, (b) min-cost
  flow, (c) integration with validator and harness.

### M6: Fixed-cost and multi-objective optimization (≈18 h), depends on M4 and M5

- **Work:** fixed-charge formulation (`x ≤ M·y`) solved by branch-and-bound
  over edge activation, with min-cost-flow relaxations as bounds;
  lexicographic objectives (e.g. minimize cost, then transfers within the
  optimal cost); weighted objectives; a Pareto front for small instances.
- **Open decision:** a self-written LP/branch-and-bound versus an
  offline-installable MIP solver (e.g. a WebAssembly build of an
  open-source solver), considering licensing, determinism and bundle size.
- **Guarantees:** proven optimum or a reported gap from a valid lower bound.
- **Acceptance:** matches exhaustive search on small instances; on cases
  where min-cost flow and minimum-transfer plans differ, both are produced and
  the trade-off is reported.
- **Sessions:** (a) formulation + bounding, (b) search + lexicographic,
  (c) evaluation.

**This is expected to be the hardest milestone**: it combines NP-hard
structure with capacities, and the quality of the bounds decides whether
exact solutions are practical at all.

### M7: Scalable settlement heuristics (≈14 h), depends on M4–M6

- **Work:** small zero-sum group detection (pairs and triples via hashing),
  then greedy on the remainder; large-neighbourhood search that repeatedly
  re-optimizes subsets with the exact solver; flow-based rounding for the
  constrained case.
- **Guarantees:** always feasible when the flow solver says feasible;
  reported gap against the best lower bound. No approximation ratio is
  claimed unless one is proven.
- **Acceptance:** on instances where the exact optimum is known, report the
  distribution of optimality gaps; for 1,000+ participants, beat or equal
  greedy on every generated instance within a time budget.

### M8: Incremental settlement planning (≈14 h), depends on M2, M5, M7

- **Work:** classify changes (new expense, settlement, constraint change);
  identify affected components; keep plans for unaffected components;
  warm-start flow solvers from the previous residual graph; local plan
  repair, with a fallback to full recomputation.
- **Guarantees:** the incremental result is always valid, and its objective
  is no worse than a full recomputation by more than a reported bound (or is
  identical when a component is re-solved exactly).
- **Acceptance:** replaying long random event streams, incremental and full
  recomputation agree on validity; measured speed-up as a function of
  graph size.

### M9: Partial settlement and plan consistency (≈14 h), depends on M1, M8

- **Work:** settlement records against plan transfers (full or partial);
  plans versioned and pinned to a ledger version; stale-plan detection when
  the ledger moves; idempotency keys on settlement execution; database
  transactions with optimistic concurrency for the read-then-write paths
  that exist today.
- **Guarantees:** a settlement is applied at most once; a stale plan is never
  executed silently; partial payments reduce outstanding obligations exactly.
- **Acceptance:** concurrent-request tests (duplicate submissions, an
  expense edit during plan execution) leave the ledger consistent.

### M10: Infeasibility detection and explanation (≈10 h), depends on M5

- **Work:** extract the minimum cut from max-flow as an infeasibility
  certificate; translate it into participant-level explanations; propose
  minimal relaxations (which cap or edge to change, and by how much) via a
  parametric flow or a small optimization.
- **Guarantees:** every "infeasible" verdict ships a certificate that an
  independent checker verifies.
- **Acceptance:** generated infeasible instances (capacity shortfall,
  unreachable creditor, disconnected components) each produce a verified
  certificate and a relaxation that makes the instance feasible.

### M11: Interactive settlement graph and analysis UI (≈12 h), depends on M3–M10

- **Work:** obligation and plan graph view (SVG, no external assets);
  side-by-side comparison of solvers on the current group; editor for payment
  restrictions and caps; display of explanations and diagnostics; recording
  settlements against plan transfers.
- **Acceptance:** browser walkthrough of the demo scenarios, including an
  infeasible one, using only local resources.

### M12: Property-based testing and performance engineering (≈10 h, plus testing inside every milestone)

- **Work:** shared generators; invariant suites (conservation, constraint
  satisfaction, determinism, validator agreement); benchmark runner that
  records size, edge density, runtime, memory, feasibility, transfer count,
  cost and optimality gap into reproducible reports.
- **Acceptance:** a single command reproduces the benchmark tables from a
  fixed seed.

### Effort summary

| Milestone | Estimate |
| --- | --- |
| M1 Ledger and exact money | 14 h |
| M2 Obligation graph | 10 h |
| M3 Baseline and harness | 10 h |
| M4 Exact minimum transfers | 16 h |
| M5 Constraint-aware flow | 18 h |
| M6 Fixed-cost and multi-objective | 18 h |
| M7 Heuristics | 14 h |
| M8 Incremental planning | 14 h |
| M9 Plan consistency | 14 h |
| M10 Infeasibility explanation | 10 h |
| M11 UI integration | 12 h |
| M12 Property testing and benchmarks | 10 h |
| **Total** | **≈160 h** (plausible range 130–200 h) |

The range reflects uncertainty in M4, M6 and M7: how far exact methods scale
is an empirical question that determines how much heuristic work is
worthwhile.

## 5. Correctness guarantees (target)

1. Money is exact: integer minor units in storage and computation.
2. Allocation conserves value: the shares of an expense sum to its total.
3. Every plan preserves each participant's net position exactly.
4. Within a scope, total debts equal total claims.
5. Completed settlements reduce outstanding obligations exactly, at most once.
6. No transfer uses a forbidden relationship or exceeds an edge capacity or a
   participant cap.
7. Infeasibility is reported with a verifiable certificate.
8. Stale plans are detected before execution.
9. Exact solvers return proven optima within documented size limits.
10. Heuristic results report their gap to a valid lower bound.
11. Identical inputs and configuration yield identical plans.

## 6. Failure cases the test suite must cover

- Uneven splits ($100 / 3) and many-way splits with remainders.
- Circular obligations (A→B→C→A) that should cancel.
- Disconnected payment graphs and isolated participants.
- Payment capacity below a participant's debt.
- Restrictions that leave a debtor unable to reach any creditor.
- Duplicate settlement submissions.
- Partial settlement followed by an edit to the underlying expense.
- Concurrent changes invalidating a plan during execution.
- Greedy using more transfers than optimal (already covered for the baseline).
- Instances large enough that exact search must time out and fall back.

## 7. Key acceptance test

For a generated instance with several hundred participants in overlapping
groups, with forbidden relationships, per-participant caps and per-transfer
fees, the engine either:

- returns a plan that the independent validator accepts, together with its
  objective value, lower bound and gap; or
- reports infeasibility with a min-cut certificate that the independent
  checker verifies, plus at least one minimal relaxation.

In both cases, ledger invariants hold before and after.

## 8. Open decisions

- `number` (safe below 2^53 cents) versus `bigint` inside the engine.
- Single-entry obligation log versus double-entry postings for the ledger.
- In-house LP/branch-and-bound versus an offline-installable MIP solver
  dependency.
- Settlement scope: per group only, or netting across overlapping groups
  (which changes who pays whom, and is a product decision).
- Default objective and its lexicographic order (cost versus number of
  transfers versus "keep payments within the group where the debt arose").
- How plans are pinned to ledger state (version counter versus content hash).
- Whether SQLite's write serialization is sufficient for plan execution, or
  explicit optimistic locking is needed.
