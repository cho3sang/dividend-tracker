import { catalogue } from "../data/demo";
import { currencies, number, quantity, validSymbol } from "./finance";

export function sampleHolding(input, shares) {
  const symbol = validSymbol(input);
  const sample = catalogue.find((item) => item.symbol === symbol);
  if (!sample) throw new Error(`${symbol} is outside the demo catalogue.`);
  return { ...sample, shares: quantity(shares) };
}

export function schedule(input) {
  if (!input?.length) return [];
  const months = (Array.isArray(input) ? input : input.split("|")).map(number);
  if (new Set(months).size !== months.length || months.some((m) => !Number.isInteger(m) || m < 1 || m > 12))
    throw new Error("Payment months must be unique numbers from 1 to 12.");
  return months.sort((a, b) => a - b);
}

function optionalAmount(input, title, allowZero) {
  if (input === null || input === undefined || input === "") return null;
  const value = number(input);
  if (value === null || value < 0 || (!allowZero && !value) || value > 1e9)
    throw new Error(`Check the ${title} amount.`);
  return value;
}

export function manualHolding(fields) {
  const symbol = validSymbol(fields.symbol);
  const currency = fields.currency?.toUpperCase();
  if (!currencies.includes(currency)) throw new Error("Choose CAD or USD.");
  return {
    symbol,
    shares: quantity(fields.shares),
    currency,
    name: fields.name?.trim().slice(0, 100) || symbol,
    price: optionalAmount(fields.price, "price", false),
    dividendRate: optionalAmount(fields.dividendRate, "annual dividend", true),
    months: schedule(fields.months),
    updated: new Date().toISOString(),
    history: [],
    source: "manual",
  };
}
