-- Follow-up to the service-role fix (20260825110036): a direct SQL/
-- superuser context (no PostgREST request at all, e.g. the SQL editor or
-- migration tooling) has no JWT, so auth.role() returns NULL — which the
-- previous version's `auth.role() is distinct from 'service_role'`
-- treated as untrusted and blocked too. Every PostgREST-mediated request
-- always has some role ('anon'/'authenticated'/'service_role'); a NULL
-- role only happens outside that layer entirely, which is inherently at
-- least as trusted as service_role. Discovered running a plain UPDATE via
-- the SQL editor immediately after the previous fix.
-- Applied live via `apply_migration` (version 20260825110747).
create or replace function public.enforce_profile_column_restrictions()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not public.is_admin() and coalesce(auth.role(), 'service_role') <> 'service_role' then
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
