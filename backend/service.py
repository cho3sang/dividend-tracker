"""Bound simultaneous upstream calls and reuse successful results per worker."""

from concurrent.futures import ThreadPoolExecutor
from threading import RLock
from time import monotonic

from cachetools import TTLCache

from .validation import ApiError


class QuoteService:
    def __init__(self, provider, ttl, timeout, clock=monotonic):
        self.provider = provider
        self.timeout = timeout
        self.cache = TTLCache(maxsize=512, ttl=ttl, timer=clock)
        self.lock = RLock()
        self.pending = {}
        self.pool = ThreadPoolExecutor(max_workers=4, thread_name_prefix="quotes")

    def _complete(self, key, future):
        with self.lock:
            self.pending.pop(key, None)
            if not future.cancelled() and future.exception() is None:
                self.cache[key] = future.result()

    def lookup(self, symbol, dataset="quote", deadline=None):
        key = (symbol, dataset)
        with self.lock:
            cached = self.cache.get(key)
            if cached is not None:
                return cached, "HIT"
            # Join identical requests. Bound pending jobs even when the client times out.
            future = self.pending.get(key)
            if future is None:
                if len(self.pending) >= 12:
                    raise ApiError(503, "busy", "The quote service is busy.")
                future = self.pool.submit(self.provider.fetch, symbol, dataset, self.timeout)
                self.pending[key] = future
                future.add_done_callback(lambda done: self._complete(key, done))
        remaining = self.timeout if deadline is None else max(0, deadline - monotonic())
        try:
            return future.result(timeout=remaining), "MISS"
        except TimeoutError:
            raise ApiError(504, "timeout", "The quote service timed out.") from None
        except ApiError:
            raise
        # Providers raise different exceptions. Never expose their text or configuration.
        except Exception:  # noqa: BLE001
            raise ApiError(502, "provider_error", "Quote provider unavailable.") from None
