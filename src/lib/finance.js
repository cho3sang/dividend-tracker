import Decimal from "decimal.js-light";

export const currencies = ["CAD", "USD"];
export const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const symbolPattern = /^[A-Z][A-Z0-9]{0,9}(?:[.-][A-Z0-9]{1,4}){0,2}$/;
export const ticker = (text) =>
  typeof text === "string" && /^[\x20-\x7E]+$/.test(text.trim()) ? text.trim().toUpperCase() : "";

// Treat blanks, booleans and placeholders as unknown. Keep an explicit zero.
export function number(value) {
  if (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value.trim())) value = Number(value);
  return Number.isFinite(value) ? value : null;
}

// Number.toString() can emit 1e-8, which is not plain decimal input for CSV or the editor.
export function decimalText(value) {
  return Number.isFinite(value) ? new Decimal(value).toFixed() : "";
}

export function quantity(value) {
  const shares = number(value);
  if (shares === null || shares <= 0 || shares > 1e9 || new Decimal(shares).decimalPlaces() > 8)
    throw new Error("Enter a positive share count up to 1 billion with at most 8 decimal places.");
  return shares;
}

export function validSymbol(input) {
  const symbol = ticker(input);
  if (!symbolPattern.test(symbol)) throw new Error("Use a ticker such as RY.TO, MSFT or BRK-B.");
  return symbol;
}

export function uniqueSymbol(input, rows) {
  const symbol = validSymbol(input);
  if (rows.some((row) => row.symbol === symbol)) throw new Error(`${symbol} is already in this portfolio.`);
  return symbol;
}

// One USD buys 'rate' Canadian dollars. Unknown FX must never imply parity.
export function convert(value, from, to, rate) {
  if (!Number.isFinite(value) || !currencies.includes(from) || !currencies.includes(to)) return null;
  if (from === to) return value;
  if (!Number.isFinite(rate) || rate <= 0) return null;
  const amount = new Decimal(value);
  return (from === "USD" ? amount.times(rate) : amount.div(rate)).toNumber();
}

function product(perShare, shares) {
  if (!Number.isFinite(perShare) || !Number.isFinite(shares)) return null;
  return new Decimal(perShare).times(shares).toNumber();
}

// Keep unavailable totals distinct from an empty portfolio and a known zero.
export function total(values) {
  const known = values.filter(Number.isFinite);
  if (!known.length && values.length) return null;
  return known.reduce((sum, value) => sum.plus(value), new Decimal(0)).toNumber();
}

export function analyse(stocks, base, rate) {
  const rows = stocks.map((stock) => {
    const { shares, price, dividendRate, currency } = stock;
    const nativeValue = product(price, shares);
    const nativeIncome = product(dividendRate, shares);
    const value = convert(nativeValue, currency, base, rate);
    const income = convert(nativeIncome, currency, base, rate);
    const dividendYield =
      price > 0 && dividendRate !== null && Number.isFinite(dividendRate) ? dividendRate / price : null;
    return { ...stock, value, income, nativeValue, nativeIncome, dividendYield };
  });
  const value = total(rows.map((row) => row.value));
  const annual = total(rows.map((row) => row.income));
  const priced = rows.filter((row) => row.value !== null).length;
  const paying = rows.filter((row) => row.income !== null).length;
  const complete = priced === rows.length && paying === rows.length;
  const weightedYield = complete && value > 0 ? annual / value : null;
  const positions = rows
    .map((row) => ({
      ...row,
      weight: value > 0 && row.value !== null ? row.value / value : null,
    }))
    .sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
  return {
    rows: positions,
    value,
    annual,
    monthly: annual === null ? null : annual / 12,
    weightedYield,
    priced,
    paying,
    complete,
    base,
  };
}

// A representative year divides indicated income across known payment months only.
export function distribution(rows) {
  return months.map((month, index) => {
    const entries = rows
      .filter((row) => row.income > 0 && row.months.includes(index + 1))
      .map((row) => ({ symbol: row.symbol, amount: row.income / row.months.length }));
    return { month, entries, amount: total(entries.map((entry) => entry.amount)) };
  });
}
