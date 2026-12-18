from __future__ import annotations

import json
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Iterator

from .config import settings


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def new_id() -> str:
    return str(uuid.uuid4())


@contextmanager
def get_connection() -> Iterator[sqlite3.Connection]:
    settings.data_dir.mkdir(parents=True, exist_ok=True)
    settings.pdf_storage_dir.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(settings.db_path), timeout=30.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    with get_connection() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS institutions (
                id TEXT PRIMARY KEY,
                code TEXT NOT NULL UNIQUE,
                name TEXT NOT NULL,
                short_name TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS profiles (
                id TEXT PRIMARY KEY,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                full_name TEXT NOT NULL,
                institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE RESTRICT,
                role TEXT NOT NULL CHECK (role IN ('student', 'faculty', 'admin')),
                programme TEXT,
                regulation_code TEXT,
                admission_batch TEXT,
                invited_by TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS documents (
                id TEXT PRIMARY KEY,
                institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
                title TEXT NOT NULL,
                programme TEXT NOT NULL,
                regulation_code TEXT NOT NULL,
                admission_batch TEXT NOT NULL,
                doc_type TEXT NOT NULL DEFAULT 'regulation',
                storage_path TEXT NOT NULL,
                checksum_sha256 TEXT NOT NULL,
                page_count INTEGER NOT NULL DEFAULT 0,
                chunk_count INTEGER NOT NULL DEFAULT 0,
                status TEXT NOT NULL DEFAULT 'uploaded'
                    CHECK (status IN ('uploaded', 'extracted', 'in_review', 'approved', 'published', 'rejected', 'archived')),
                version_label TEXT NOT NULL DEFAULT 'v1.0',
                uploaded_by TEXT REFERENCES profiles(id),
                reviewed_by TEXT REFERENCES profiles(id),
                approved_by TEXT REFERENCES profiles(id),
                approved_at TEXT,
                published_at TEXT,
                review_notes TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                UNIQUE (institution_id, checksum_sha256)
            );

            CREATE TABLE IF NOT EXISTS document_pages (
                id TEXT PRIMARY KEY,
                document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
                page_number INTEGER NOT NULL,
                raw_text TEXT NOT NULL,
                char_count INTEGER NOT NULL DEFAULT 0,
                has_tables INTEGER NOT NULL DEFAULT 0,
                UNIQUE (document_id, page_number)
            );

            CREATE TABLE IF NOT EXISTS document_chunks (
                id TEXT PRIMARY KEY,
                document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
                institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
                page_number INTEGER NOT NULL,
                chunk_index INTEGER NOT NULL,
                clause_ref TEXT,
                topic TEXT,
                content TEXT NOT NULL,
                embedding_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE VIRTUAL TABLE IF NOT EXISTS document_chunks_fts USING fts5(
                chunk_id UNINDEXED,
                document_id UNINDEXED,
                institution_id UNINDEXED,
                clause_ref,
                topic,
                content
            );

            CREATE TABLE IF NOT EXISTS policy_rule_versions (
                id TEXT PRIMARY KEY,
                institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
                programme TEXT NOT NULL,
                regulation_code TEXT NOT NULL,
                admission_batch TEXT NOT NULL,
                version_label TEXT NOT NULL,
                source_document_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
                source_page INTEGER,
                is_active INTEGER NOT NULL DEFAULT 0,
                rules_json TEXT NOT NULL,
                approved_by TEXT REFERENCES profiles(id),
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS chat_sessions (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
                institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
                title TEXT NOT NULL,
                programme TEXT NOT NULL,
                regulation_code TEXT NOT NULL,
                admission_batch TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS chat_messages (
                id TEXT PRIMARY KEY,
                session_id TEXT NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
                user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
                role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
                content TEXT NOT NULL,
                verdict TEXT CHECK (verdict IN ('grounded', 'abstained')),
                abstention_reason TEXT,
                citations_json TEXT NOT NULL DEFAULT '[]',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS saved_notes (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
                institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
                document_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
                page_number INTEGER,
                clause_ref TEXT,
                quote_text TEXT,
                note_text TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS audit_logs (
                id TEXT PRIMARY KEY,
                institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
                actor_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
                actor_role TEXT,
                action TEXT NOT NULL,
                resource_type TEXT NOT NULL,
                resource_id TEXT,
                details_json TEXT NOT NULL DEFAULT '{}',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS evaluation_runs (
                id TEXT PRIMARY KEY,
                institution_id TEXT NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
                run_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
                total_cases INTEGER NOT NULL,
                passed_cases INTEGER NOT NULL,
                citation_precision REAL NOT NULL,
                abstention_accuracy REAL NOT NULL,
                results_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            """
        )


def log_audit(
    conn: sqlite3.Connection,
    *,
    institution_id: str,
    actor_id: str | None,
    actor_role: str | None,
    action: str,
    resource_type: str,
    resource_id: str | None = None,
    details: dict[str, Any] | None = None,
) -> None:
    conn.execute(
        """
        INSERT INTO audit_logs (
            id, institution_id, actor_id, actor_role, action, resource_type, resource_id, details_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            new_id(),
            institution_id,
            actor_id,
            actor_role,
            action,
            resource_type,
            resource_id,
            json.dumps(details or {}),
            utc_now(),
        ),
    )
