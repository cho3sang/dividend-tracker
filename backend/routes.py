from time import monotonic

from flask import Blueprint, current_app, jsonify, request

from .validation import ApiError, validate_symbol

routes = Blueprint("api", __name__)


@routes.get("/api/health")
def health():
    return {"status": "ok"}


def lookup(symbol, dataset="quote"):
    service = current_app.extensions["quotes"]
    result, cache = service.lookup(validate_symbol(symbol), dataset)
    return jsonify(result), 200, {"X-Cache": cache}


@routes.get("/dividend")
@routes.get("/api/dividend")
def legacy_quote():
    return lookup(request.args.get("symbol"))


@routes.get("/api/stocks/<symbol>")
@routes.get("/api/dividends/<symbol>")
def stock(symbol):
    return lookup(symbol)


@routes.get("/api/dividends/<symbol>/history")
def history(symbol):
    return lookup(symbol, "history")


@routes.post("/api/stocks/batch")
def batch():
    data = request.get_json(silent=True)
    values = data.get("symbols") if isinstance(data, dict) else None
    if not isinstance(values, list) or not 1 <= len(values) <= 10:
        raise ApiError(400, "invalid_batch", "Supply an array of 1 to 10 symbols.")
    # Validate all input before any I/O and avoid repeated symbols in the same request.
    symbols = dict.fromkeys(validate_symbol(item) for item in values)
    service = current_app.extensions["quotes"]
    deadline = monotonic() + service.timeout
    quotes, errors = [], {}
    for symbol in symbols:
        try:
            if monotonic() >= deadline:
                raise ApiError(504, "timeout", "Batch deadline exceeded.")
            result, _ = service.lookup(symbol, deadline=deadline)
            quotes.append(result)
        except ApiError as error:
            errors[symbol] = {**error.body(), "status": error.status}
    return {"quotes": quotes, "errors": errors}
