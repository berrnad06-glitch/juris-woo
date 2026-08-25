-- Phase 2 follow-up: search_path hardening + first revoke attempt.
-- Backfilled into the repo after the fact — reproduces, verbatim, the SQL
-- actually applied live via `apply_migration` as
-- "phase2_harden_functions" (version 20260825091227), in response to
-- `get_advisors` security-lint warnings raised right after the schema
-- migration above. Applied as a genuinely separate follow-up migration,
-- not folded back into the schema file.
--
-- Note: the `revoke ... from anon, authenticated` below turned out to be
-- incomplete — the function was still reachable through the implicit
-- PUBLIC grant, which is why a second follow-up migration
-- (20260825092937_phase2_revoke_handle_new_user_from_public.sql) was
-- needed. Left exactly as originally applied rather than "corrected"
-- retroactively, per this backfill task's instructions.

alter function public.is_admin() set search_path = public;
alter function public.enforce_profile_column_restrictions() set search_path = public;

-- handle_new_user is only meant to run as the auth.users insert
-- trigger (security definer), never called directly by clients.
revoke execute on function public.handle_new_user() from anon, authenticated;
