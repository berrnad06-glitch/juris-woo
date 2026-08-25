-- Phase 4 follow-up: search_path hardening + the real PUBLIC-grant fix.
-- Applied live via `apply_migration` as "phase4_harden_transition_rpc"
-- (version 20260825101243), in response to `get_advisors` flagging
-- `apply_document_transition` as callable by anon/authenticated right
-- after the migration above.
--
-- Note: unlike Phase 2's handle_new_user fix, revoking from PUBLIC alone
-- was NOT sufficient here — `has_function_privilege('anon', ...)` still
-- returned true afterward. Revoking explicitly from `anon, authenticated`
-- in the same statement (in addition to PUBLIC) is what actually took
-- effect, confirmed via has_function_privilege before/after. Recorded
-- exactly as applied rather than only the version that worked, per the
-- fidelity-first standard from prior phases.

alter function public.apply_document_transition(
  uuid, text, uuid, text, boolean, uuid, boolean, text, boolean, text
) set search_path = public;

revoke execute on function public.apply_document_transition(
  uuid, text, uuid, text, boolean, uuid, boolean, text, boolean, text
) from public, anon, authenticated;
