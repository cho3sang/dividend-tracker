"""Shared public API validation and safe errors."""

import math
import re
from datetime import UTC, datetime

TICKER = re.compile(r"[A-Z][A-Z0-9]{0,9}(?:[.-][A-Z0-9]{1,4}){0,2}")


class ApiError(Exception):
    def __init__(self, status, code, message):
        super().__init__(message)
        self.status = status
        self.code = code

    def body(self):
        return {"error": str(self), "code": self.code}


def validate_symbol(value):
    if (
        not isinstance(value, str)
        or not value.isascii()
        or not TICKER.fullmatch(value.strip().upper())
    ):
        raise ApiError(400, "invalid_symbol", "Enter a ticker such as RY.TO or MSFT.")
    return value.strip().upper()


def finite(value):
    if isinstance(value, bool):
        return None
    try:
        result = float(value)
    except (TypeError, OverflowError, ValueError):
        return None
    return result if math.isfinite(result) else None


def date_from_epoch(value):
    seconds = finite(value)
    if seconds and 0 < seconds < 4102444800:
        return datetime.fromtimestamp(seconds, UTC).date().isoformat()
    return None


def normalize_quote(symbol, info):
    """Treat missing dividend information separately from ticker identity."""
    if not isinstance(info, dict) or info.get("symbol") != symbol:
        raise ApiError(502, "invalid_quote", "The provider could not verify this ticker.")
    currency = info.get("currency")
    if currency not in ("CAD", "USD"):
        raise ApiError(
            422, "unsupported_currency", "A verified CAD or USD price currency is required."
        )
    price = next(
        (
            value
            for field in ("currentPrice", "regularMarketPrice")
            if (value := finite(info.get(field))) is not None and 0 < value <= 1e9
        ),
        None,
    )
    dividend = finite(info.get("dividendRate"))
    # Annual quotes follow the listing currency. Omit a known cross-currency rate.
    if dividend is not None and (
        not 0 <= dividend <= 1e9 or info.get("dividendCurrency", currency) != currency
    ):
        dividend = None
    name = info.get("shortName") or info.get("longName")
    if not price and dividend is None and not isinstance(name, str):
        raise ApiError(502, "incomplete_quote", "No reliable quote was returned.")
    ex_date = date_from_epoch(info.get("exDividendDate"))
    pay_date = date_from_epoch(info.get("dividendDate"))
    event = {"exDate": ex_date, "payDate": pay_date, "amount": None}
    return {
        "symbol": symbol,
        "name": name[:100] if isinstance(name, str) else symbol,
        "price": price,
        "currency": currency,
        "dividendRate": dividend,
        # Compute a ratio instead of guessing the units of Yahoo's dividendYield field.
        "dividendYield": finite(dividend / price) if price and dividend is not None else None,
        "forwardEps": finite(info.get("forwardEps")),
        "history": [event] if ex_date or pay_date else [],
        "updated": datetime.now(UTC).isoformat(),
        "source": "yahoo",
    }
