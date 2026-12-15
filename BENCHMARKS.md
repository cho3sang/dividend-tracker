# Dividend Tracker measurements

Local verification on 15 December 2026, Toronto time. These results describe the standalone production build and a separate, in-process Flask test client. They are not measurements of a public deployment, real users, a brokerage or Yahoo Finance.

## Production smoke test

On 15 December 2026, the [production demo](https://dividend-tracker-pearl.vercel.app/) returned HTTP 200 without authentication. All four browser journeys passed on both desktop and mobile Chromium against this URL. A signed-out check of the five views found ten initial positions, no page errors and no external data requests. These are repeat executions of the tests below, not additional distinct tests. The Lighthouse, bundle and Flask measurements below remain local results.

```sh
PLAYWRIGHT_BASE_URL=https://dividend-tracker-pearl.vercel.app npm run e2e
```

## Environment

- macOS 26.3.1, arm64. Node 25.8.2, npm 11.11.1, Python 3.12.16.
- Vite 7.3.8, Vitest 4.1.12, Playwright 1.66.0, Flask 3.1.3. Dependency versions are in [package-lock.json](package-lock.json), [requirements.txt](requirements.txt) and [requirements-dev.txt](requirements-dev.txt).
- Fresh demo session with the ten default positions. No quote API or credentials. The CI workflow targets Node 24 and Python 3.12; local checks do not establish a hosted CI result.

Follow the [local setup](README.md#run-locally) and [Python setup](README.md#optional-flask-api). Keep `VITE_API_URL` unset and activate the Python virtual environment.

## Tests

| Suite | Distinct tests | Local executions passed | What they exercise |
| --- | ---: | ---: | --- |
| Vitest and React Testing Library | 33 | 33 | Valuation, FX, unequal weights, missing fields, monthly estimates, DRIP, CSV, migration, quota errors, partial refresh and on-demand history |
| pytest | 12 | 12 | Flask routes, provider normalization, timeouts, shared in-flight work, cache expiry, redaction, request limits and CORS |
| Playwright | 4 | 8 | Each journey on desktop 1280 × 960 and touch-emulated mobile 390 × 844 in Chromium |
| **Total** | **49** | **53** | Mobile repeats are executions, not additional distinct tests |

The browser journeys cover API-blocked demo changes and reset; calendar, projection and theme controls; manual entry and cancellation of a destructive action; CSV import/export, FX and portfolio isolation. The checks use synthetic data. No live quote correctness, Safari or physical mobile devices were tested.

```sh
npm ci
npm run lint
npm run coverage
npm run build
npx playwright install chromium
npm run e2e
python -m pytest -q tests --cov=backend --cov-report=term-missing --cov-report=html:coverage-python
```

### Coverage

| Scope | Measurement | Result |
| --- | --- | ---: |
| All frontend application files | V8 lines | 448/615 (72.84%) |
| All frontend files | V8 branches | 480/708 (67.79%) |
| `src/lib`, including storage, CSV and formatting | V8 lines | 191/201 (95.02%) |
| `src/lib/finance.js` | V8 lines | 51/51 (100%) |
| `src/lib/project.js` | V8 lines | 25/25 (100%) |
| `backend` package | pytest-cov statements | 207/218 (95% rounded) |

Open `coverage/index.html` and `coverage-python/index.html` locally. [Vitest configuration](vitest.config.js) includes production JS and JSX under `src`. [pytest coverage](.github/workflows/ci.yml) measures the backend package, not the launcher, scripts or tests. Browser coverage is not merged into V8 unit-test coverage. Some chart components, settings and projections are exercised only in Chromium, not by the component tests. Executing every line of a utility does not test every possible input.

## Bundle

Run `npm run build` and then `npm run size`. The [measurement script](scripts/bundle-size.mjs) reads every file under `dist`, uses Node's default gzip settings separately on text files and counts WOFF2 fonts as-is. Results are bytes, not kilobytes.

| Content | Files | Raw bytes | Compressed bytes |
| --- | ---: | ---: | ---: |
| JavaScript | 5 | 794,310 | 241,266 |
| CSS | 1 | 23,011 | 6,674 |
| WOFF2 | 2 | 55,160 | 55,160 |
| HTML | 1 | 604 | 364 |
| SVG | 1 | 296 | 194 |
| **All assets** | **10** | **873,381** | **303,658** |

This includes lazy-loaded calendar, chart and projection code. It is not an initial-page network transfer measurement. HTTP headers, CDN compression, caching and the font subsets requested by a browser can change what is transferred.

## Lighthouse

Three sequential Lighthouse 13.8.0 navigations to the local Vite production preview root, simulated mobile throttling, Playwright's headless Chrome 160. Default storage reset, no provider, no report warnings. Do not compare a local score directly with real-world field performance.

| Run | Performance /100 | Accessibility /100 | Largest contentful paint | Total blocking time | Layout shift |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 99 | 100 | 754 ms | 78 ms | 0.054 |
| 2 | 100 | 100 | 753 ms | 47 ms | 0.054 |
| 3 | 100 | 100 | 753 ms | 29 ms | 0.054 |

To reproduce, build first. Start the preview in one terminal:

```sh
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

In another terminal, from the project root, run one audit at a time. The audit tool is separate from application dependencies.

```sh
export CHROME_PATH="$(node -p "require('playwright').chromium.executablePath()")"
for run in 1 2 3
do
  npx --yes lighthouse@13.8.0 http://127.0.0.1:4173/ \
    --only-categories=performance,accessibility \
    --chrome-flags="--headless --disable-gpu" \
    --output=json --output-path="/tmp/dividend-lighthouse-$run.json" --quiet
done
node -e 'for (const i of [1,2,3]) { const r = require("/tmp/dividend-lighthouse-"+i+".json"); console.log(i, r.categories.performance.score*100, r.categories.accessibility.score*100) }'
```

The scores apply only to the initial overview. Automated accessibility checks do not certify WCAG compliance. Additional opportunities include reducing unused chart code and reserving more chart space while components load. To recreate the actual README images using isolated demo sessions, run `npm run screenshots` while that preview is running.

## API and caching

The Flask URL map has **seven application method/path pairs** ignoring implicit HEAD/OPTIONS and Flask's static route. These are **four operations**: health, single quote (four compatible paths), dividend history and batch quotes. See the [HTTP contract](README.md#http-contract).

```sh
python -c 'from server import app; print([r.rule for r in app.url_map.iter_rules() if r.endpoint != "static"])'
python -m scripts.benchmark
```

The [benchmark](scripts/benchmark.py) injects a synthetic provider with a 25 ms sleep and a 300-second cache. It times sequential `client.get` calls using `perf_counter` with info logging disabled. Each iteration checks health, requests a unique symbol for a miss, then repeats it for a hit. The first iteration warms up the process and is discarded. The script verifies HTTP status, both cache headers and exactly 51 provider calls across the 51 iterations. The 95th percentile uses inclusive interpolation.

| Request | Timed samples | Median | p95 |
| --- | ---: | ---: | ---: |
| Health check | 50 | 0.202 ms | 0.486 ms |
| Uncached quote | 50 | 29.839 ms | 30.905 ms |
| Cached quote | 50 | 0.406 ms | 0.753 ms |

The repeat request avoids the artificial delay and provider call. This experiment excludes network transit, TLS, a production web server, host cold starts, concurrent load and real provider variability. Changing the artificial delay changes the apparent speedup. Do not describe this as a production latency improvement.

## Dependency checks

`npm audit` and `npm audit --omit=dev` reported zero known vulnerabilities. `uvx pip-audit --no-deps --disable-pip -r requirements.txt` reported no known vulnerabilities for the pinned runtime list; `uv pip check --python .venv/bin/python` found compatible packages. These checks are time-sensitive and do not establish the absence of security defects.

## Resume bullets

- Built a React and Flask dividend tracker with interactive Recharts dashboards, CAD/USD valuation, market-value-weighted yield and month-by-month dividend reinvestment simulations.
- Implemented a Python REST API with batch quote lookups, TTL caching, rate limits and request deadlines; measured median cache-hit latency of 0.406 ms versus 29.839 ms for misses in a controlled local benchmark with a simulated provider.
- Developed 49 automated tests using Vitest, React Testing Library, pytest and Playwright, achieving 95% backend statement coverage and testing four end-to-end workflows across desktop and mobile Chromium layouts.
