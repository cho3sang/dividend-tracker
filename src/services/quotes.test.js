import { afterEach, expect, it, vi } from "vitest";
import { fetchQuote, parseQuote } from "./quotes";

const sample = {
  symbol: "XYZ",
  price: 14,
  currency: "CAD",
  dividendRate: null,
  name: "Test",
  source: "yahoo",
  updated: "2026-01-12T19:30:00Z",
  forwardEps: -2.03,
};
afterEach(() => vi.unstubAllGlobals());

it("preserves negative EPS and a missing payout while checking identity and units", () => {
  expect(parseQuote(sample, "XYZ", 1)).toMatchObject({
    dividendRate: null,
    forwardEps: -2.03,
    source: "provider",
  });
  for (const bad of [
    {},
    { ...sample, symbol: "OTHER" },
    { ...sample, price: Infinity },
    { ...sample, currency: "EUR" },
  ])
    expect(() => parseQuote(bad, "XYZ", 1)).toThrow();
});

it("handles errors without leaking upstream messages or trusting an HTML success", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(new Response("sensitive", { status: 429 }))
      .mockResolvedValueOnce(new Response("<html>Offline</html>"))
      .mockRejectedValueOnce(new Error("private")),
  );
  await expect(fetchQuote("XYZ", 1)).rejects.toThrow(/limit/);
  await expect(fetchQuote("XYZ", 1)).rejects.toThrow(/verified/);
  await expect(fetchQuote("XYZ", 1)).rejects.toThrow(/unavailable/);
});
