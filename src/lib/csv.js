import Papa from "papaparse";
import { manualHolding, sampleHolding } from "./holdings";
import { decimalText, uniqueSymbol } from "./finance";

export function readCsv(text, existing, demo) {
  if (!text.trim() || text.length > 250000) throw new Error("Select a non-empty CSV up to 250 KB.");
  const { data, errors, meta } = Papa.parse(text, {
    header: true,
    skipEmptyLines: "greedy",
    delimiter: ",",
    transformHeader: (title) => title.trim().toLowerCase(),
  });
  const allowed = ["symbol", "shares", "currency", "name", "price", "dividendrate", "months"];
  if (
    errors.length ||
    !meta.fields.includes("symbol") ||
    !meta.fields.includes("shares") ||
    meta.fields.some((field) => !allowed.includes(field)) ||
    !data.length ||
    data.length > 250
  )
    throw new Error("Check the CSV headers and row lengths. Import 1 to 250 holdings.");
  const rows = [];
  for (const [index, fields] of data.entries()) {
    try {
      const symbol = uniqueSymbol(fields.symbol, [...existing, ...rows]);
      rows.push(
        demo
          ? sampleHolding(symbol, fields.shares)
          : manualHolding({ ...fields, symbol, dividendRate: fields.dividendrate }),
      );
    } catch (error) {
      throw new Error(`Row ${index + 2}: ${error.message}`);
    }
  }
  return rows;
}

export function toCsv(rows) {
  return Papa.unparse(
    rows.map(({ symbol, shares, name, currency, price, dividendRate, months }) => ({
      symbol,
      shares: decimalText(shares),
      name,
      currency,
      price: decimalText(price),
      dividendRate: decimalText(dividendRate),
      months: months.join("|"),
    })),
    { escapeFormulae: /^[\s]*[=+\-@\t\r]/ },
  );
}

export function downloadCsv(rows, demo) {
  const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = (demo ? "sample" : "portfolio") + "-holdings.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
