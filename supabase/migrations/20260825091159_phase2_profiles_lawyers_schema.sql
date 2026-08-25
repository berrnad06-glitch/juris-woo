-- Phase 2: profiles + lawyers tables, RLS, triggers.
-- Backfilled into the repo after the fact — this file reproduces, verbatim,
-- the schema portion of the SQL actually applied live via the Supabase MCP
-- `apply_migration` tool (migration "phase2_profiles_lawyers",
-- version 20260825091159). Seed/backfill data was originally part of the
-- same applied migration but is split into its own file here
-- (20260825091200_phase2_seed_lawyers_and_backfill.sql) per this backfill
-- task's instructions — splitting changes nothing about the resulting
-- schema, since statement order is preserved across the two files.

-- ============================================================
-- profiles: one row per client, keyed to auth.users
-- Quota defaults (2 standard / 0 premium) mirror the mock's
-- Essential-plan row (usr_103, Fatima Benali) since 'essential'
-- is the default plan for a fresh signup — no invented numbers.
-- ============================================================
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text not null,
  company text,
  country text,
  plan text not null default 'essential'
    check (plan in ('essential', 'business', 'premium', 'enterprise')),
  docs_used_standard int not null default 0,
  docs_used_premium int not null default 0,
  docs_quota_standard int not null default 2,
  docs_quota_premium int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- ============================================================
-- lawyers: one row per lawyer. Not yet tied to auth.users
-- (real lawyer accounts are Phase 6) — auth_user_id stays null
-- until then. Extended beyond the Phase 2 prompt's minimal
-- columns (id/auth_user_id/name/email/active_cases/status/
-- created_at) to also keep specialization/jurisdictions/
-- languages/avatar_initials/created_by, since those already
-- exist on the app-wide `Lawyer` type (shared/types/document.ts)
-- and are actively rendered by LawyerSidebar/LawyerTopBar and
-- the admin lawyers list — dropping them would regress display,
-- which the phase's own "email-matched... for display purposes"
-- language implies should keep working.
-- Status values kept as 'active'|'inactive' to match the
-- existing type/UI convention, not the prompt's 'deactivated'.
-- ============================================================
create table public.lawyers (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid references auth.users(id), -- nullable until Phase 6
  name text not null,
  email text not null unique,
  specialization text[] not null default '{}',
  jurisdictions text[] not null default '{}',
  languages text[] not null default '{}',
  avatar_initials text not null default '',
  active_cases int not null default 0, -- display only, not enforced
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_by text not null default 'admin_system',
  created_at timestamptz not null default now()
);

alter table public.lawyers enable row level security;

-- ============================================================
-- Shared admin-check helper. No `admins` table exists yet, so
-- this reads the same user_metadata.role flag Phase 1 relies on.
-- ============================================================
create function public.is_admin()
returns boolean
language sql
stable
as $$
  select coalesce((auth.jwt() -> 'user_metadata' ->> 'role') = 'admin', false);
$$;

-- ============================================================
-- profiles RLS
-- ============================================================
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  using (auth.uid() = id or public.is_admin());

create policy "profiles_update_own_or_admin"
  on public.profiles for update
  using (auth.uid() = id or public.is_admin())
  with check (auth.uid() = id or public.is_admin());

-- No insert policy for clients — rows are created only by the
-- handle_new_user trigger (security definer) or by admin/service
-- role. No delete policy at all (Phase 7).

-- Column-level restriction: RLS is row-level only, so plan/quota
-- protection is enforced here via trigger, not via the policy
-- above — a non-admin can update their own row (name/company/
-- country) but not plan or any docs_* column.
create function public.enforce_profile_column_restrictions()
returns trigger
language plpgsql
as $$
begin
  if not public.is_admin() then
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

create trigger profiles_restrict_client_columns
  before update on public.profiles
  for each row execute function public.enforce_profile_column_restrictions();

-- ============================================================
-- lawyers RLS — no policy for plain clients at all (RLS default-
-- denies). Admin gets full CRUD. Lawyer self-select policy is
-- written now but will not match anyone until Phase 6 populates
-- auth_user_id.
-- ============================================================
create policy "lawyers_admin_all"
  on public.lawyers for all
  using (public.is_admin())
  with check (public.is_admin());

create policy "lawyers_select_own"
  on public.lawyers for select
  using (auth_user_id = auth.uid());

-- ============================================================
-- Auto-create a profiles row the instant auth.signUp() succeeds.
-- Replaces manual profile creation in signup.tsx.
-- ============================================================
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', new.email), new.email);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
