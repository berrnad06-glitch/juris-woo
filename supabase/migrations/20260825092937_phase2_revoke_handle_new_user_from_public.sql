-- Phase 2 second follow-up: the real fix for handle_new_user's exposure.
-- Backfilled into the repo after the fact — reproduces, verbatim, the SQL
-- actually applied live via `apply_migration` as
-- "phase2_revoke_handle_new_user_from_public"
-- (version 20260825092937). `get_advisors` still flagged
-- `handle_new_user` as callable by anon/authenticated after the previous
-- migration, because the earlier revoke targeted those roles directly but
-- missed the implicit PUBLIC grant every new function gets by default —
-- confirmed live via `has_function_privilege('anon', ..., 'EXECUTE')`
-- still returning true before this ran, and false after.
--
-- Trigger invocation doesn't require the inserting role to hold EXECUTE
-- on the trigger function, so this revoke doesn't affect signup — verified
-- live by signing up a fresh test account immediately after applying this
-- and confirming its `profiles` row was still auto-created.

revoke execute on function public.handle_new_user() from public;
