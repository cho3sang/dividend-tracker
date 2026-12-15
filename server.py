"""Compatibility entry point for python server.py and gunicorn server:app."""

import os

from dotenv import load_dotenv

from backend import create_app

load_dotenv()
app = create_app()

if __name__ == "__main__":
    app.run(port=int(os.getenv("PORT", "5000")), debug=False)
