-- Phase 6: ensure one auth account maps to at most one lawyer row.
-- Applied live via `apply_migration` (version 20260825112714).
-- Multiple NULLs (not-yet-provisioned seeded lawyers) are allowed by
-- Postgres unique constraint semantics — only non-null values must be
-- distinct, which is exactly what's needed here.
alter table public.lawyers
  add constraint lawyers_auth_user_id_unique unique (auth_user_id);
