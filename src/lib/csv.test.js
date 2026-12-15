import { expect, it } from "vitest";
import { readCsv, toCsv } from "./csv";

it("round-trips Canadian CSV data with fractional shares, commas and payment months", () => {
  const [row] = readCsv(
    'symbol,name,currency,shares,price,dividendRate,months\nry.to,"Royal, Inc.",CAD,1.75,33.2,1.1,4|1',
    [],
    false,
  );
  expect(row).toMatchObject({ symbol: "RY.TO", shares: 1.75, months: [1, 4] });
  expect(readCsv(toCsv([row]), [], false)[0]).toMatchObject({
    name: "Royal, Inc.",
    price: 33.2,
    dividendRate: 1.1,
  });
  expect(toCsv([{ ...row, name: "  =A1" }])).toContain("'  =A1");
});

it("validates the entire import, including existing and in-file duplicates", () => {
  for (const csv of [
    "symbol\nAAPL",
    "symbol,shares\nAAPL,1\naapl,2",
    "symbol,shares\nFAKE,1",
    "symbol,shares\nAAPL,0",
    "symbol,shares\nAAPL,1,2",
    "symbol,shares\nmsft,1",
  ]) {
    expect(() => readCsv(csv, [{ symbol: "MSFT" }], true)).toThrow();
  }
  expect(() => readCsv("symbol,shares,currency\nAAA,1,EUR", [], false)).toThrow();
  expect(() => readCsv("symbol,shares,currency,months\nAAA,1,USD,13", [], false)).toThrow();
  expect(() => readCsv("symbol,shares,currency,price\nAAA,1,USD,bad", [], false)).toThrow();
});

it("preserves eight-decimal fractions and small payouts through a CSV export", () => {
  const [row] = readCsv("symbol,shares,currency,dividendRate\nX,0.00000001,CAD,0.00000002", [], false);
  expect(readCsv(toCsv([row]), [], false)[0]).toMatchObject({ shares: 1e-8, dividendRate: 2e-8 });
});

it("uses only bundled prices in the demo", () => {
  expect(readCsv("symbol,shares,price\nAAPL,2,1", [], true)[0].price).toBeGreaterThan(1);
});
