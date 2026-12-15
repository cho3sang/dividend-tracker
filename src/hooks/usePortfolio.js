import { useState } from "react";
import { initialDemo, DEMO_FX } from "../data/demo";
import { analyse, total } from "../lib/finance";
import { loadPortfolio, savedRate, savePortfolio } from "../lib/storage";

// The parent keys the workspace by mode so one portfolio never inherits the other's state.
export function usePortfolio(mode, base) {
  const [state, setState] = useState(() => loadPortfolio(mode));
  const [fx, setFx] = useState(() => {
    if (mode === "demo") return DEMO_FX;
    return savedRate();
  });
  const [notice, setNotice] = useState("");
  const summary = analyse(state.rows, base, fx.rate);
  const excluded = summary.rows.filter((row) => row.currency && row.currency !== base && !fx.rate);
  const separate = excluded.length
    ? {
        currency: excluded[0].currency,
        value: total(excluded.map((row) => row.nativeValue)),
        annual: total(excluded.map((row) => row.nativeIncome)),
      }
    : null;

  function commit(rows, message) {
    const next = savePortfolio(mode, state, rows);
    setState(next);
    setNotice(next.unsaved ? "" : message);
  }

  return {
    ...state,
    summary,
    separate,
    fx,
    setFx,
    notice,
    setNotice,
    commit,
    reset: () =>
      commit(mode === "demo" ? initialDemo : [], mode === "demo" ? "Demo reset." : "Portfolio cleared."),
  };
}
