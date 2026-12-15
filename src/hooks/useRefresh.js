import { useEffect, useRef, useState } from "react";
import { fetchBatch, quotesEnabled } from "../services/quotes";
import { sampleHolding } from "../lib/holdings";
import { DEMO_DATE } from "../data/demo";
import { stamp } from "../lib/format";

export function useRefresh(portfolio, demo) {
  const [pending, setPending] = useState(false);
  const request = useRef();
  useEffect(() => () => request.current?.abort(), []);

  async function refresh() {
    if (pending) return;
    const { rows, setNotice, commit } = portfolio;
    if (demo) {
      commit(
        rows.map((row) => sampleHolding(row.symbol, row.shares)),
        "Reloaded the bundled sample quotes from " + stamp(DEMO_DATE) + ".",
      );
      return;
    }
    if (!quotesEnabled) {
      setNotice("Automatic quotes are offline. Edit a holding to update its price.");
      return;
    }
    const linked = rows.filter((row) => row.source === "provider");
    if (!linked.length) {
      setNotice("These are manual holdings. Choose Flask lookup when editing to link a quote.");
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setNotice("");
    const changes = new Map();
    // One batch at a time. Stop on a network failure or rate limit and keep old values.
    for (let i = 0; i < linked.length && !controller.signal.aborted; i += 10) {
      try {
        const updated = await fetchBatch(linked.slice(i, i + 10), controller.signal);
        for (const row of updated) changes.set(row.symbol, row);
      } catch {
        break;
      }
    }
    if (controller.signal.aborted) return;
    const failures = linked.filter((row) => !changes.has(row.symbol));
    const message =
      `Updated ${changes.size} linked quotes.` +
      (failures.length
        ? " Kept previous values for " + failures.map((row) => row.symbol).join(", ") + "."
        : "");
    if (changes.size)
      commit(
        rows.map((row) => changes.get(row.symbol) ?? row),
        message,
      );
    else setNotice(message);
    setPending(false);
  }
  return { refresh, pending };
}
