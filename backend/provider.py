"""All provider-specific network calls live here."""

from .validation import ApiError, finite, normalize_quote


class OfflineProvider:
    def fetch(self, symbol, dataset, timeout):
        raise ApiError(503, "offline", "External quotes are disabled. Use manual entry.")


class YahooProvider:
    def fetch(self, symbol, dataset, timeout):
        import yfinance as yf
        from yfinance.exceptions import YFRateLimitError, YFTickerMissingError

        try:
            stock = yf.Ticker(symbol)
            if dataset == "quote":
                return normalize_quote(symbol, stock.info)
            frame = stock.history(period="1y", actions=True, auto_adjust=False, timeout=timeout)
            if frame.empty or "Dividends" not in frame:
                raise ApiError(502, "missing_history", "Dividend history is unavailable.")
            # Yahoo indexes historical distributions by ex-date. A pay date needs its own source.
            events = {}
            for day, amount in frame["Dividends"].items():
                amount = finite(amount)
                if amount and amount > 0:
                    date = day.date().isoformat()
                    events[date] = {"exDate": date, "payDate": None, "amount": amount}
            return {"symbol": symbol, "history": list(events.values()), "source": "yahoo"}
        except YFRateLimitError:
            raise ApiError(503, "provider_limit", "Quote provider busy. Try again later.") from None
        except YFTickerMissingError:
            raise ApiError(
                404, "unknown_symbol", "The provider could not find this ticker."
            ) from None
