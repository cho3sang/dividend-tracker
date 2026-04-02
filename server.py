from flask import Flask, jsonify, request
from flask_cors import CORS
import yfinance as yf

app = Flask(__name__)
CORS(app)


# Convert market data into JSON-safe numbers so the frontend can render cleanly.
def to_optional_number(value):
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


@app.route("/dividend", methods=["GET"])
@app.route("/api/dividend", methods=["GET"])
def get_dividend():
    # Read the stock symbol from the query string and normalize it once up front.
    symbol = request.args.get("symbol", "").strip().upper()

    if not symbol:
        return jsonify({"error": "Missing symbol"}), 400

    try:
        stock = yf.Ticker(symbol)
        info = stock.info

        return jsonify(
            {
                "symbol": symbol,
                "dividendYield": to_optional_number(info.get("dividendYield")),
                "forwardEps": to_optional_number(info.get("forwardEps")),
                "dividendRate": to_optional_number(info.get("dividendRate")),
            }
        )
    except Exception as error:
        return jsonify({"error": str(error)}), 500


if __name__ == "__main__":
    app.run(debug=True, port=5000)
