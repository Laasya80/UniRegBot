from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Settings:
    app_name: str = "UniRegBot API"
    app_version: str = "1.0.0"
    storage_mode: str = os.getenv("UNIREG_STORAGE_MODE", "local")
    llm_provider: str = os.getenv("UNIREG_LLM_PROVIDER", "extractive")
    session_secret: str = os.getenv(
        "UNIREG_SESSION_SECRET", "uniregbot-local-dev-secret-key-2026"
    )
    base_dir: Path = Path(__file__).resolve().parent.parent
    data_dir: Path = Path(
        os.getenv(
            "UNIREG_DATA_DIR",
            str(Path(__file__).resolve().parent.parent / "data"),
        )
    )

    @property
    def db_path(self) -> Path:
        return self.data_dir / "uniregbot.db"

    @property
    def pdf_storage_dir(self) -> Path:
        return self.data_dir / "private_pdfs"


settings = Settings()
