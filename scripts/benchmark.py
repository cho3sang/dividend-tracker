"""Run from the repository root using python -m scripts.benchmark."""

import json
import logging
from statistics import median, quantiles
from time import perf_counter, sleep

from backend import create_app
from backend.validation import normalize_quote


class SyntheticProvider:
    def __init__(self):
        self.calls = 0

    def fetch(self, symbol, dataset, timeout):
        self.calls += 1
        sleep(0.025)
        return normalize_quote(
            symbol, {"symbol": symbol, "currency": "CAD", "currentPrice": 10, "dividendRate": 1}
        )


def measure():
    provider = SyntheticProvider()
    app = create_app({"CACHE_SECONDS": 300, "RATE_LIMIT_PER_MINUTE": 1000}, provider)
    app.logger.setLevel(logging.WARNING)
    client = app.test_client()
    results = {"health": [], "miss": [], "hit": []}
    for index in range(51):
        for key, timings in results.items():
            path = "/api/health" if key == "health" else f"/api/stocks/TEST{index}"
            start = perf_counter()
            response = client.get(path)
            duration = (perf_counter() - start) * 1000
            assert response.status_code == 200
            if key != "health":
                assert response.headers["X-Cache"] == key.upper()
            if index:
                timings.append(duration)
    assert provider.calls == 51
    for name, samples in results.items():
        print(
            json.dumps(
                {
                    "path": name,
                    "n": len(samples),
                    "median_ms": round(median(samples), 3),
                    "p95_ms": round(quantiles(samples, n=100, method="inclusive")[94], 3),
                }
            )
        )


if __name__ == "__main__":
    measure()
