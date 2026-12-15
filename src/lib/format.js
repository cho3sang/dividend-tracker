const fmt = (options) => new Intl.NumberFormat("en-CA", options);
const dollars = fmt({ minimumFractionDigits: 2, maximumFractionDigits: 2 });
const compact = fmt({ notation: "compact", maximumFractionDigits: 1 });
const counts = fmt({ maximumFractionDigits: 8 });
export const money = (value) => (Number.isFinite(value) ? "$" + dollars.format(value) : "N/A");
export const abbreviated = (value) => "$" + compact.format(value);
export const percent = (value) => (Number.isFinite(value) ? (value * 100).toFixed(2) + "%" : "N/A");
export const count = (value) => counts.format(value);
export function stamp(iso) {
  if (!iso || !Number.isFinite(Date.parse(iso))) return "Unavailable";
  return new Date(iso).toLocaleString("en-CA", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
}
