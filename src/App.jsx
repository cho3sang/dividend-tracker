import { lazy, Suspense, useEffect, useState } from "react";
import { Plus, X, CircleHelp } from "lucide-react";
import { firstMode, preference, remember } from "./lib/storage";
import { money, stamp } from "./lib/format";
import { downloadCsv } from "./lib/csv";
import { usePortfolio } from "./hooks/usePortfolio";
import { useRefresh } from "./hooks/useRefresh";
import Navigation, { Select } from "./components/Navigation";
import Summary from "./components/Summary";
import Holdings from "./components/Holdings";
import Settings from "./components/Settings";
import Dialogs from "./components/Dialogs";

const Charts = lazy(() => import("./components/OverviewCharts"));
const Calendar = lazy(() => import("./components/Calendar"));
const Projections = lazy(() => import("./components/Projections"));
const pages = {
  overview: "Overview",
  holdings: "Holdings",
  calendar: "Dividend Calendar",
  projections: "Projections",
  settings: "Settings",
};

function currentPage() {
  const key = location.hash.slice(1);
  return Object.hasOwn(pages, key) ? key : "overview";
}

function Workspace({ page, mode, base, changeBase, ...preferences }) {
  const demo = mode === "demo";
  const portfolio = usePortfolio(mode, base);
  const { summary, fx, separate, choices, notice } = portfolio;
  const { pending, refresh } = useRefresh(portfolio, demo);
  const [dialog, setDialog] = useState(null);
  const dashboard = page === "overview";
  function open(kind, row) {
    if (pending) return;
    if (kind === "export") return downloadCsv(portfolio.rows, demo);
    if (kind === "refresh") return refresh();
    setDialog({ kind, row });
  }

  return (
    <main className="wrap" id="main" tabIndex={-1}>
      <div className="page-heading">
        <div>
          <h1>{dashboard ? "Portfolio overview" : pages[page]}</h1>
          <p className="subtitle">
            {demo ? (
              <>
                <i />
                Demo portfolio — illustrative sample data
              </>
            ) : (
              "My Portfolio · This browser only"
            )}
          </p>
        </div>
        {!choices && page !== "settings" && (
          <div className="buttons">
            <Select label="Currency" value={base} onChange={changeBase}>
              <option>CAD</option>
              <option>USD</option>
            </Select>
            {(dashboard || page === "holdings") && (
              <button className="btn primary" disabled={pending} onClick={() => open("add")}>
                <Plus />
                Add holding
              </button>
            )}
          </div>
        )}
      </div>
      {(portfolio.blocked || portfolio.unsaved) && (
        <div role="alert" className="banner">
          Storage is unavailable, damaged or changed in another tab. Edits are temporary. Export before
          reloading. Existing data is preserved.
        </div>
      )}
      {notice && (
        <div className="banner" role="status">
          {notice}
          <button className="icon-btn" aria-label="Dismiss" onClick={() => portfolio.setNotice("")}>
            <X />
          </button>
        </div>
      )}
      {pending && (
        <div className="skeleton" role="status">
          Refreshing linked quotes…
        </div>
      )}
      {choices ? (
        <section className="panel recovery">
          <h2>Choose a saved portfolio</h2>
          <p>Two earlier portfolios were found. Select one to work with. Both originals will be kept.</p>
          {choices.map((rows, index) => (
            <div key={index}>
              <p>{rows.map((row) => row.symbol + " × " + row.shares).join(", ")}</p>
              <button className="btn" onClick={() => portfolio.commit(rows, "Portfolio restored.")}>
                Use {index ? "older" : "newer"} format
              </button>
            </div>
          ))}
        </section>
      ) : (
        <>
          {page !== "settings" && !summary.complete && (
            <div className="banner warning">
              <span>
                Partial totals. Some prices, payout rates or currencies are missing.
                {separate &&
                  ` Separate ${separate.currency} subtotal: ${money(separate.value)} value · ${money(separate.annual)} annual income.`}{" "}
                <a href="#settings">Conversion settings</a>
              </span>
            </div>
          )}
          <div className="workspace" inert={pending}>
            {dashboard && (
              <>
                <Summary summary={summary} />
                {summary.rows.length > 0 ? (
                  <Suspense fallback={<div className="panel chart-empty skeleton">Loading charts…</div>}>
                    <Charts summary={summary} />
                  </Suspense>
                ) : (
                  <div className="panel empty">
                    <h2>Your portfolio is empty</h2>
                    <p>
                      Add a holding or{" "}
                      <a className="text-link" href="#holdings">
                        import a CSV
                      </a>{" "}
                      to estimate your income.
                    </p>
                    {demo && (
                      <button className="btn" onClick={() => open("reset")}>
                        Reset demo portfolio
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
            {(page === "holdings" || (dashboard && summary.rows.length > 0)) && (
              <Holdings {...{ portfolio, open, demo }} preview={dashboard} key={page} />
            )}
            <Suspense
              fallback={
                <div className="skeleton" role="status">
                  Loading {pages[page]}…
                </div>
              }
            >
              {page === "calendar" && <Calendar {...{ summary, demo }} />}
              {page === "projections" && <Projections key={base} summary={summary} />}
            </Suspense>
            {page === "settings" && (
              <Settings {...{ portfolio, mode, open, base, changeBase, ...preferences }} />
            )}
          </div>
          <footer>
            <span>
              {fx.rate
                ? `${demo ? "Sample" : "Manual"} FX · 1 USD = ${fx.rate} CAD · ${stamp(fx.updated)}`
                : "Separate CAD and USD totals"}
            </span>
            <a href="#settings">
              <CircleHelp size={15} />
              How estimates work
            </a>
          </footer>
          {dialog && (
            <Dialogs dialog={dialog} close={() => setDialog(null)} portfolio={portfolio} demo={demo} />
          )}
        </>
      )}
    </main>
  );
}

export default function App() {
  const [mode, setMode] = useState(firstMode);
  const [page, setPage] = useState(currentPage);
  const [base, setBase] = useState(() => (preference("currency") === "USD" ? "USD" : "CAD"));
  const [dark, setDark] = useState(() => preference("theme") === "dark");
  useEffect(() => {
    function navigate() {
      setPage(currentPage());
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  const controls = {
    page,
    mode,
    dark,
    changeMode(value) {
      remember("mode", value);
      setMode(value);
    },
    changeTheme(value) {
      remember("theme", value ? "dark" : "light");
      setDark(value);
    },
    changeBase(value) {
      remember("currency", value);
      setBase(value);
    },
  };
  return (
    <div className="app" data-theme={dark ? "dark" : "light"}>
      <a
        className="skip"
        href="#main"
        onClick={(event) => {
          event.preventDefault();
          document.querySelector("main").focus();
        }}
      >
        Skip to content
      </a>
      <Navigation pages={pages} {...controls} />
      <Workspace key={mode} base={base} {...controls} />
    </div>
  );
}
