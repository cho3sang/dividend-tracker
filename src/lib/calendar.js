import { total } from "./finance";

export function quarterlyEstimates(schedule) {
  return [0, 3, 6, 9].map((start) => total(schedule.slice(start, start + 3).map((item) => item.amount)));
}

// A company payment date and its ex-date describe different events.
// Join the latest announcement and downloaded history without double-counting an ex-date.
export function issuerEvents(rows, history, today) {
  const events = new Map();
  for (const row of rows) {
    for (const record of [...row.history, ...(history[row.symbol] ?? [])]) {
      for (const [type, date] of [
        ["Ex-dividend", record.exDate],
        ["Payment", record.payDate],
      ]) {
        if (!date) continue;
        const key = [row.symbol, type, date].join("/");
        events.set(key, {
          type,
          date,
          key,
          symbol: row.symbol,
          currency: row.currency,
          amount: record.amount ?? events.get(key)?.amount ?? null,
          status: date < today ? "Historical" : "Reported",
        });
      }
    }
  }
  return [...events.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function calendarDays(year, month) {
  const start = new Date(Date.UTC(year, month, 1));
  const count = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Array.from({ length: Math.ceil((start.getUTCDay() + count) / 7) * 7 }, (_, index) => {
    const day = index - start.getUTCDay() + 1;
    return day < 1 || day > count ? null : new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
  });
}
