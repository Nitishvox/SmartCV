import os
import time
from collections import defaultdict, deque
from pathlib import Path

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse


def _load_dotenv() -> None:
    """Load services/api/.env (gitignored) into the process env — no dependency."""
    for candidate in (Path(__file__).resolve().parent.parent / ".env", Path.cwd() / ".env"):
        if candidate.is_file():
            for line in candidate.read_text(encoding="utf-8").splitlines():
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    k, v = line.split("=", 1)
                    os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))
            break


_load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .routers import agent

app = FastAPI(title="SmartCV API", version="1.1.0", docs_url=None, redoc_url=None)

# Local dev: the Next.js app runs on :3000 (or :3001 if 3000 is busy).
# Set CORS_ORIGINS to your deployed frontend URL in production.
origins = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001,http://127.0.0.1:3001",
).split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in origins if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    # The browser reads the file name of the PDF download from this header.
    expose_headers=["Content-Disposition"],
)


# --- Security hardening (no third-party deps) ---
# Simple in-memory rate limiter: per-IP requests per window.
_RATE_LIMIT = int(os.getenv("RATE_LIMIT_PER_MIN", "60"))
_RATE_WINDOW = 60.0
_buckets: dict[str, deque] = defaultdict(deque)


class SecurityMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        # Rate limit by client IP.
        client = request.client.host if request.client else "unknown"
        now = time.time()
        bucket = _buckets[client]
        while bucket and now - bucket[0] > _RATE_WINDOW:
            bucket.popleft()
        if len(bucket) >= _RATE_LIMIT:
            return JSONResponse({"detail": "Too many requests. Please slow down."}, status_code=429)
        bucket.append(now)

        # Limit request body size (8 MB).
        content_length = request.headers.get("content-length")
        if content_length and int(content_length) > 8 * 1024 * 1024:
            return JSONResponse({"detail": "Request body too large."}, status_code=413)

        response = await call_next(request)
        # Security headers.
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        return response


app.add_middleware(SecurityMiddleware)

app.include_router(agent.router, prefix="/api")


@app.get("/")
def root():
    return {"service": "smartcv", "docs": "/docs"}
