import json
from threading import Event
from unittest.mock import Mock, patch

import pandas as pd
import pytest

from backend import create_app
from backend.provider import YahooProvider
from backend.service import QuoteService
from backend.validation import ApiError, normalize_quote


@pytest.fixture
def provider():
    fake = Mock()
    fake.fetch.side_effect = lambda symbol, dataset, timeout: normalize_quote(
        symbol,
        {
            "symbol": symbol,
            "shortName": "Fixture",
            "currency": "CAD",
            "currentPrice": 50,
            "dividendRate": 2,
            "forwardEps": -3,
            "dividendYield": 4,
        },
    )
    return fake


@pytest.fixture
def client(provider):
    return create_app(
        {"TESTING": True, "ALLOWED_ORIGINS": "https://tracker.example"}, provider
    ).test_client()


def test_legacy_and_new_aliases_reuse_quotes(client, provider):
    results = [
        client.get(path)
        for path in [
            "/api/dividend?symbol=%20ry.to%20",
            "/dividend?symbol=RY.TO",
            "/api/stocks/ry.to",
            "/api/dividends/RY.TO",
        ]
    ]
    assert [response.headers["X-Cache"] for response in results] == ["MISS", "HIT", "HIT", "HIT"]
    provider.fetch.assert_called_once()
    assert all(r.json == results[0].json for r in results)
    assert results[0].json["dividendYield"] == 0.04
    assert results[0].json["forwardEps"] == -3


def test_bad_inputs_never_call_the_provider(client, provider):
    for symbol in ("", "   ", "a/b", "X" * 40, "A.%40", "A+B"):
        result = client.get("/api/dividend", query_string={"symbol": symbol})
        assert result.status_code == 400
        assert result.json["requestId"] == result.headers["X-Request-ID"]
    for body in ([], {}, {"symbols": []}, {"symbols": ["BRK-B", None]}, {"symbols": ["TD"] * 11}):
        assert client.post("/api/stocks/batch", json=body).status_code == 400
    assert client.post("/api/stocks/batch", json={"symbols": ["A" * 9000]}).status_code == 413
    provider.fetch.assert_not_called()


def test_batch_preserves_partial_success(client, provider):
    provider.fetch.side_effect = [{"symbol": "TD.TO"}, ApiError(404, "unknown_symbol", "Unknown.")]
    result = client.post("/api/stocks/batch", json={"symbols": ["td.to", "TD.TO", "XYZ"]})
    assert result.json["quotes"] == [{"symbol": "TD.TO"}]
    assert result.json["errors"]["XYZ"]["status"] == 404
    assert provider.fetch.call_count == 2


def test_invalid_numbers_never_become_json_nan_or_zero():
    base = {"symbol": "MSFT", "currentPrice": 123, "currency": "USD"}
    for value in [float("inf"), "NaN", "", None, True, {}, -1]:
        quote = normalize_quote("MSFT", {**base, "dividendRate": value})
        assert quote["dividendRate"] is None and quote["dividendYield"] is None
        json.dumps(quote, allow_nan=False)
    assert normalize_quote("MSFT", {**base, "dividendRate": 0})["dividendYield"] == 0
    assert (
        normalize_quote("MSFT", {**base, "dividendRate": 3, "dividendCurrency": "CAD"})[
            "dividendRate"
        ]
        is None
    )


def test_invalid_price_falls_back_to_a_verified_market_price():
    result = normalize_quote(
        "ABC",
        {
            "symbol": "ABC",
            "currency": "CAD",
            "currentPrice": -1,
            "regularMarketPrice": 40,
            "dividendRate": 2,
        },
    )
    assert result["price"] == 40
    assert result["dividendYield"] == 0.05


def test_ambiguous_data_is_rejected():
    for info in [
        None,
        {},
        {"symbol": "XYZ"},
        {"symbol": "A", "currency": "EUR"},
        {"symbol": "A", "currency": "CAD"},
    ]:
        with pytest.raises(ApiError):
            normalize_quote("A", info)


def test_mock_yahoo_history_preserves_ex_dates_without_guessing_payment_dates():
    with patch("yfinance.Ticker") as ticker:
        ticker.return_value.history.return_value = pd.DataFrame(
            {"Dividends": [0, 0.5, float("nan")]}, index=pd.date_range("2025-01-01", periods=3)
        )
        ticker.return_value.info = {
            "symbol": "AAPL",
            "currency": "USD",
            "currentPrice": 50,
            "exDividendDate": 1735776000,
            "dividendDate": 1736467200,
        }
        api = create_app({"TESTING": True}, YahooProvider()).test_client()
        history = api.get("/api/dividends/AAPL/history")
        assert history.json["history"] == [{"exDate": "2025-01-02", "payDate": None, "amount": 0.5}]
        assert api.get("/api/stocks/AAPL").json["history"][0]["payDate"] == "2025-01-10"
        assert api.get("/api/dividends/AAPL/history").headers["X-Cache"] == "HIT"
        ticker.return_value.history.assert_called_once()


def test_timeouts_bound_wait_and_failures_are_not_cached(client, provider):
    provider.fetch.side_effect = [RuntimeError("sensitive"), {"symbol": "A"}]
    result = client.get("/api/stocks/A")
    assert result.status_code == 502 and "sensitive" not in result.text
    assert client.get("/api/stocks/A").json["symbol"] == "A"
    gate = Event()
    provider.fetch.side_effect = lambda *_: gate.wait(1)
    try:
        result = (
            create_app({"PROVIDER_TIMEOUT_SECONDS": 0.01}, provider)
            .test_client()
            .get("/api/stocks/ABC")
        )
        assert result.status_code == 504
    finally:
        gate.set()


def test_overlapping_timeouts_share_one_in_flight_fetch(provider):
    started = Event()
    release = Event()

    def delayed(*args):
        started.set()
        release.wait(2)
        return {"symbol": "ABC"}

    provider.fetch.side_effect = delayed
    service = QuoteService(provider, ttl=60, timeout=1)
    try:
        for _ in range(2):
            with pytest.raises(ApiError) as error:
                service.lookup("ABC", deadline=0)
            assert error.value.status == 504
            assert started.wait(1)
    finally:
        release.set()
    assert service.lookup("ABC")[0] == {"symbol": "ABC"}
    provider.fetch.assert_called_once()


def test_cache_expiry_with_controlled_clock(provider):
    now = 100
    service = QuoteService(provider, ttl=5, timeout=2, clock=lambda: now)
    assert service.lookup("RY.TO")[1] == "MISS"
    assert service.lookup("RY.TO")[1] == "HIT"
    now += 5
    assert service.lookup("RY.TO")[1] == "MISS"
    assert provider.fetch.call_count == 2


def test_exact_cors_and_rate_limit(client, provider, monkeypatch):
    monkeypatch.setattr("backend.monotonic", lambda: 30.0)
    for origin, allowed in [("https://tracker.example", True), ("https://other.example", False)]:
        res = client.get("/api/health", headers={"Origin": origin})
        assert bool(res.headers.get("Access-Control-Allow-Origin")) == allowed
    with pytest.raises(ValueError):
        create_app({"ALLOWED_ORIGINS": "*"})
    limited = create_app({"RATE_LIMIT_PER_MINUTE": 1}, provider).test_client()
    assert limited.get("/api/stocks/TD").status_code == 200
    blocked = limited.get("/api/stocks/TD")
    assert blocked.status_code == 429 and "Retry-After" in blocked.headers
    assert limited.get("/api/health").status_code == 200


def test_offline_startup_and_logging(caplog):
    api = create_app({"DATA_PROVIDER": "offline"}).test_client()
    assert api.get("/api/stocks/XYZ").status_code == 503
    assert api.get("/api/bogus").status_code == 404
    record = json.loads(caplog.records[0].message)
    assert record["route"] == "api.stock" and record["status"] == 503
    assert "XYZ" not in caplog.text
