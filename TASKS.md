# Dividend Tracker delivery checklist

This checklist tracks the browser-first demo scope. The earlier engineering review records a broader, superseded roadmap.

- [x] Inspect repository, history, existing calculations, API and dependencies. Baseline lint and build pass. Production-only npm audit flags four packages.
- [x] Bundle sample holdings, isolate guest data and test storage recovery. Foundation checks passed with 10 Vitest cases, lint and production build.
- [x] Verify market value, yield, currency conversion, income charts and holdings workflows.
- [x] Prepare a static Vercel build and environment template. CSV and quote tests, lint and production build passed (15 tests).
- [x] Modularize Flask and test quote validation, limits, caching and failures. 10 pytest cases passed using a mock provider. Frontend checks and build passed.
- [x] Test dividend calendar and hypothetical growth with and without DRIP.
- [x] Verify the production build on desktop and mobile, including backend-free journeys.
- [x] Run coverage, three Lighthouse audits and a synthetic cache benchmark. Configure GitHub Actions checks. See [reproducible results](BENCHMARKS.md).
- [x] Capture five sample-only screenshots. Rewrite the [README](README.md), document three [resume bullets](BENCHMARKS.md#resume-bullets) and prepare the [interview guide](INTERVIEW_PREP.md).
- [x] Run final local checks: 33 Vitest tests, 12 pytest tests, four browser journeys at two viewports, lint and production build. No known vulnerabilities reported by npm audit or the Python runtime dependency audit. Hosted CI has not been verified.
- [ ] Owner approval and hosting access required for public deployment and URL verification.
