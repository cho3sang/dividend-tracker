import { manualHolding } from "../lib/holdings";
import { number, validSymbol } from "../lib/finance";

// A static build has no implicit external dependency. Development uses the Vite proxy.
const base = (import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "/api" : "")).replace(/\/$/, "");
export const quotesEnabled = Boolean(base);

export function parseQuote(data, symbol, shares) {
  if (
    !data ||
    data.symbol !== symbol ||
    typeof data.updated !== "string" ||
    !Number.isFinite(Date.parse(data.updated)) ||
    !["CAD", "USD"].includes(data.currency) ||
    typeof data.name !== "string" ||
    data.source !== "yahoo" ||
    !["price", "dividendRate"].every((key) => data[key] === null || Number.isFinite(data[key]))
  )
    throw new Error("The quote could not be verified.");
  const row = manualHolding({ ...data, shares });
  return {
    ...row,
    source: "provider",
    updated: data.updated,
    forwardEps: number(data.forwardEps),
    history: parseEvents(data.history),
  };
}

export function parseEvents(history) {
  if (!Array.isArray(history)) return [];
  const date = (value) =>
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().startsWith(value)
      ? value
      : null;
  return history
    .map((event) => ({
      exDate: date(event?.exDate),
      payDate: date(event?.payDate),
      amount: number(event?.amount) > 0 ? number(event.amount) : null,
    }))
    .filter((event) => event.exDate || event.payDate);
}

export async function fetchHistory(input, signal) {
  const symbol = validSymbol(input);
  const response = await fetch(`${base}/dividends/${symbol}/history`, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
  });
  if (!response.ok) throw new Error("History unavailable.");
  const data = await response.json();
  if (data?.symbol !== symbol || !Array.isArray(data.history)) throw new Error("Invalid history.");
  return parseEvents(data.history);
}

// The server only needs symbols. Quantities and the payout schedules never leave the browser.
export async function fetchBatch(rows, signal) {
  const symbols = rows.map((row) => validSymbol(row.symbol));
  const response = await fetch(base + "/stocks/batch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ symbols }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
  });
  if (!response.ok) throw new Error("Batch unavailable.");
  const data = await response.json();
  if (!Array.isArray(data?.quotes)) throw new Error("Invalid batch.");
  const results = [];
  for (const row of rows) {
    const matches = data.quotes.filter((quote) => quote?.symbol === row.symbol);
    if (matches.length !== 1 || data.errors?.[row.symbol]) continue;
    try {
      const next = parseQuote(matches[0], row.symbol, row.shares);
      results.push({ ...next, months: row.months });
    } catch {
      // An invalid upstream record should not invalidate the rest of the batch.
    }
  }
  return results;
}

export async function fetchQuote(input, shares, signal) {
  const symbol = validSymbol(input);
  if (!quotesEnabled) throw new Error("Quotes are offline. Enter the values manually.");
  let response;
  try {
    response = await fetch(`${base}/stocks/${symbol}`, {
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000),
    });
  } catch {
    throw new Error("Quote service unavailable. Try again or enter the values manually.");
  }
  if (response.status === 404) throw new Error("No matching security. Check the ticker.");
  if (response.status === 429) throw new Error("Quote limit reached. Try again later.");
  if (!response.ok) throw new Error("The provider could not return a quote. Try again later.");
  const data = await response.json().catch(() => null);
  return parseQuote(data, symbol, shares);
}
