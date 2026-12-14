// Money helpers.
//
// Amounts are still *stored* as Float dollars in the database (see
// prisma/schema.prisma). Every calculation in the application converts to
// integer cents first so that sums are exact, and converts back to dollars
// only for storage and display. Moving storage itself to integer minor units
// is tracked in ROADMAP.md (Milestone 1).

export const MAX_EXPENSE_CENTS = 100_000_000; // $1,000,000.00

/** Convert a dollar amount (at most two decimals) to integer cents. */
export function toCents(amount: number): number {
  if (!Number.isFinite(amount)) {
    throw new RangeError(`Invalid monetary amount: ${amount}`);
  }
  return Math.round(amount * 100);
}

/** Convert integer cents back to a dollar number. */
export function fromCents(cents: number): number {
  if (!Number.isSafeInteger(cents)) {
    throw new RangeError(`Cents must be a safe integer, got ${cents}`);
  }
  return cents / 100;
}

/** True when `amount` has no more than two decimal places. */
export function hasAtMostTwoDecimals(amount: number): boolean {
  if (!Number.isFinite(amount)) return false;
  const scaled = amount * 100;
  return Math.abs(scaled - Math.round(scaled)) < 1e-6;
}

/**
 * Split `totalCents` into `parts` integer shares that differ by at most one
 * cent and always sum exactly to `totalCents`. The leftover cents go to the
 * first participants in the given order, so the result is deterministic for a
 * given participant order.
 */
export function allocateEvenly(totalCents: number, parts: number): number[] {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError(`totalCents must be a non-negative integer, got ${totalCents}`);
  }
  if (!Number.isInteger(parts) || parts <= 0) {
    throw new RangeError(`parts must be a positive integer, got ${parts}`);
  }
  const base = Math.floor(totalCents / parts);
  const remainder = totalCents - base * parts;
  return Array.from({ length: parts }, (_, i) => base + (i < remainder ? 1 : 0));
}
