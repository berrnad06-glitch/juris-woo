-- Phase 5 follow-up: drop the stale 10-param apply_document_transition
-- overload left behind by the previous migration's `create or replace`
-- (a different arg count creates a second overload in Postgres rather
-- than replacing the first). The 12-param version is a strict superset —
-- calling it with the two new params defaulted reproduces the old
-- behavior exactly — so the old one is just dead weight.
-- Applied live via `apply_migration` (version 20260825105140).

drop function public.apply_document_transition(
  uuid, text, uuid, text, boolean, uuid, boolean, text, boolean, text
);
