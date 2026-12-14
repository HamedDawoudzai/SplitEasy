import { describe, expect, it } from "vitest";
import { allocateEvenly, fromCents, hasAtMostTwoDecimals, toCents } from "@/lib/money";

describe("toCents / fromCents", () => {
  it("converts values that are inexact in binary floating point", () => {
    expect(toCents(0.1 + 0.2)).toBe(30);
    expect(toCents(19.99)).toBe(1999);
    expect(toCents(1.15)).toBe(115); // 1.15 * 100 === 114.99999999999999
    expect(fromCents(1999)).toBe(19.99);
  });

  it("rejects non-finite input", () => {
    expect(() => toCents(Number.NaN)).toThrow(RangeError);
    expect(() => toCents(Infinity)).toThrow(RangeError);
    expect(() => fromCents(1.5)).toThrow(RangeError);
  });
});

describe("hasAtMostTwoDecimals", () => {
  it.each([
    [10, true],
    [10.5, true],
    [19.99, true],
    [0.01, true],
    [10.001, false],
    [Number.NaN, false],
  ])("%s -> %s", (value, expected) => {
    expect(hasAtMostTwoDecimals(value)).toBe(expected);
  });
});

describe("allocateEvenly", () => {
  it("splits $100.00 three ways without losing a cent", () => {
    const shares = allocateEvenly(10_000, 3);
    expect(shares).toEqual([3334, 3333, 3333]);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(10_000);
  });

  it("splits $10.00 three ways (the original float bug produced 3 x 3.33 = 9.99)", () => {
    expect(allocateEvenly(1000, 3)).toEqual([334, 333, 333]);
  });

  it("conserves the total and keeps shares within one cent for many inputs", () => {
    for (let total = 0; total <= 2_000; total += 7) {
      for (let parts = 1; parts <= 13; parts++) {
        const shares = allocateEvenly(total, parts);
        expect(shares).toHaveLength(parts);
        expect(shares.reduce((a, b) => a + b, 0)).toBe(total);
        expect(Math.max(...shares) - Math.min(...shares)).toBeLessThanOrEqual(1);
      }
    }
  });

  it("rejects invalid arguments", () => {
    expect(() => allocateEvenly(100, 0)).toThrow(RangeError);
    expect(() => allocateEvenly(-1, 2)).toThrow(RangeError);
    expect(() => allocateEvenly(10.5, 2)).toThrow(RangeError);
  });
});
