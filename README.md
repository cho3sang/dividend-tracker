# Dividend Tracker

**[Open the live demo](https://dividend-tracker-pearl.vercel.app/)** · [Dividend calendar](https://dividend-tracker-pearl.vercel.app/#calendar) · [Try the DRIP simulator](https://dividend-tracker-pearl.vercel.app/#projections)

A React and Flask application for exploring dividend income from Canadian and US holdings. Compare CAD and USD values, see which positions drive estimated income and model the effect of reinvesting dividends.

The public demo opens with ten sample positions. Try changing a share count, switching from CAD to USD or comparing reinvestment with cash payouts. No account or API key is required. The tickers represent real securities; the prices, quantities, exchange rate and calendar events are fictional.

[![Dividend Tracker overview with CAD totals, estimated monthly payouts, portfolio allocation and top holdings](docs/images/overview.png)](https://dividend-tracker-pearl.vercel.app/)

[Mobile view](docs/images/mobile.png) · [Holdings](docs/images/holdings.png) · [Dividend calendar](docs/images/calendar.png) · [DRIP comparison](docs/images/projections.png) · [Benchmarks](BENCHMARKS.md) · [Engineering walkthrough](INTERVIEW_PREP.md)

## Run locally

Use Node.js 24 with npm and a modern browser. From a checkout of this version:

```sh
npm ci
npm run dev
```

Open the address printed by Vite. For the standalone production experience, leave `VITE_API_URL` unset, run `npm run build`, then `npm run preview`. No Python process is required for the demo or manual portfolios.

### A one-minute tour

1. In **Overview**, switch from monthly payouts to income by holding. Select a name in the allocation legend to see its value.
2. In **Holdings**, edit `RY.TO` to 77.25 shares, add a sample security or switch currency. Search, sort and export the results. Reload the page to check persistence.
3. In **Dividend Calendar**, select a highlighted day. Compare an issuer event with the estimated month, quarter and year totals.
4. In **Projections**, change contributions, growth or the monthly target. Compare the two income curves and toggle dividend reinvestment (DRIP) to see its effect on the ending balance.
5. In **Settings**, reset the sample or switch to **My Portfolio**. Add a manual quote or import a CSV. Demo resets do not clear personal holdings.

![Hypothetical projection with editable assumptions, target timing and with/without DRIP curves in dark mode](docs/images/projections.png)

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[React views and hooks] --> Math[Portfolio, calendar and projection functions]
    Math --> Charts[Recharts]
    Sample[Bundled sample catalogue] --> UI
    UI <--> Storage[(Separate localStorage keys)]
    CSV[CSV import and export] <--> UI
    UI -. Optional symbol requests .-> Client[Fetch service]
  end
  subgraph Optional Flask service
    Client -. HTTP / JSON .-> Routes[Routes, validation and rate limits]
    Routes --> Cache[TTL cache and bounded workers]
    Cache --> Adapter[Provider adapter]
  end
  Adapter -. Authorised use only .-> Data[Yahoo Finance via yfinance]
```

| Area | Technology and responsibilities |
| --- | --- |
| Interface | React 19, JavaScript, Vite 7, Tailwind CSS 4, custom CSS, Recharts, Lucide icons and a locally bundled DM Sans font. Hash routes support direct refresh on a static host. |
| State | [usePortfolio](src/hooks/usePortfolio.js) owns the current holdings; [useRefresh](src/hooks/useRefresh.js) batches linked symbols. Calculations are derived, never persisted as a second source of truth. |
| Domain | [Portfolio calculations](src/lib/finance.js), [calendar](src/lib/calendar.js), [projections](src/lib/project.js), decimal.js-light for money products and totals, Papa Parse for CSV. |
| API | Python 3.12, Flask, Flask-CORS, cachetools, Gunicorn and a replaceable [provider](backend/provider.py). The [client](src/services/quotes.js) uses native fetch and cancellation. |
| Quality | Vitest, React Testing Library, pytest, Playwright Chromium and [GitHub Actions](.github/workflows/ci.yml). |

**Why this boundary?** The browser already has the quantities and assumptions. Local calculations keep those inputs off the server and make the charts work during an outage. Flask handles the work that benefits from a shared boundary: provider validation, request limits and caching. There is no duplicate server-side portfolio calculation. JavaScript was retained for this iteration; input validation still happens at runtime even if static types are added later.

## Financial methodology

| Metric | Rule |
| --- | --- |
| Market value | Shares times current price in the listing currency. |
| Estimated annual income | Shares times **annual** dividend per share, before fees and taxes. An explicit zero is meaningful. A missing rate is unknown. |
| Monthly average | Annual income divided by 12. It is not the expected deposit in every month. |
| Portfolio yield | Total annual income divided by total market value in one currency. Withheld if either side is incomplete or the denominator is zero. |
| Allocation | Each known, converted value divided by the sum of those values. Partial coverage is labelled. |
| Currency | The rate is CAD per USD. Multiply USD by this rate for CAD; divide CAD by it for USD. Demo FX is fixed at 1.35. My Portfolio uses a manually entered, time-stamped rate or separate totals. |

**Example.** A USD 100 position paying USD 4 annually and a CAD 25 position paying nothing have a combined value of CAD 150 at 1.25 CAD/USD. Income is CAD 5. Yield is 5 / 150, or 3.33%, rather than the unweighted average of 2%. The app keeps sub-cent amounts until display. Inputs, ratios and projections still use JavaScript numbers; this is an estimator, not an accounting ledger.

**Calendar.** Each scheduled annual payout is divided evenly across its selected payment months. Unscheduled income can appear in annual income but not in scheduled totals. The sample uses a fixed 15 December 2026 snapshot. Provider history supplies ex-dates; a payment date is shown only when separately reported. A distribution by an issuer does not establish what a particular investor received. The app has no transaction history and does not infer historical returns or invent future payment days.

**Growth model.** One hypothetical share starts at $1. Each month, opening shares earn one twelfth of their annual payout. At month `m`, price is `(1 + priceGrowth)^(m/12)` and annual payout per share is `startingYield × (1 + dividendGrowth)^(m/12)`, with rates expressed as fractions. End-of-month contributions and optional reinvestment buy fractional shares at that month's price. New shares earn income next month. Without DRIP, withdrawn cash is tracked outside portfolio value. The target is the first month the annualized income divided by 12 reaches the requested amount. A target can be met initially or missed entirely. Scenarios ignore taxes, fees, changing FX and market volatility. They are not forecasts or investment advice.

## Personal data and CSV

Only the current browser and origin have the local portfolio. This is unencrypted browser storage, not a secure account or a backup. Changing domains, profiles or devices does not transfer holdings. Avoid shared devices and do not commit exports. Only requested ticker symbols are sent to the optional quote API, never share counts, CSV files or scenario inputs.

[Storage handling](src/lib/storage.js) reads both legacy keys, `stocks` and `dividend-tracker-stocks`, before any edits. It preserves the originals, prompts if both have holdings and stores new edits separately in `dt:personal:1` or `dt:demo:1`. Verify missing legacy currencies by editing the position before relying on totals or reimporting. If data is damaged, a newer write is detected or storage is unavailable, the interface warns that changes are temporary. Export before leaving or switching portfolios. Information already lost by an older version cannot be recovered here.

In **My Portfolio**, import a comma-delimited file with `symbol,shares,currency`. The other columns below are optional. Leave unknown amounts blank, enter annual payouts per share and use `|` between payment months.

```csv
symbol,shares,currency,name,price,dividendRate,months
ABC,2.5,CAD,Example Canadian Holding,40,2,1|4|7|10
XYZ,3,USD,Example US Holding,50,0,
```

Files are previewed before import. Each file is limited to 250 rows and 250,000 bytes. Invalid or duplicate symbols reject the whole import. Shares must be positive, with up to eight decimal places. Demo import accepts catalogue symbols and quantities only; bundled quotes take precedence. Export includes all positions, escapes formula-like text and omits provider links, history, FX and preferences. Reimported personal quotes are manual snapshots.

## Optional Flask API

From the repository root, use a separate terminal. The development requirements include the pinned runtime packages and test tools. Use `requirements.txt` alone for a runtime install.

```sh
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-dev.txt
python server.py
```

Verify the local API with `curl http://127.0.0.1:5000/api/health`. The expected body is `{"status":"ok"}`. The default provider is **offline**; a single quote returns a safe 503 until a provider is enabled. The demo does not poll health or request quotes. For a repeatable successful request without market access, run `python -m scripts.benchmark` or the mocked API tests.

### Configuration

Use [.env.example](.env.example) as the reference for an untracked `.env`. Restart the affected process after editing. Values prefixed `VITE_` are public at build time. Never put credentials there.

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | `/api` in development, unset in production | API base including `/api`. An empty value disables client lookups. |
| `PORT` | `5000` | Local Flask port and Vite development proxy target. |
| `DATA_PROVIDER` | `offline` | `yfinance` is opt-in for authorised use only. |
| `ALLOWED_ORIGINS` | Empty | Comma-separated exact browser origins including scheme and optional port, without paths or wildcards. No credentials. |
| `CACHE_SECONDS` | `900` | Successful quote/history lifetime per process. Set to zero to avoid retaining results. |
| `PROVIDER_TIMEOUT_SECONDS` | `6` | Server wait budget for a single lookup or the entire batch, maximum 30 seconds. The browser stops waiting after 12 seconds. |
| `RATE_LIMIT_PER_MINUTE` | `60` | Requests per direct peer per process, excluding health and preflight. |

Vite proxies local `/api` calls. In **My Portfolio**, choose **Flask lookup** only with a configured service. Refresh sends linked tickers in batches of up to ten and retains previous records for failed symbols. History is loaded on demand. Quotes carry the server retrieval time, not an exchange trading timestamp. Manual prices and FX can become stale until edited.

**Data rights.** The [yfinance project](https://github.com/ranaroussi/yfinance#readme) describes personal use. [Yahoo's terms](https://legal.yahoo.com/us/en/yahoo/terms/otos/index.html) restrict automated collection. An open-source client is not a data licence. No permission for public redistribution is assumed. Keep the public demo on bundled data and verify the applicable terms and permissions before enabling any external provider.

### HTTP contract

Seven method/path combinations expose four operations. Aliases preserve compatibility with earlier clients.

| Method and path | Successful response |
| --- | --- |
| `GET /api/health` | Process liveness only. No upstream call. |
| `GET /api/stocks/<symbol>` | Quote with symbol, name, currency, price, annual `dividendRate`, fractional `dividendYield`, forward EPS, dates, source and retrieval time. |
| `GET /api/dividends/<symbol>` | Same quote representation. |
| `GET /api/dividend?symbol=...` | Original query-string route. |
| `GET /dividend?symbol=...` | Original unprefixed alias. |
| `GET /api/dividends/<symbol>/history` | Symbol, source and one year of positive historical distributions indexed by ex-date. Unknown payment dates are null. |
| `POST /api/stocks/batch` | Send `{"symbols":["RY.TO","MSFT"]}`. An HTTP 200 envelope contains `quotes` and per-symbol `errors` with status. Validate 1–10 inputs, then deduplicate before lookup. |

A ticker is normalized to uppercase. Quote and history reads expose `X-Cache: HIT` or `MISS`. The API rejects invalid input (400), missing resources (404), oversized request bodies (413), unsupported currencies (422) and excess requests (429, `Retry-After`). Provider failures return 502, 503 or 504. Errors have `error`, `code` and `requestId`, matching `X-Request-ID`. Application logs record the endpoint, status, duration and request ID rather than raw exceptions or portfolio data. Hosting access logs can still record request URLs.

## Tests and measurements

```sh
npm run lint
npm run coverage
npm run build
npx playwright install chromium
npm run e2e
npm run size
python -m pytest tests --cov=backend --cov-report=term-missing --cov-report=html:coverage-python
python -m scripts.benchmark
```

Activate the Python environment first for the last two commands. Playwright starts a preview on port 4181 by default. To run the same four journeys against the deployed site in isolated desktop and mobile browser sessions:

```sh
PLAYWRIGHT_BASE_URL=https://dividend-tracker-pearl.vercel.app npm run e2e
```

[GitHub Actions](https://github.com/cho3sang/dividend-tracker/actions/workflows/ci.yml) runs frontend and backend checks on pushes and pull requests and uploads coverage reports. It does not publish the app. See [BENCHMARKS.md](BENCHMARKS.md) for the verification scope, local measurements and reproduction steps.

## Hosting on a zero-dollar budget

**Public deployment.** The [live site](https://dividend-tracker-pearl.vercel.app/) is a standalone Vite build on Vercel Hobby. All five views run without Flask. The site uses bundled sample data or manual entries in this browser. Linked quotes and external history are disabled. The optional Python service is not deployed.

[Vercel Hobby](https://vercel.com/docs/plans/hobby) has usage caps and [personal/non-commercial conditions](https://vercel.com/legal/terms). Confirm eligibility before publishing. [Vite deployment](https://vercel.com/docs/frameworks/frontend/vite) uses [vercel.json](vercel.json) to build `dist` with security headers. No service or database is required. A hash such as `/#calendar` survives a refresh without server rewrites.

1. To deploy a separate copy, run the local checks and leave `VITE_API_URL` unset, including in local environment files.
2. Sign in with `npx vercel login`. Use a personal Hobby scope and a new project. Choose Vite, `npm run build`, `dist` and no environment variables. Run `npx vercel --prod` only when ready to publish. The [first deployment can be production](https://vercel.com/docs/cli/deploy).
3. Open the production URL signed out. Run the Playwright command above with your own deployment URL. Confirm the ten-position demo, edit and reset, refresh `/#calendar` and check for unexpected data requests.

**Optional API.** [render.yaml](render.yaml) prepares one Gunicorn worker on a [Render Free web service](https://render.com/docs/free) with automatic deploys off and external data disabled. Free services spin down after 15 minutes idle, share a workspace allowance and have ephemeral storage. Do not provision this for the standalone demo. If approved and licensed later, review the [Blueprint](https://render.com/docs/blueprint-spec), set only the exact frontend origin, recheck trusted proxy handling, enable the authorised provider and configure the frontend API base. For a different API origin explicitly allow just that HTTPS origin in `connect-src` in `vercel.json` and rebuild. CORS is a browser policy, not authentication.

## Limits and next steps

- The cache, rate limits and in-flight requests are per process. A timeout bounds the caller's wait; a blocked upstream thread may finish later. Use a provider with transport-level deadlines and a shared cache before scaling the service.
- A quoted annual dividend is assumed to use the listing currency unless the provider indicates a conflict. Cross-listed securities, fund distributions and special dividends need independent verification. A future provider should supply explicit dividend currencies, effective dates and licensed FX.
- A transaction ledger would be required to verify received dividends and calculate historical returns. Further work could add a versioned full backup, stronger multi-tab conflict handling, TypeScript at the API boundary and broader browser/accessibility testing.

[Original audit](docs/implementation-plan.md) · [Delivery checklist](TASKS.md)

