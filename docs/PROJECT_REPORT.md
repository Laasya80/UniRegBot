# UniRegBot Technical Notes

## Motivation
University academic rules depend on institution, programme, regulation code (for example R20 vs R22), and admission cohort. Standard chat interfaces often mix rules across cohorts or invent numeric thresholds when a source document is missing. UniRegBot constrains retrieval to approved documents matching the user's scope and surfaces the exact source page for verification.

## Architecture Overview
- **Frontend (`apps/web`)**: Next.js 16 + React 19 UI with a local `/api/[...path]` proxy to FastAPI, handling Ask & Cite, Academic Tools, Compare Rules, PDF inspection, and Admin governance.
- **Backend (`apps/api`)**: FastAPI + Pydantic + PyMuPDF (`pymupdf`) handling PDF ingestion, page PNG rendering, hybrid FTS5 + dense vector retrieval, verbatim quote checks, `Decimal` calculators, and audit logging.
- **Storage**: Runs locally with SQLite (`uniregbot.db`) and local PDF storage by default; `supabase/migrations/001_initial_schema.sql` mirrors the schema for PostgreSQL + `pgvector`.
