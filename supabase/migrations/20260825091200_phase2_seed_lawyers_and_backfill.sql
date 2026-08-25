-- Phase 2: seed data + backfill.
-- Backfilled into the repo after the fact — this file reproduces, verbatim,
-- the seed/backfill portion of the SQL actually applied live as part of
-- migration "phase2_profiles_lawyers" (version 20260825091159). Split into
-- its own file per this backfill task's instructions, keeping schema and
-- seed data distinct. The synthetic timestamp here (one minute after the
-- schema file) is chosen only to preserve replay order — the two files
-- were originally applied together, in one transaction, immediately after
-- each other.

-- ============================================================
-- Seed the three lawyers already known from the existing mock
-- (src/shared/mock/lawyers.ts), so Admin's lawyer list has real
-- rows to read/write against from day one.
-- ============================================================
insert into public.lawyers
  (name, email, specialization, jurisdictions, languages, avatar_initials, active_cases, status, created_by)
values
  ('Claire Fontaine', 'c.fontaine@juriswoo.com',
    array['NDA', 'IP', 'Commercial contracts'],
    array['France', 'United Kingdom', 'Belgium'],
    array['French', 'English'],
    'CF', 3, 'active', 'admin_system'),
  ('Mehdi Ouahbi', 'm.ouahbi@juriswoo.com',
    array['Service agreements', 'Partnerships', 'Cross-border'],
    array['France', 'Morocco', 'Tunisia'],
    array['French', 'Arabic', 'English'],
    'MO', 2, 'active', 'admin_system'),
  ('Isabelle Arnaud', 'i.arnaud@juriswoo.com',
    array['Distribution', 'Trade law', 'Exclusivity agreements'],
    array['France', 'Algeria', 'Morocco', 'Senegal'],
    array['French', 'English'],
    'IA', 4, 'active', 'admin_system');

-- ============================================================
-- Backfill profiles for auth.users rows that predate this
-- migration (the Phase 1 test signup) — the trigger only fires
-- on new inserts going forward.
-- ============================================================
insert into public.profiles (id, name, email)
select u.id, coalesce(u.raw_user_meta_data->>'name', u.email), u.email
from auth.users u
left join public.profiles p on p.id = u.id
where p.id is null;
