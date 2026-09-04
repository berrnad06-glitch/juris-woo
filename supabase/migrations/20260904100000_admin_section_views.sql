-- Admin notification bell: per-admin "last viewed" timestamp per section,
-- used to compute simple unread counts (new items created since that
-- timestamp) rather than a full per-item read/unread feed.
create table public.admin_section_views (
  admin_id uuid not null references auth.users(id) on delete cascade,
  section text not null check (section in ('review_queue', 'company_incorporation', 'legal_monitoring', 'escalations')),
  last_viewed_at timestamptz not null default now(),
  primary key (admin_id, section)
);

alter table public.admin_section_views enable row level security;

-- Reuses the same is_admin() helper every other admin-only RLS policy in
-- this project checks (see status_history_admin_select_all etc.) — an
-- admin can only ever see/touch their own rows (admin_id = auth.uid()),
-- never another admin's.
create policy admin_section_views_own_select
  on public.admin_section_views
  for select
  using (is_admin() and admin_id = auth.uid());

create policy admin_section_views_own_insert
  on public.admin_section_views
  for insert
  with check (is_admin() and admin_id = auth.uid());

create policy admin_section_views_own_update
  on public.admin_section_views
  for update
  using (is_admin() and admin_id = auth.uid())
  with check (is_admin() and admin_id = auth.uid());
