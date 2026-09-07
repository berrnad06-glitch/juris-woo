-- Admin's Clients list queried `profiles` directly with no role check at
-- all. `profiles` had no `role` column of its own — role was authoritative
-- only on auth.users.raw_user_meta_data — and 6 accounts have a stray
-- `profiles` row despite being admin/lawyer (legacy rows from before the
-- handle_new_user trigger was gated to role='client' inserts only). The
-- Clients list showed all 6 alongside real clients as a result.
--
-- Considered a view joining profiles + auth.users instead (filtering on
-- the real role there), but Supabase's own security linter flags that
-- pattern with two ERROR-level findings the moment it's created
-- (auth_users_exposed, security_definer_view) — a plain view bypasses RLS
-- entirely, running as the view owner rather than the caller, so the only
-- thing standing between "authenticated" and every row of auth.users would
-- be a WHERE clause I wrote by hand. Not worth it for what is otherwise a
-- narrow, one-off list-filtering need.
--
-- This denormalized `role` column is the safer fix: real auth.users data
-- never gets exposed through PostgREST, existing RLS on profiles is
-- untouched, and the existing FK-based embeds in the Clients list query
-- (client_company_profiles/monitoring_subscriptions) keep working exactly
-- as before since profiles stays a real table, not a view. auth.users
-- stays the single source of truth for role everywhere else in the app
-- (AuthContext's roleFromSession, every RLS policy, every edge function's
-- caller.user_metadata.role check) — this column exists solely so the
-- admin Clients list can filter without needing service-role access.
-- handle_new_user already only ever inserts a profiles row for a
-- role='client' signup, so the 'client' default is correct for every row
-- created from here on; the 6 existing non-client rows are backfilled
-- below with their real role, once, from the data that already exists.
alter table public.profiles
  add column role text not null default 'client';

update public.profiles p
set role = coalesce(u.raw_user_meta_data ->> 'role', 'client')
from auth.users u
where u.id = p.id;
