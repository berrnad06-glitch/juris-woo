-- Phase 25: standalone "My Company" profile. Manually entered/edited by
-- the client — not wired into document generation or Legal Monitoring
-- yet (Phase 4 does that). One profile per client (primary key on
-- client_id), created lazily on first save (upsert), not on signup.
create table public.client_company_profiles (
  client_id uuid primary key references public.profiles(id) on delete cascade,
  company_name text,
  legal_form text,
  registration_number text,
  country text,
  director_name text,
  activity text,
  address text,
  description text,
  updated_at timestamptz not null default now()
);

alter table public.client_company_profiles enable row level security;

create policy "client_company_profiles_client_all_own"
  on public.client_company_profiles for all
  using (client_id = auth.uid())
  with check (client_id = auth.uid());

create policy "client_company_profiles_admin_all"
  on public.client_company_profiles for all
  using (public.is_admin())
  with check (public.is_admin());
