"""Vercel entrypoint.

Vercel's Python runtime looks for a FastAPI object named `app` at a supported
entrypoint file (index.py, app.py, server.py, ...). This file simply exposes
the app defined in app/main.py. Local development still runs:

    uvicorn app.main:app --reload --port 8000
"""
from app.main import app

__all__ = ["app"]
