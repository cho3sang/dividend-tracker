import { lazy, Suspense, useEffect, useState } from "react";
import axios from "axios";

const STORAGE_KEY = "dividend-tracker-stocks";
const DEFAULT_SHARES = 1;
const API_BASE_URL = import.meta.env.VITE_API_URL || "/api";
const IncomeChart = lazy(() => import("./components/IncomeChart.jsx"));

// Convert API values into numbers when possible so the UI can calculate safely.
function toOptionalNumber(value) {
  const parsedValue = Number(value);
  return Number.isFinite(parsedValue) ? parsedValue : null;
}

// Keep the saved-stock format in one place so future edits only need to happen here.
function normalizeStock(rawStock) {
  if (!rawStock?.symbol) {
    return null;
  }

  const parsedShares = Number(rawStock.shares);

  return {
    symbol: String(rawStock.symbol).toUpperCase(),
    dividendYield: toOptionalNumber(rawStock.dividendYield),
    dividendRate: toOptionalNumber(rawStock.dividendRate),
    forwardEps: toOptionalNumber(rawStock.forwardEps),
    shares:
      Number.isFinite(parsedShares) && parsedShares >= 0
        ? parsedShares
        : DEFAULT_SHARES,
  };
}

// Read the saved portfolio from localStorage and ignore anything malformed.
function readSavedStocks() {
  try {
    const savedStocks = localStorage.getItem(STORAGE_KEY);

    if (!savedStocks) {
      return [];
    }

    const parsedStocks = JSON.parse(savedStocks);

    if (!Array.isArray(parsedStocks)) {
      return [];
    }

    return parsedStocks.map(normalizeStock).filter(Boolean);
  } catch (error) {
    console.error("Could not read saved stocks.", error);
    return [];
  }
}

// Annual income is the dividend rate multiplied by the number of shares owned.
function calculateAnnualIncome(stock) {
  if (stock.dividendRate === null || stock.shares <= 0) {
    return 0;
  }

  return Number((stock.dividendRate * stock.shares).toFixed(2));
}

// Format money values in one helper so changing currency display later is easy.
function formatCurrency(value) {
  if (!Number.isFinite(value)) {
    return "N/A";
  }

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value);
}

// Dividend yield comes back as a decimal, so this helper turns it into a percent string.
function formatPercentage(value) {
  if (!Number.isFinite(value)) {
    return "N/A";
  }

  return `${(value * 100).toFixed(2)}%`;
}

// EPS is numeric, but keeping the display logic here avoids repeated ternaries in JSX.
function formatNumber(value) {
  if (!Number.isFinite(value)) {
    return "N/A";
  }

  return value.toFixed(2);
}

function App() {
  const [symbol, setSymbol] = useState("");
  const [stocks, setStocks] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  // Load any previously saved portfolio when the app opens.
  useEffect(() => {
    setStocks(readSavedStocks());
  }, []);

  // Save every portfolio change automatically so the app remembers the last session.
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stocks));
    } catch (error) {
      console.error("Could not save stocks.", error);
    }
  }, [stocks]);

  const totalAnnualIncome = stocks.reduce(
    (runningTotal, stock) => runningTotal + calculateAnnualIncome(stock),
    0,
  );

  const averageMonthlyIncome =
    stocks.length > 0 ? Number((totalAnnualIncome / 12).toFixed(2)) : 0;

  const chartData = stocks.map((stock) => ({
    symbol: stock.symbol,
    income: calculateAnnualIncome(stock),
  }));

  // Fetch dividend data for the current symbol and add it to the tracked list.
  const handleAddStock = async () => {
    const cleanedSymbol = symbol.trim().toUpperCase();

    if (!cleanedSymbol) {
      setErrorMessage("Enter a stock symbol first.");
      setStatusMessage("");
      return;
    }

    if (stocks.some((stock) => stock.symbol === cleanedSymbol)) {
      setErrorMessage(`${cleanedSymbol} is already in your portfolio.`);
      setStatusMessage("");
      return;
    }

    setIsLoading(true);
    setErrorMessage("");
    setStatusMessage("");

    try {
      const response = await axios.get(`${API_BASE_URL}/dividend`, {
        params: { symbol: cleanedSymbol },
      });

      const nextStock = normalizeStock({
        ...response.data,
        symbol: cleanedSymbol,
        shares: DEFAULT_SHARES,
      });

      if (!nextStock) {
        throw new Error("The stock response could not be used.");
      }

      setStocks((currentStocks) => [...currentStocks, nextStock]);
      setSymbol("");
      setStatusMessage(`${cleanedSymbol} was added to your portfolio.`);
    } catch (error) {
      const apiMessage = error.response?.data?.error;
      setErrorMessage(
        apiMessage || `Could not fetch dividend data for ${cleanedSymbol}.`,
      );
    } finally {
      setIsLoading(false);
    }
  };

  // Remove one stock from the portfolio without touching the rest of the list.
  const handleRemoveStock = (symbolToRemove) => {
    setStocks((currentStocks) =>
      currentStocks.filter((stock) => stock.symbol !== symbolToRemove),
    );
    setStatusMessage(`${symbolToRemove} was removed from your portfolio.`);
    setErrorMessage("");
  };

  // Update only the share count for the selected stock card.
  const handleSharesChange = (symbolToUpdate, value) => {
    const nextShares = Math.max(0, Number(value) || 0);

    setStocks((currentStocks) =>
      currentStocks.map((stock) =>
        stock.symbol === symbolToUpdate
          ? { ...stock, shares: nextShares }
          : stock,
      ),
    );
  };

  // Support pressing Enter in the symbol field so adding stocks feels quicker.
  const handleSymbolKeyDown = (event) => {
    if (event.key === "Enter" && !isLoading) {
      handleAddStock();
    }
  };

  // Clear the whole portfolio when you want to start over with a fresh list.
  const handleClearPortfolio = () => {
    setStocks([]);
    setErrorMessage("");
    setStatusMessage("Portfolio cleared.");
  };

  return (
    <div className="min-h-screen px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-8">
        <header className="overflow-hidden rounded-[32px] border border-white/70 bg-white/85 p-6 shadow-[0_24px_80px_-32px_rgba(15,23,42,0.35)] backdrop-blur sm:p-8">
          <div className="inline-flex items-center rounded-full bg-emerald-100 px-3 py-1 text-sm font-semibold text-emerald-800">
            Dividend income dashboard
          </div>
          <div className="mt-4 grid gap-6 lg:grid-cols-[1.5fr_1fr] lg:items-end">
            <div>
              <h1 className="text-4xl font-black tracking-tight text-slate-900 sm:text-5xl">
                Dividend Tracker
              </h1>
              <p className="mt-3 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg">
                Track your dividend stocks, estimate yearly payouts, and keep
                your portfolio saved in this browser automatically.
              </p>
            </div>
            <div className="rounded-3xl border border-emerald-100 bg-gradient-to-br from-emerald-600 to-teal-600 p-5 text-white">
              <p className="text-sm font-medium text-emerald-50">
                Total estimated annual income
              </p>
              <p className="mt-2 text-4xl font-black">
                {formatCurrency(totalAnnualIncome)}
              </p>
              <p className="mt-2 text-sm text-emerald-50/90">
                Based on current dividend rate x shares owned
              </p>
            </div>
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-sm font-medium text-slate-500">Stocks tracked</p>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                {stocks.length}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-sm font-medium text-slate-500">
                Avg. monthly income
              </p>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                {formatCurrency(averageMonthlyIncome)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-sm font-medium text-slate-500">
                Stocks with dividend data
              </p>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                {stocks.filter((stock) => stock.dividendRate !== null).length}
              </p>
            </div>
          </div>
        </header>

        <div className="grid gap-8 xl:grid-cols-[1.1fr_0.9fr]">
          <section className="rounded-[32px] border border-white/70 bg-white/85 p-6 shadow-[0_24px_80px_-32px_rgba(15,23,42,0.35)] backdrop-blur sm:p-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">
                  Build your portfolio
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  Add a stock symbol, then adjust the share count on each card.
                </p>
              </div>
              {stocks.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearPortfolio}
                  className="inline-flex items-center justify-center rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-100"
                >
                  Clear portfolio
                </button>
              )}
            </div>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <label htmlFor="stock-symbol" className="sr-only">
                Stock symbol
              </label>
              <input
                id="stock-symbol"
                type="text"
                value={symbol}
                onChange={(event) => setSymbol(event.target.value.toUpperCase())}
                onKeyDown={handleSymbolKeyDown}
                placeholder="Enter symbol, like AAPL or KO"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-400 focus:bg-white focus:ring-4 focus:ring-emerald-100"
              />
              <button
                type="button"
                onClick={handleAddStock}
                disabled={isLoading}
                className="inline-flex min-w-[140px] items-center justify-center rounded-2xl bg-slate-900 px-5 py-3 text-base font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-400"
              >
                {isLoading ? "Adding..." : "Add stock"}
              </button>
            </div>

            <p className="mt-3 text-sm text-slate-500">
              Tip: press Enter to add quickly. Your portfolio is saved in
              localStorage automatically.
            </p>

            {errorMessage && (
              <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {errorMessage}
              </div>
            )}

            {!errorMessage && statusMessage && (
              <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                {statusMessage}
              </div>
            )}

            {stocks.length === 0 ? (
              <div className="mt-8 rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                <p className="text-lg font-semibold text-slate-800">
                  Your portfolio is empty.
                </p>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  Add your first dividend stock to start tracking estimated
                  payouts.
                </p>
              </div>
            ) : (
              <div className="mt-8 space-y-4">
                {stocks.map((stock) => (
                  <article
                    key={stock.symbol}
                    className="rounded-3xl border border-slate-200 bg-gradient-to-br from-white to-slate-50 p-5 shadow-sm"
                  >
                    <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-400">
                          Ticker
                        </p>
                        <h3 className="mt-2 text-3xl font-bold text-slate-900">
                          {stock.symbol}
                        </h3>
                        <p className="mt-2 text-sm text-slate-500">
                          Estimated annual income
                        </p>
                        <p className="mt-1 text-xl font-semibold text-emerald-700">
                          {formatCurrency(calculateAnnualIncome(stock))}
                        </p>
                      </div>

                      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                        <div>
                          <label
                            htmlFor={`shares-${stock.symbol}`}
                            className="text-sm font-medium text-slate-600"
                          >
                            Shares owned
                          </label>
                          <input
                            id={`shares-${stock.symbol}`}
                            type="number"
                            min="0"
                            step="1"
                            value={stock.shares}
                            onChange={(event) =>
                              handleSharesChange(stock.symbol, event.target.value)
                            }
                            className="mt-2 w-full min-w-[120px] rounded-2xl border border-slate-200 bg-white px-4 py-3 text-base text-slate-900 outline-none transition focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveStock(stock.symbol)}
                          className="inline-flex items-center justify-center rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 transition hover:border-rose-300 hover:bg-rose-100"
                        >
                          Remove
                        </button>
                      </div>
                    </div>

                    <dl className="mt-5 grid gap-3 sm:grid-cols-3">
                      <div className="rounded-2xl border border-slate-200 bg-white p-4">
                        <dt className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
                          Dividend yield
                        </dt>
                        <dd className="mt-2 text-lg font-semibold text-slate-900">
                          {formatPercentage(stock.dividendYield)}
                        </dd>
                      </div>
                      <div className="rounded-2xl border border-slate-200 bg-white p-4">
                        <dt className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
                          Dividend rate
                        </dt>
                        <dd className="mt-2 text-lg font-semibold text-slate-900">
                          {stock.dividendRate === null
                            ? "N/A"
                            : formatCurrency(stock.dividendRate)}
                        </dd>
                      </div>
                      <div className="rounded-2xl border border-slate-200 bg-white p-4">
                        <dt className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
                          Forward EPS
                        </dt>
                        <dd className="mt-2 text-lg font-semibold text-slate-900">
                          {formatNumber(stock.forwardEps)}
                        </dd>
                      </div>
                    </dl>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-[32px] border border-white/70 bg-white/85 p-6 shadow-[0_24px_80px_-32px_rgba(15,23,42,0.35)] backdrop-blur sm:p-8">
            <h2 className="text-2xl font-bold text-slate-900">
              Income snapshot
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Compare estimated annual dividend income across all tracked
              holdings.
            </p>

            {stocks.length === 0 ? (
              <div className="mt-8 rounded-3xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm leading-6 text-slate-500">
                The chart appears once you add at least one stock.
              </div>
            ) : (
              <div className="mt-8 h-[340px] rounded-3xl border border-slate-200 bg-slate-50 px-4 py-6 sm:px-6">
                <Suspense
                  fallback={
                    <div className="flex h-full items-center justify-center text-sm text-slate-500">
                      Loading chart...
                    </div>
                  }
                >
                  <IncomeChart chartData={chartData} />
                </Suspense>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

export default App;
