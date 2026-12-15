import { expect, it } from "vitest";
import { calendarDays, issuerEvents, quarterlyEstimates } from "./calendar";
import { parseEvents } from "../services/quotes";
import { distribution } from "./finance";

it("places leap days in the right column and pads the week", () => {
  const days = calendarDays(2024, 1);
  expect(days.indexOf("2024-02-29") % 7).toBe(4);
  expect(days.length % 7).toBe(0);
  expect(days.at(-1)).toBeNull();
});

it("preserves reported dates and distinguishes past ex-dates from future payments", () => {
  const exDate = "2026-01-01";
  const history = parseEvents([{ exDate, payDate: "2026-01-20" }, { exDate: "2026-02-30" }]);
  const events = issuerEvents([{ symbol: "A", history }], { A: [{ exDate, amount: 4 }] }, "2026-01-15");
  expect(events).toHaveLength(2);
  expect(events[0]).toMatchObject({ status: "Historical", amount: 4, type: "Ex-dividend" });
  expect(events[1]).toMatchObject({ status: "Reported", amount: null, type: "Payment" });
});

it("excludes unscheduled income without inventing dates", () => {
  const schedule = distribution([
    { income: 100, months: [] },
    { income: 200, months: [1, 3, 6, 12] },
  ]);
  expect(quarterlyEstimates(schedule)).toEqual([100, 50, 0, 50]);
});
