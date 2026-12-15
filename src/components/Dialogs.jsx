import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { catalogue } from "../data/demo";
import { decimalText, months, quantity, uniqueSymbol } from "../lib/finance";
import { money, stamp } from "../lib/format";
import { manualHolding, sampleHolding } from "../lib/holdings";
import { readCsv } from "../lib/csv";
import { fetchQuote, quotesEnabled } from "../services/quotes";

function Editor({ demo, row, portfolio, finish }) {
  const [source, setSource] = useState(row?.source ?? "manual");
  const available = catalogue.filter((stock) => !portfolio.rows.some((held) => held.symbol === stock.symbol));
  const [symbol, setSymbol] = useState(row?.symbol ?? (demo ? (available[0]?.symbol ?? "") : ""));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const abort = useRef();
  useEffect(() => () => abort.current?.abort(), []);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    try {
      const fields = Object.fromEntries(form);
      const shares = quantity(fields.shares);
      const code = row ? row.symbol : uniqueSymbol(symbol, portfolio.rows);
      let next;
      if (demo) next = sampleHolding(code, shares);
      else if (source === "manual") {
        next = manualHolding({ ...fields, symbol: code, months: form.getAll("months") });
        if (row?.source === "manual") next.forwardEps = row.forwardEps;
      } else if (row?.source === "provider") {
        next = {
          ...portfolio.rows.find((item) => item.symbol === code),
          shares,
          months: form.getAll("months").map(Number),
        };
      } else {
        setBusy(true);
        abort.current = new AbortController();
        next = await fetchQuote(code, shares, abort.current.signal);
        next.months = form.getAll("months").map(Number);
        if (abort.current.signal.aborted) return;
      }
      const updated = row
        ? portfolio.rows.map((item) => (item.symbol === code ? next : item))
        : [...portfolio.rows, next];
      finish(updated, code + (row ? " updated." : " added."));
    } catch (error) {
      setError(error.message);
      setBusy(false);
    }
  }

  if (demo && !row && !available.length) return <p>All sample securities are already in the portfolio.</p>;
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="form-grid">
        {row ? (
          <p className="full">
            <b>{row.symbol}</b> · {row.name}
          </p>
        ) : demo ? (
          <label>
            Sample security
            <select value={symbol} onChange={(e) => setSymbol(e.target.value)}>
              {available.map((stock) => (
                <option key={stock.symbol} value={stock.symbol}>
                  {stock.symbol} · {stock.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label>
            Ticker symbol
            <input required placeholder="RY.TO" value={symbol} onChange={(e) => setSymbol(e.target.value)} />
          </label>
        )}
        <label>
          Shares owned
          <input
            required
            type="number"
            step="any"
            min="0.00000001"
            max="1000000000"
            name="shares"
            defaultValue={decimalText(row?.shares ?? 1)}
          />
        </label>
        {!demo && (quotesEnabled || source === "provider") && (
          <label className="full">
            Quote source
            <select value={source} onChange={(e) => setSource(e.target.value)}>
              <option value="provider">Flask lookup</option>
              <option value="manual">Enter manually</option>
            </select>
          </label>
        )}
        {!demo && source === "manual" && (
          <>
            <label>
              Company name
              <input name="name" maxLength="100" defaultValue={row?.name} />
            </label>
            <label>
              Currency
              <select name="currency" required defaultValue={row?.currency ?? ""}>
                <option disabled value="">
                  Choose currency
                </option>
                <option>CAD</option>
                <option>USD</option>
              </select>
            </label>
            <label>
              Current price
              <input name="price" type="number" step="any" defaultValue={decimalText(row?.price)} />
            </label>
            <label>
              Annual dividend / share
              <input
                name="dividendRate"
                type="number"
                min="0"
                step="any"
                defaultValue={decimalText(row?.dividendRate)}
              />
            </label>
            <p className="full muted">Use one currency for both amounts. Leave unknown values blank.</p>
          </>
        )}
        {!demo && (
          <fieldset className="full">
            <legend>Expected payment months</legend>
            <div className="month-controls">
              {months.map((month, i) => (
                <label key={month}>
                  <input
                    type="checkbox"
                    name="months"
                    value={i + 1}
                    defaultChecked={row?.months.includes(i + 1)}
                  />
                  {month}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {row && (
          <p className="full muted">
            Annual dividend / share {money(row.dividendRate)} {row.currency} · Forward EPS{" "}
            {row.forwardEps ?? "N/A"}
            <br />
            {stamp(row.updated)}
          </p>
        )}
      </fieldset>
      {busy && (
        <div className="skeleton" role="status">
          Looking up {symbol}…
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="btn primary w-full" disabled={busy}>
        {row ? "Save changes" : "Add holding"}
      </button>
    </form>
  );
}

function Import({ portfolio, demo, finish }) {
  const [incoming, setIncoming] = useState([]);
  const [error, setError] = useState("");
  async function preview(event) {
    setIncoming([]);
    setError("");
    const file = event.target.files[0];
    if (!file) return;
    try {
      if (file.size > 250000) throw new Error("Choose a file under 250 KB.");
      const text = await file.text();
      if (file === event.target.files[0]) setIncoming(readCsv(text, portfolio.rows, demo));
    } catch (error) {
      setError(error.message);
    }
  }
  return (
    <>
      <p>
        {demo
          ? "Use symbol,shares with supported demo tickers. Sample quotes apply."
          : "Use symbol,shares,currency. Optional columns are name,price,dividendRate,months. Separate month numbers with |. Imported quotes are manual."}
      </p>
      <label>
        CSV file
        <input type="file" accept=".csv,text/csv" onChange={preview} />
      </label>
      {error && <p role="alert">{error}</p>}
      {!!incoming.length && (
        <>
          <ul className="preview-list">
            {incoming.map((row) => (
              <li key={row.symbol}>
                {row.symbol} · {row.shares} shares · {row.currency}
              </li>
            ))}
          </ul>
          <button
            className="btn primary"
            onClick={() => finish([...portfolio.rows, ...incoming], "CSV imported.")}
          >
            Import {incoming.length} holdings
          </button>
        </>
      )}
    </>
  );
}

const titles = {
  add: "Add holding",
  edit: "Edit holding",
  remove: "Remove holding",
  import: "Import CSV",
  reset: "Reset demo portfolio",
  clear: "Clear my portfolio",
};

export default function Dialogs({ dialog, close, portfolio, demo }) {
  const modal = useRef(null);
  useEffect(() => {
    const current = modal.current;
    current.showModal();
    return () => current.close();
  }, []);
  const { kind, row } = dialog;
  function finish(rows, message) {
    portfolio.commit(rows, message);
    close();
  }
  function confirm() {
    if (kind === "remove")
      finish(
        portfolio.rows.filter((item) => item.symbol !== row.symbol),
        row.symbol + " removed.",
      );
    else {
      portfolio.reset();
      close();
    }
  }
  return (
    <dialog ref={modal} aria-labelledby="dialog-title" onCancel={close}>
      <div className="panel-heading">
        <h2 id="dialog-title">{titles[kind]}</h2>
        <button className="icon-btn" aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {["add", "edit"].includes(kind) ? (
        <Editor {...{ demo, row, portfolio, finish }} />
      ) : kind === "import" ? (
        <Import {...{ portfolio, demo, finish }} />
      ) : (
        <>
          <p>
            {kind === "remove"
              ? `Remove ${row.symbol} and all ${row.shares} shares from this portfolio?`
              : demo
                ? "Restore the ten original sample positions? This replaces your demo edits."
                : "Clear all holdings in My Portfolio on this browser? Export a copy first if you need one."}
          </p>
          <div className="buttons justify-end">
            <button className="btn" onClick={close}>
              Cancel
            </button>
            <button className="btn danger" onClick={confirm}>
              {titles[kind]}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}
