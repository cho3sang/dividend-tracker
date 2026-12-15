import { catalogue, initialDemo } from "../data/demo";
import { currencies, number, uniqueSymbol } from "./finance";
import { parseEvents } from "../services/quotes";

const keys = { demo: "dt:demo:1", personal: "dt:personal:1" };
const legacyKeys = ["dividend-tracker-stocks", "stocks"];

export function preference(key, fallback) {
  try {
    return localStorage.getItem("dt:" + key) ?? fallback;
  } catch {
    return fallback;
  }
}

export function remember(key, value) {
  try {
    localStorage.setItem("dt:" + key, value);
    return true;
  } catch {
    return false;
  }
}

// Load the FX value and its timestamp together. Corrupt preferences cannot imply parity.
export function savedRate() {
  const empty = { rate: null, updated: "" };
  try {
    const { rate, updated } = JSON.parse(preference("fx", "null"));
    if (
      !Number.isFinite(rate) ||
      rate < 0.01 ||
      rate > 100 ||
      typeof updated !== "string" ||
      !Number.isFinite(Date.parse(updated))
    )
      return empty;
    return { rate, updated };
  } catch {
    return empty;
  }
}

export function firstMode() {
  const selected = preference("mode", "");
  if (["demo", "personal"].includes(selected)) return selected;
  try {
    return [keys.personal, ...legacyKeys].some((key) => localStorage.getItem(key) !== null)
      ? "personal"
      : "demo";
  } catch {
    return "demo";
  }
}

function parseRows(raw, mode) {
  const saved = JSON.parse(raw);
  if (!Array.isArray(saved)) throw new Error("Invalid portfolio.");
  const rows = [];
  for (const item of saved) {
    const symbol = uniqueSymbol(item?.symbol, rows);
    const shares = number(item.shares);
    if (shares === null || shares < 0 || shares > 1e9) throw new Error("Invalid shares.");
    if (mode === "demo") {
      if (shares === 0) throw new Error("Invalid sample quantity.");
      const sample = catalogue.find((row) => row.symbol === symbol);
      if (!sample) throw new Error("Unknown sample.");
      rows.push({ ...sample, shares });
      continue;
    }
    const months = item.months ?? [];
    if (!Array.isArray(months) || months.some((m) => !Number.isInteger(m) || m < 1 || m > 12))
      throw new Error("Invalid schedule.");
    const price = number(item.price);
    const rate = number(item.dividendRate);
    rows.push({
      symbol,
      shares,
      name: typeof item.name === "string" ? item.name : symbol,
      currency: currencies.includes(item.currency) ? item.currency : null,
      price: price > 0 && price <= 1e9 ? price : null,
      dividendRate: rate !== null && rate >= 0 && rate <= 1e9 ? rate : null,
      forwardEps: number(item.forwardEps),
      months: [...new Set(months)],
      history: parseEvents(item.history),
      updated: typeof item.updated === "string" ? item.updated : null,
      source: item.source === "provider" ? "provider" : "manual",
    });
  }
  return rows;
}

// Read before rendering. Never write here, even on Strict Mode's second mount.
export function loadPortfolio(mode) {
  try {
    const original = localStorage.getItem(keys[mode]);
    if (original !== null) return { original, rows: parseRows(original, mode) };
    if (mode === "demo") return { original, rows: initialDemo };
    const previous = legacyKeys
      .map((key) => localStorage.getItem(key))
      .filter((raw) => raw !== null)
      .map((raw) => parseRows(raw, mode))
      .filter((rows) => rows.length);
    if (previous.length > 1) return { original, rows: [], choices: previous };
    return { original, rows: previous[0] ?? [] };
  } catch {
    return { rows: mode === "demo" ? initialDemo : [], blocked: true };
  }
}

// Only user actions write. Legacy records stay intact. Reject stale tabs.
export function savePortfolio(mode, state, rows) {
  const temporary = { ...state, choices: undefined, rows, unsaved: true };
  if (state.blocked) return temporary;
  const raw = JSON.stringify(mode === "demo" ? rows.map(({ symbol, shares }) => ({ symbol, shares })) : rows);
  try {
    if (localStorage.getItem(keys[mode]) !== state.original) return { ...temporary, blocked: true };
    localStorage.setItem(keys[mode], raw);
    return { rows, original: raw };
  } catch {
    return temporary;
  }
}
