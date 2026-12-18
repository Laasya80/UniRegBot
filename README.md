# UniRegBot

A university academic regulations assistant built with Next.js and FastAPI. Instead of generating unverified answers from general knowledge, every response is scoped to an institution, programme, regulation code, and batch, backed by verbatim quotes and exact PDF page links.

## Features

- **Role-based workspace (`student`, `faculty`, `admin`)**: Server-signed session cookies and institution-level isolation.
- **Governed PDF ingestion**: Upload regulation/syllabus PDFs, deduplicate by SHA-256 checksum, extract per-page text and clause chunks with PyMuPDF, and keep drafts in `in_review` until an admin publishes them.
- **Filtered hybrid search + abstention**: Searches only `published` documents matching the active scope using SQLite FTS5 + dense vector similarity. If evidence is missing or only exists in an unpublished draft, the system abstains and explains the gap.
- **PDF page inspector**: Opens the exact cited page image alongside document metadata and saved evidence notes.
- **Side-by-side rule comparison**: Compare policy clauses across regulation versions (such as R20 vs R22) for faculty and admin users.
- **Academic calculators**: Attendance & condonation, credits & backlogs, year-to-year promotion, SGPA/CGPA, and graduation checks implemented with Python `Decimal` arithmetic against versioned policy rules.

## Project Structure

```text
UniRegBot/
├── apps/
│   ├── api/                 # FastAPI backend, PyMuPDF ingestion, SQLite/FTS5 retrieval, calculators
│   └── web/                 # Next.js 16 (App Router) + React 19 + Tailwind CSS v4 frontend
├── docs/
│   └── PROJECT_REPORT.md
├── supabase/
│   └── migrations/
│       └── 001_initial_schema.sql
├── PROJECT_STATUS.md
└── start-uniregbot.ps1
```

## Running Locally

### 1. Backend (`apps/api`)

```powershell
cd apps\api
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

On first startup, the backend initializes `apps/api/data/uniregbot.db` with local test accounts and sample regulation PDFs.

### 2. Frontend (`apps/web`)

```powershell
cd apps\web
npm install
npm run dev
```

Open `http://localhost:3000` in your browser. Local test accounts use password `unireg-demo-2026`.

## Tests

```powershell
# Backend test suite
cd apps\api
.\.venv\Scripts\pytest.exe -v

# Frontend tests, typecheck, lint, and production build
cd apps\web
npm test
npm run typecheck
npm run lint
npm run build
```

## Database Migration

A PostgreSQL + `pgvector` schema with Row-Level Security policies is included in `supabase/migrations/001_initial_schema.sql` for hosted deployments.
