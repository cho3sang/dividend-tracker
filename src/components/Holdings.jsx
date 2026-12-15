import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Pencil,
  Trash2,
  Search,
  RefreshCw,
  Upload,
  Download,
  ChevronRight,
} from "lucide-react";
import { quotesEnabled } from "../services/quotes";
import { count, money, percent, stamp } from "../lib/format";

const marks = {
  "RY.TO": ["RBC", "#1260ad"],
  "ENB.TO": ["E", "#ffcb35"],
  MSFT: ["MS", "#3868ad"],
  AAPL: ["A", "#222831"],
  "TD.TO": ["TD", "#008841"],
  "BNS.TO": ["S", "#df142c"],
  KO: ["KO", "#cf1737"],
  "XEQT.TO": ["iS", "#21252a"],
  JNJ: ["J&J", "#c31032"],
  "VFV.TO": ["V", "#9d1439"],
};

export function Security({ row }) {
  const [abbr, background] = marks[row.symbol] || [row.symbol.slice(0, 2), "#466888"];
  return (
    <div className="security">
      <span
        aria-hidden="true"
        className={"monogram " + (row.symbol === "MSFT" ? "ms" : "")}
        style={{ background, color: row.symbol === "ENB.TO" ? "#301e0a" : "white" }}
      >
        {abbr}
      </span>
      <div>
        <b>{row.symbol}</b>
        <small>{row.name}</small>
      </div>
    </div>
  );
}

const columns = {
  symbol: "Holding",
  shares: "Shares",
  price: "Price",
  value: "Market value",
  dividendYield: "Yield",
  income: "Annual income",
  weight: "Allocation",
  updated: "Updated",
};

export default function Holdings({ portfolio, open, preview = false, demo }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState({ key: "value", desc: true });
  const { rows, base } = portfolio.summary;
  const results = rows.filter((row) =>
    (row.symbol + " " + row.name).toLowerCase().includes(query.trim().toLowerCase()),
  );
  results.sort((a, b) => {
    const x = a[sort.key],
      y = b[sort.key];
    if (x == null || y == null) return Number(x == null) - Number(y == null);
    return (sort.desc ? -1 : 1) * (typeof x === "string" ? x.localeCompare(y) : x - y);
  });
  function changeSort(key) {
    setSort({ key, desc: key === sort.key ? !sort.desc : key !== "symbol" });
  }
  const displayed = preview ? rows.slice(0, 5) : results;
  return (
    <section className={preview ? "panel holdings preview" : "panel holdings"}>
      {preview ? (
        <div className="panel-heading">
          <h2>Top holdings</h2>
          <a href="#holdings" className="text-link">
            View all <ChevronRight size={16} />
          </a>
        </div>
      ) : (
        <div className="toolbar">
          <label className="search">
            <Search size={17} />
            <input
              type="search"
              placeholder="Search holdings"
              aria-label="Search holdings"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="buttons">
            {(demo || quotesEnabled) && (
              <button className="btn" onClick={() => open("refresh")} disabled={!rows.length}>
                <RefreshCw />
                Refresh
              </button>
            )}
            <button className="btn" onClick={() => open("import")}>
              <Upload />
              Import
            </button>
            <button className="btn" onClick={() => open("export")} disabled={!rows.length}>
              <Download />
              Export
            </button>
          </div>
          <label className="mobile-sort">
            Sort by
            <select value={sort.key} onChange={(event) => changeSort(event.target.value)}>
              {Object.entries(columns).map(([key, label]) => (
                <option value={key} key={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button className="btn mobile-sort" aria-label="Reverse sort" onClick={() => changeSort(sort.key)}>
            {sort.desc ? <ArrowDown /> : <ArrowUp />}
          </button>
        </div>
      )}
      <div className="table-scroll">
        <table>
          <caption className="sr-only">
            Market values and annual income in {base}. Unit prices in native currency.
          </caption>
          <thead>
            <tr>
              {Object.entries(columns)
                .filter(([key]) => !preview || key !== "updated")
                .map(([key, title]) => {
                  const sorted = key === sort.key;
                  const Icon = sorted ? (sort.desc ? ArrowDown : ArrowUp) : ArrowUpDown;
                  const label = ["value", "income"].includes(key) ? title + " (" + base + ")" : title;
                  return (
                    <th
                      key={key}
                      scope="col"
                      aria-sort={!preview && sorted ? (sort.desc ? "descending" : "ascending") : undefined}
                    >
                      {preview ? (
                        label
                      ) : (
                        <button onClick={() => changeSort(key)}>
                          {label}
                          <Icon size={13} />
                        </button>
                      )}
                    </th>
                  );
                })}
              <th scope="col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {displayed.map((row) => (
              <tr key={row.symbol}>
                <th scope="row">
                  <Security row={row} />
                </th>
                <td data-title="Shares">{count(row.shares)}</td>
                <td data-title="Price">
                  {money(row.price)} <span className="unit">{row.currency ?? "?"}</span>
                </td>
                <td data-title={"Value (" + base + ")"}>
                  {money(row.value)}
                  {row.value === null && row.nativeValue !== null && row.currency && (
                    <small>
                      {money(row.nativeValue)} {row.currency}
                    </small>
                  )}
                </td>
                <td data-title="Yield">{percent(row.dividendYield)}</td>
                <td data-title={"Annual income (" + base + ")"} className="income">
                  {money(row.income)}
                  {row.income === null && row.nativeIncome !== null && (
                    <small>
                      {money(row.nativeIncome)} {row.currency ?? "unverified"}
                    </small>
                  )}
                </td>
                <td data-title="Allocation">{percent(row.weight)}</td>
                {!preview && (
                  <td className="updated">
                    <small>{stamp(row.updated)}</small>
                  </td>
                )}
                <td>
                  <div className="flex justify-end">
                    <button
                      className="icon-btn"
                      onClick={() => open("edit", row)}
                      aria-label={"Edit " + row.symbol}
                    >
                      <Pencil />
                    </button>
                    {!preview && (
                      <button
                        className="icon-btn remove"
                        onClick={() => open("remove", row)}
                        aria-label={"Remove " + row.symbol}
                      >
                        <Trash2 />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!displayed.length && (
        <div className="empty">
          {rows.length ? "No matching holdings." : "Add a holding or import a CSV file to get started."}
        </div>
      )}
      {!preview && (
        <p className="table-note">
          {results.length} of {rows.length} holdings ·{" "}
          {demo
            ? "Sample quotes are fixed."
            : !quotesEnabled
              ? "Edit a holding to update its price."
              : "Refresh updates linked quotes. Edit manual quotes directly."}{" "}
          Allocation uses priced holdings.
        </p>
      )}
    </section>
  );
}
