-- UniRegBot Initial PostgreSQL / Supabase Migration
-- Aligns with the two-runtime architecture:
--   Next.js 16 portal + Supabase (Auth, Postgres + pgvector, Private Storage) + FastAPI

create extension if not exists "pgcrypto";
create extension if not exists "vector";

-- 1. Institutions (tenant boundary)
create table if not exists public.institutions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  short_name text not null,
  created_at timestamptz not null default now()
);

-- 2. User profiles & server-enforced membership/role (public signup cannot self-assign role/institution)
create table if not exists public.profiles (
  id uuid primary key,
  email text not null unique,
  full_name text not null,
  institution_id uuid not null references public.institutions(id) on delete restrict,
  role text not null check (role in ('student', 'faculty', 'admin')),
  programme text,
  regulation_code text,
  admission_batch text,
  invited_by uuid,
  created_at timestamptz not null default now()
);

-- 3. Governed regulation documents (lifecycle: uploaded -> extracted -> in_review -> approved -> published | rejected | archived)
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  title text not null,
  programme text not null,
  regulation_code text not null,
  admission_batch text not null,
  doc_type text not null default 'regulation',
  storage_path text not null,
  checksum_sha256 text not null,
  page_count integer not null default 0,
  chunk_count integer not null default 0,
  status text not null default 'uploaded'
    check (status in ('uploaded', 'extracted', 'in_review', 'approved', 'published', 'rejected', 'archived')),
  version_label text not null default 'v1.0',
  uploaded_by uuid references public.profiles(id),
  reviewed_by uuid references public.profiles(id),
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  published_at timestamptz,
  review_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institution_id, checksum_sha256)
);

-- 4. Page-level provenance
create table if not exists public.document_pages (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  page_number integer not null,
  raw_text text not null,
  char_count integer not null default 0,
  has_tables boolean not null default false,
  unique (document_id, page_number)
);

-- 5. Clause/table-aware chunks + optional vector embedding
create table if not exists public.document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  institution_id uuid not null references public.institutions(id) on delete cascade,
  page_number integer not null,
  chunk_index integer not null,
  clause_ref text,
  topic text,
  content text not null,
  embedding vector(384),
  created_at timestamptz not null default now()
);

create index if not exists idx_chunks_doc on public.document_chunks(document_id);
create index if not exists idx_chunks_inst on public.document_chunks(institution_id);
create index if not exists idx_chunks_fts on public.document_chunks using gin (to_tsvector('english', content));

-- 6. Verified policy rule versions for deterministic Decimal calculators
create table if not exists public.policy_rule_versions (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  programme text not null,
  regulation_code text not null,
  admission_batch text not null,
  version_label text not null,
  source_document_id uuid references public.documents(id) on delete set null,
  source_page integer,
  is_active boolean not null default false,
  rules_json jsonb not null,
  approved_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

-- 7. User-owned chat sessions, messages, and saved evidence notes
create table if not exists public.chat_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  institution_id uuid not null references public.institutions(id) on delete cascade,
  title text not null,
  programme text not null,
  regulation_code text not null,
  admission_batch text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.chat_sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  verdict text check (verdict in ('grounded', 'abstained')),
  abstention_reason text,
  citations_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.saved_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  institution_id uuid not null references public.institutions(id) on delete cascade,
  document_id uuid references public.documents(id) on delete set null,
  page_number integer,
  clause_ref text,
  quote_text text,
  note_text text not null,
  created_at timestamptz not null default now()
);

-- 8. Audit & evaluation tables
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  actor_role text,
  action text not null,
  resource_type text not null,
  resource_id text,
  details_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.evaluation_runs (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  run_by uuid references public.profiles(id) on delete set null,
  total_cases integer not null,
  passed_cases integer not null,
  citation_precision numeric(5,4) not null,
  abstention_accuracy numeric(5,4) not null,
  results_json jsonb not null,
  created_at timestamptz not null default now()
);

-- Row-Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.documents enable row level security;
alter table public.document_pages enable row level security;
alter table public.document_chunks enable row level security;
alter table public.policy_rule_versions enable row level security;
alter table public.chat_sessions enable row level security;
alter table public.chat_messages enable row level security;
alter table public.saved_notes enable row level security;
alter table public.audit_logs enable row level security;

create policy "users_read_own_profile" on public.profiles
  for select using (auth.uid() = id);

create policy "members_read_published_docs" on public.documents
  for select using (
    institution_id = (select institution_id from public.profiles where id = auth.uid())
    and (
      status = 'published'
      or (select role from public.profiles where id = auth.uid()) = 'admin'
    )
  );

create policy "users_own_chat_sessions" on public.chat_sessions
  for all using (auth.uid() = user_id);

create policy "users_own_chat_messages" on public.chat_messages
  for all using (auth.uid() = user_id);

create policy "users_own_saved_notes" on public.saved_notes
  for all using (auth.uid() = user_id);

create policy "admins_read_audit_logs" on public.audit_logs
  for select using (
    institution_id = (select institution_id from public.profiles where id = auth.uid())
    and (select role from public.profiles where id = auth.uid()) = 'admin'
  );
