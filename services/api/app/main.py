import os
from pathlib import Path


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

app = FastAPI(title="SmartCV API", version="1.1.0")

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

app.include_router(agent.router, prefix="/api")


@app.get("/")
def root():
    return {"service": "smartcv", "docs": "/docs"}
