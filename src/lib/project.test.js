import { expect, it } from "vitest";
import { project } from "./project";

const base = {
  initial: 1000,
  contribution: 0,
  years: 1,
  target: 11,
  yieldRate: 12,
  priceGrowth: 0,
  dividendGrowth: 0,
};
it("pays, then reinvests once per month and reaches the target at month ten", () => {
  const result = project(base, true);
  expect(result.value).toBeCloseTo(1000 * 1.01 ** 12);
  expect(result.reinvested).toBeCloseTo(result.value - 1000);
  expect(result.monthly).toBeCloseTo(result.value / 100);
  expect(result.reached).toBe(10);
  expect(result.cash).toBe(0);
});
it("keeps cash outside the price-only return", () => {
  const result = project({ ...base, priceGrowth: 10 }, false);
  expect(result.value).toBeCloseTo(1100);
  expect(result.cash).toBeCloseTo(120);
  expect(result.annual).toBeCloseTo(120);
  expect(result.reinvested).toBe(0);
  expect(result.reached).toBeNull();
});
it("does not accrue dividends on month-end contributions until the following month", () => {
  const result = project({ ...base, initial: 0, contribution: 100 }, false);
  expect(result.contributions).toBe(1200);
  expect(result.cash).toBeCloseTo(66);
  expect(result.monthly).toBeCloseTo(12);
  expect(result.reached).toBe(11);
});
it("handles cuts, an existing income target and a zero-yield investment", () => {
  const cut = project({ ...base, dividendGrowth: -10, target: 8 }, false);
  expect(cut.annual).toBeCloseTo(108);
  expect(cut.reached).toBe(0);
  expect(project({ ...base, yieldRate: 0 }, true).reinvested).toBe(0);
});
it("stops an extreme combination of yield, growth and price decline before values overflow", () => {
  expect(() =>
    project(
      {
        ...base,
        yieldRate: 25,
        dividendGrowth: 25,
        priceGrowth: -25,
        years: 50,
      },
      true,
    ),
  ).toThrow(/range/);
});

it("rejects unbounded inputs and impossible horizons", () => {
  for (const bad of [{ years: 0.5 }, { initial: -1 }, { priceGrowth: Infinity }, { target: null }])
    expect(() => project({ ...base, ...bad }, true)).toThrow();
});
