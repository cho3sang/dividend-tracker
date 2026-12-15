import { describe, expect, it } from "vitest";
import { analyse, convert, distribution, number, quantity, total, uniqueSymbol } from "./finance";
import { initialDemo } from "../data/demo";

const mixed = [
  { symbol: "US", currency: "USD", shares: 2, price: 50, dividendRate: 2, months: [3, 6, 9, 12] },
  { symbol: "CA", currency: "CAD", shares: 5, price: 5, dividendRate: 0.2, months: [2] },
];

describe("position accounting", () => {
  it("converts income and value before weighting the yield", () => {
    const result = analyse(mixed, "CAD", 1.25);
    expect(result).toMatchObject({ value: 150, annual: 6, monthly: 0.5, weightedYield: 0.04 });
    expect(result.rows[0].weight).toBeCloseTo(125 / 150);
    expect(analyse(mixed, "USD", 1.25).value).toBe(120);
    expect(convert(100, "CAD", "USD", 1.25)).toBe(80);
  });

  it("weights a non-paying position by value rather than averaging ticker yields", () => {
    const result = analyse([mixed[0], { ...mixed[1], dividendRate: 0 }], "CAD", 1.25);
    // USD 100 at 4% and CAD 25 at 0% generate CAD 5 on CAD 150, not a 2% average.
    expect(result.weightedYield).toBeCloseTo(5 / 150, 12);
    expect(result.complete).toBe(true);
  });

  it("keeps unconverted positions out of totals and disables partial yields", () => {
    expect(analyse(mixed, "CAD", null)).toMatchObject({
      value: 25,
      annual: 1,
      complete: false,
      priced: 1,
      weightedYield: null,
    });
    expect(convert(3, null, "CAD", 1.2)).toBeNull();
    expect(convert(5, "USD", "CAD", 0)).toBeNull();
  });

  it("keeps zero distinct from missing data", () => {
    for (const value of [null, undefined, " ", false, "N/A", Infinity, NaN]) expect(number(value)).toBeNull();
    expect(total([0, null])).toBe(0);
    const unknown = { ...mixed[1], dividendRate: null };
    expect(analyse([unknown], "CAD").annual).toBeNull();
    expect(analyse([{ ...unknown, dividendRate: 0 }], "CAD").weightedYield).toBe(0);
  });

  it("keeps sub-cent payouts on fractional shares until display", () => {
    const small = { ...mixed[1], shares: quantity("0.001"), dividendRate: 3 };
    expect(analyse([small, small], "CAD").annual).toBe(0.006);
    for (const input of ["", -1, "1.123456789", 0, "1e20"]) expect(() => quantity(input)).toThrow();
  });

  it("assigns income only to scheduled months", () => {
    const months = distribution(analyse(mixed, "CAD", 1.25).rows);
    expect(months[0].amount).toBe(0);
    expect(months[1].amount).toBe(1);
    expect(months[2].amount).toBe(1.25);
    const demo = analyse(initialDemo, "CAD", 1.35);
    expect(total(distribution(demo.rows).map((m) => m.amount))).toBeCloseTo(demo.annual);
  });

  it("rejects invalid tickers and case-insensitive duplicates", () => {
    expect(uniqueSymbol(" ry.to ", [])).toBe("RY.TO");
    expect(uniqueSymbol("BRK-B", [])).toBe("BRK-B");
    for (const input of ["", "us ", "A/A", "BAD.", "A B", "A?"])
      expect(() => uniqueSymbol(input, mixed)).toThrow();
  });
});
