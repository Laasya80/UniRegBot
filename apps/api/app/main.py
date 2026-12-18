from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .routers import auth, calculators, chat, documents, workspace
from .seed import ensure_seeded


@asynccontextmanager
async def lifespan(_: FastAPI):
    ensure_seeded()
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Source-constrained academic regulations assistant with page-level provenance and deterministic calculators.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
@app.get("/ready")
@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": settings.app_name,
        "storage_mode": settings.storage_mode,
        "llm_provider": settings.llm_provider,
    }


app.include_router(auth.router)
app.include_router(documents.router)
app.include_router(chat.router)
app.include_router(calculators.router)
app.include_router(workspace.router)
