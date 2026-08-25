-- Phase 5 bugfix, found by running the wizard end-to-end (not by
-- inspection): Phase 2's `enforce_profile_column_restrictions` trigger
-- only exempted callers where is_admin() is true (reads
-- user_metadata.role from the JWT). It never accounted for the service
-- role. `increment_quota_and_check` is SECURITY DEFINER, but SECURITY
-- DEFINER changes the *executing* Postgres role for privilege checks —
-- it does NOT change what auth.jwt()/auth.role() report, which still
-- reflect the original caller's JWT. For a request authenticated with
-- the service role key, that JWT has no user_metadata at all, so
-- is_admin() evaluated false and the trigger raised
-- "plan and quota fields are admin/system-managed" against the one
-- legitimate system-driven quota increment this whole phase depends on.
-- Applied live via `apply_migration` (version 20260825110036).
create or replace function public.enforce_profile_column_restrictions()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not public.is_admin() and auth.role() is distinct from 'service_role' then
    if new.plan is distinct from old.plan
      or new.docs_used_standard is distinct from old.docs_used_standard
      or new.docs_used_premium is distinct from old.docs_used_premium
      or new.docs_quota_standard is distinct from old.docs_quota_standard
      or new.docs_quota_premium is distinct from old.docs_quota_premium
    then
      raise exception 'plan and quota fields are admin/system-managed';
    end if;
  end if;
  new.updated_at = now();
  return new;
end;
$$;
