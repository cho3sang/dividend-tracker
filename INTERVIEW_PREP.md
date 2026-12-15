# Dividend Tracker interview guide

Use this as a rehearsal guide. Practise the examples, then describe the decisions in your own words. The [README](README.md) has the commands and API contract. [BENCHMARKS.md](BENCHMARKS.md) separates measured local results from future goals.

## A 60-second explanation

> I built Dividend Tracker to answer a question for someone holding Canadian and US stocks: how much dividend income might this portfolio generate, and when might it arrive?
>
> The React dashboard opens with ten fictional positions, so I can demonstrate the entire experience without an account or a market-data connection. You can edit fractional shares, switch currencies and compare reinvesting dividends with taking them as cash.
>
> One problem I found in the earlier version was that missing financial values could turn into zero. I changed the calculations to preserve unknowns, show partial totals and withhold portfolio yield when a reliable calculation isn't possible.
>
> I also built a Flask API for optional quotes, with validation, batching, caching and timeouts. I tested it with simulated provider responses and used Playwright to verify that the demo still works with API traffic blocked. That gave me a way to demonstrate both financial correctness and failure handling.

## Show the application

| Time | What to do | What to explain |
| --- | --- | --- |
| 0–15 seconds | Open a fresh session and toggle **Monthly / By holding**. | The sample is bundled. Annual income divided by twelve is an average; actual payment months differ. |
| 15–30 seconds | Edit `RY.TO` from 65 to 66 shares. | One more share adds CAD 176.80 to sample market value and CAD 6.16 to estimated annual income. Every view uses the same inputs. |
| 30–45 seconds | Select an ex-date in **Dividend Calendar**. | An ex-date, an issuer payment date and a personal cash receipt are different records. |
| 45–60 seconds | Change the contribution and toggle **DRIP**. | The two scenarios share assumptions. Cash is either withdrawn or used to buy shares once. |
| Follow-up | Open the [API tests](tests/test_api.py) or run `python -m scripts.benchmark`. | The backend is optional. Show how you can test a full request, a provider failure and repeated reads without sending data to Yahoo. |

Reset the sample in Settings before a second walkthrough. Never display your own holdings or a real export during an interview.

## Follow one request

For a demonstration with no external provider, start with a demo edit. The [editor](src/components/Dialogs.jsx) validates the quantity, looks up the sample symbol and calls `commit` in [usePortfolio](src/hooks/usePortfolio.js). React renders from the new rows. [analyse](src/lib/finance.js) derives value, income, yield and weights. No server needs to know the number of shares.

For a linked quote in My Portfolio, **with an authorised provider configured**, the flow is different:

1. [quotes.js](src/services/quotes.js) checks the ticker. The browser sends an HTTP GET for one symbol, or a POST with a short JSON list for a refresh. HTTP is the request/response protocol; JSON is how the app represents the fields.
2. [create_app](backend/__init__.py) sets a request ID, checks the direct peer's request limit and applies the configured browser-origin policy. [Routes](backend/routes.py) select the operation. [Validation](backend/validation.py) rejects malformed symbols before any provider call.
3. [QuoteService](backend/service.py) checks the in-memory cache. On a miss it either joins a pending request for the same key or schedules a bounded provider task. A successful result is reusable until its lifetime expires.
4. The [adapter](backend/provider.py) is the only layer that talks to yfinance. A quote comes from its information record. A separate history call reads positive distributions from a time-indexed table. The server normalizes the result and returns JSON.
5. The browser checks that the response matches the symbol and supported units. It joins the quote to local shares and the user's schedule. During a partial refresh, failed symbols keep their old records and timestamps. A failed lookup does not need to destroy the rest of the portfolio.

## Twenty interview questions

### 1. Is this a full-stack project if the demo works without Flask?

Yes. I implemented a React client and a separate Python HTTP service, and the client can request linked quotes and history from that service. The recruiter demo deliberately exercises the browser path, not a live backend. I would make that distinction explicit instead of implying every visit calls Flask. If asked for backend evidence, I can show the URL map, tests and benchmark.

### 2. What did you change in the original architecture?

The original app mixed rendering, requests, persistence and financial calculations in one large component. I moved portfolio state and refreshing into hooks, calculations into standalone functions and HTTP handling into a client module. Flask now separates routing, validation, reusable lookup logic and provider-specific calls. That lets me test a formula with a small input array and test an HTTP failure without starting a browser.

### 3. How does React update every number after a share edit?

State is the information React should remember between renders. The portfolio hook owns the rows; summary cards and charts receive calculated values based on those rows. The editor creates an updated array and commits it after validation. I don't store a second annual total that could go stale. The form dialog, selected month and hypothetical scenario are local UI state because changing them should not rewrite holdings.

### 4. What was a real bug you found, and how did you prevent it returning?

The old app started with an empty array and used separate effects to read and write browser storage on mount. The save effect could persist the initial empty array before the read took effect. Development Strict Mode exposed that problem. I now read saved data in a state initializer and write only after user actions. A [regression test](src/App.test.jsx) mounts under Strict Mode with a seeded legacy record, remounts and verifies that no write occurred.

### 5. How do you keep personal and demo data separate?

Each has a different storage key. Switching modes remounts the workspace, so an open editor, pending request or unsaved form cannot silently become part of the other portfolio. The demo stores only symbols and quantities and reloads its fixed prices from the catalogue. Both legacy personal keys remain untouched. A stale-tab comparison detects many conflicting writes, but localStorage is not transactional or encrypted. A proper multi-user system would need a different design.

### 6. What makes the Flask interface REST-style?

A client identifies resources using URLs and sends standard HTTP requests. `GET /api/stocks/RY.TO` reads one representation. `POST /api/stocks/batch` accepts up to ten symbols in JSON because a batch is easier to validate in a request body; it does not create holdings. The server does not keep a per-user session. Seven paths cover four operations because several quote paths are compatibility aliases. A 200 for the batch means the envelope was processed, so I also inspect per-symbol errors.

### 7. Does yfinance count as using an API, and why isn't it enabled publicly?

Yes. My code calls a Python library that makes requests to Yahoo Finance. The browser would call my Flask API, not Yahoo directly. Needing no client API key does not grant a right to collect or redistribute data. The [project's notice](https://github.com/ranaroussi/yfinance#readme) and [Yahoo terms](https://legal.yahoo.com/us/en/yahoo/terms/otos/index.html) are reasons to keep public examples synthetic. To change providers, I'd implement the adapter contract, verify units, update the client's source validation and run contract tests.

### 8. Why validate in both the browser and the backend?

Browser validation gives quick feedback; it cannot protect a server from a different client. Flask checks symbol syntax and the complete batch before I/O. A syntactically valid symbol is still not proof that a security exists. The adapter verifies the returned identity, currency and numeric fields. The browser checks the response again because a proxy or an upstream schema change can produce an unexpected payload, even with HTTP 200.

### 9. What happens if the provider is slow or fails?

A service deadline limits how long the request waits. A timeout becomes HTTP 504, an unavailable service can produce 503 and an unexpected provider failure becomes 502. Users see a safe message; a request ID can connect it to structured logs. A batch uses a shared deadline, so ten slow symbols do not each get a new full allowance. A timed-out thread may still complete. Four worker threads and a cap on pending jobs limit that exposure, but do not cancel the underlying transport.

### 10. How does caching work, and what did you measure?

A TTL cache stores successful responses for a fixed time. Its key combines symbol and dataset so history never substitutes for a quote. The default lifetime is 900 seconds, the capacity is 512 entries and concurrent requests can share pending work. A cache hit skips provider I/O, but can return an older snapshot. In 50 measured pairs with a simulated 25 ms provider delay, median local times were 29.839 ms for a miss and 0.406 ms for a hit. That is a controlled comparison, not a production speed claim.

### 11. What do CORS and rate limiting protect?

CORS tells browsers which origins can read a cross-origin response. It does not authenticate a user, block all requests or stop a script outside the browser. The API separately limits request frequency per direct peer and returns 429 with a retry time. The limit is per process and uses fixed windows. Behind a proxy, many clients could appear as one address. I would configure a known proxy boundary or enforce limits at the gateway before exposing a high-volume service.

### 12. How are dividend income and weighted yield calculated?

Shares times annual payout per share gives estimated yearly income. Shares times current price gives market value. After converting both to one currency, I divide the total income by total value. For CAD 125 at 4% and CAD 25 at 0%, income is CAD 5 on CAD 150, so yield is 3.33%. Taking a simple average would give 2% and give the smaller position too much influence. The unequal-weight case is covered in [finance.test.js](src/lib/finance.test.js).

### 13. How do you handle exchange rates and decimal precision?

The unit is Canadian dollars per US dollar. At a hypothetical rate of 1.25, USD 80 becomes CAD 100 by multiplication. The reverse conversion divides. I convert both income and market value, and keep separate subtotals if no valid conversion exists. Decimal arithmetic handles products and sums so small payouts aren't rounded away per row. The UI formats the result. Projections and ratios still use JavaScript numbers; I wouldn't use this implementation to settle trades.

### 14. Why not replace every missing dividend with zero?

Zero means the rate is known and contributes no income. Missing means the rate cannot be established. JavaScript's `Number(null)` returns zero, so blindly coercing a field can create a convincing but incorrect result. I check the input type and finiteness before using it. Known subtotals display how many positions are included, and I suppress the portfolio yield if coverage is incomplete. That tells someone what information they need to fix.

### 15. How can annual income differ from scheduled calendar income?

A stock may have a known annual rate without a known payment schedule. Its income can contribute to the annual estimate, but I cannot assign it to a month. For scheduled holdings I distribute payments evenly across selected months. A historical ex-date is not a payment date and neither proves the user owned eligible shares. I would need transaction and broker-payment records to show received income rather than estimates.

### 16. How do you prevent double-counting dividends in projections?

The model starts with $1 units and grows their price independently from their annual payout per share. Each month opening shares earn a dividend. End-of-month contributions and, only with DRIP, that dividend purchase new fractional shares. Without DRIP the dividend goes to a separate cash total. I never add dividend yield to price growth as well. A simple check starts at $1,000 with 12% yield and no other changes. DRIP produces `1000 × 1.01^12`; without DRIP the holdings stay at $1,000 and cash totals $120.

### 17. What can go wrong with a CSV import?

Duplicate symbols could double-count a holding. Invalid currency or a missing column could silently corrupt totals. A company name that starts with a formula character can be interpreted by spreadsheet software when opened. I enforce size, row and field constraints, parse quoted commas, validate the whole file before confirmation and escape formula-like text on export. Tests cover invalid rows and tiny fractional shares. CSV exports are snapshots, not complete backups of settings or provider history.

### 18. How would you explain your testing strategy?

I test business rules directly with Vitest, then render important workflows with React Testing Library. pytest exercises requests through the Flask test client with replaceable providers, including failures, timeouts and controlled cache expiry. Playwright opens the production build and performs four workflows at two viewports. One test intercepts API requests and fails if the demo tries to make any. There are 49 distinct tests and 53 local executions; browser work is not counted in the unit coverage report.

### 19. What happens on GitHub, and how would you deploy it?

The [workflow](.github/workflows/ci.yml) defines two jobs. One installs locked npm packages, lints, tests, builds and runs Chromium smoke tests. The other installs pinned Python packages and runs pytest. Coverage is uploaded for inspection. CI checks changes; deployment is separate and requires approval. The frontend builds into static assets for Vercel with no market API configured. The optional Render configuration launches Gunicorn, not the Flask development server. The [public demo](https://dividend-tracker-pearl.vercel.app/) runs on Vercel Hobby. I verified it signed out and ran the browser journeys against its production URL. The optional Flask service was not published.

### 20. What would you change to serve thousands of users?

I would first measure traffic, cache hit rate, provider limits, errors and p95 latency under representative load. Static assets can be cached at the edge and portfolio calculations already run on each visitor's device. If provider calls became the bottleneck, I would confirm licensing, add a shared cache and limits across workers, and load-test with a synthetic provider. Only a requirement for account sync or verified history would justify authenticated storage, ownership checks, a transaction ledger and backup policies. None of that scaling work is claimed as complete.

## Before an interview

- Run the walkthrough once with Flask stopped. Explain why the interface still works.
- Read [one financial test](src/lib/finance.test.js) and [one backend test](tests/test_api.py). Change a sample input on paper, predict the result, then check the code.
- Be precise about what is verified. A local Lighthouse result is not a production service guarantee, 95% statement coverage does not mean 95% of defects were found, and simulated quotes are not current market information.
- A credible next step is to add an explicit transaction and payment history before showing realized income. Explain what information is missing today and why that affects the maths.
