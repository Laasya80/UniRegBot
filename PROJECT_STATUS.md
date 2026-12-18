# Project Status

## Completed
- FastAPI service with PyMuPDF page extraction, SHA-256 duplicate checks, and SQLite FTS5 + vector indexing
- Document lifecycle workflow (`in_review`, `approved`, `published`, `rejected`, `archived`) so draft PDFs are excluded from student and faculty answers
- Next.js 16 App Router frontend with role-aware navigation, citation drawer, rule comparison view, and admin operations
- Five `Decimal`-based academic calculators backed by `policy_rule_versions`
- Automated backend tests (`pytest`), frontend unit tests (`vitest`), and built-in retrieval/abstention evaluation checks
- PostgreSQL + `pgvector` + RLS migration script for Supabase deployment

## Pending for Campus Deployment
- Replace local sample/compiled PDFs with officially signed-off institutional PDFs
- Connect campus SSO / Supabase Auth and hosted Postgres storage via `.env`
- Complete faculty review of benchmark answers and configure production backups
