import json
import logging
import os
from threading import Lock
from time import monotonic
from uuid import uuid4

from cachetools import TTLCache
from flask import Flask, g, jsonify, request
from flask_cors import CORS
from werkzeug.exceptions import HTTPException

from .provider import OfflineProvider, YahooProvider
from .routes import routes
from .service import QuoteService
from .validation import ApiError


def create_app(config=None, provider=None):
    app = Flask(__name__)
    app.config.from_mapping(
        MAX_CONTENT_LENGTH=8192,
        DATA_PROVIDER=os.getenv("DATA_PROVIDER", "offline"),
        CACHE_SECONDS=int(os.getenv("CACHE_SECONDS", "900")),
        PROVIDER_TIMEOUT_SECONDS=float(os.getenv("PROVIDER_TIMEOUT_SECONDS", "6")),
        RATE_LIMIT_PER_MINUTE=int(os.getenv("RATE_LIMIT_PER_MINUTE", "60")),
        ALLOWED_ORIGINS=os.getenv("ALLOWED_ORIGINS", ""),
    )
    app.config.update(config or {})
    cfg = app.config
    if (
        not 0 < cfg["PROVIDER_TIMEOUT_SECONDS"] <= 30
        or cfg["CACHE_SECONDS"] < 0
        or cfg["RATE_LIMIT_PER_MINUTE"] <= 0
    ):
        raise ValueError("Check the API deadline, cache and rate limit.")
    providers = {"offline": OfflineProvider, "yfinance": YahooProvider}
    if cfg["DATA_PROVIDER"] not in providers:
        raise ValueError("Select offline or yfinance.")
    app.extensions["quotes"] = QuoteService(
        provider or providers[cfg["DATA_PROVIDER"]](),
        cfg["CACHE_SECONDS"],
        cfg["PROVIDER_TIMEOUT_SECONDS"],
    )
    origins = [item.strip() for item in cfg["ALLOWED_ORIGINS"].split(",") if item.strip()]
    if origins:
        from urllib.parse import urlsplit

        for origin in origins:
            url = urlsplit(origin)
            if (
                url.scheme not in {"http", "https"}
                or not url.hostname
                or url.username
                or url.path
                or url.query
                or url.fragment
                or "*" in origin
            ):
                raise ValueError("Configure exact CORS origins without paths.")
        CORS(
            app,
            origins=origins,
            methods=["GET", "POST"],
            allow_headers=["Content-Type"],
            supports_credentials=False,
            always_send=False,
        )

    app.register_blueprint(routes)
    app.logger.setLevel(logging.INFO)
    counts = TTLCache(maxsize=4096, ttl=60)
    lock = Lock()

    @app.before_request
    def limit_requests():
        g.started = monotonic()
        g.trace_id = uuid4().hex
        if request.method == "OPTIONS" or request.endpoint == "api.health":
            return
        # Fixed one-minute windows per peer. Never trust user-supplied forwarding headers.
        key = (request.remote_addr, int(g.started // 60))
        with lock:
            counts[key] = counts.get(key, 0) + 1
            if counts[key] > cfg["RATE_LIMIT_PER_MINUTE"]:
                raise ApiError(429, "rate_limit", "Too many requests. Try again next minute.")

    @app.after_request
    def record_result(response):
        response.headers["X-Request-ID"] = g.trace_id
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        if response.status_code == 429:
            response.headers["Retry-After"] = str(60 - int(g.started % 60))
        app.logger.info(
            json.dumps(
                {
                    "request_id": g.trace_id,
                    "method": request.method,
                    "route": request.endpoint,
                    "status": response.status_code,
                    "cache": response.headers.get("X-Cache"),
                    "elapsed_ms": round((monotonic() - g.started) * 1000, 2),
                }
            )
        )
        return response

    @app.errorhandler(Exception)
    def safe_error(error):
        if isinstance(error, HTTPException):
            error = ApiError(error.code, "http_error", error.name)
        elif not isinstance(error, ApiError):
            app.logger.error(json.dumps({"request_id": g.trace_id, "type": type(error).__name__}))
            error = ApiError(500, "internal", "The request could not be processed.")
        return jsonify({**error.body(), "requestId": g.trace_id}), error.status

    return app
