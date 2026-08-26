create table public.enterprise_inquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  company text,
  message text,
  created_at timestamptz not null default now(),
  status text not null default 'new' check (status in ('new', 'contacted', 'closed'))
);

alter table public.enterprise_inquiries enable row level security;

-- Basic shape validation done at the DB layer since this accepts anon
-- writes from a logged-out visitor — not full email validation, just
-- enough to reject obvious garbage before it reaches the admin list.
alter table public.enterprise_inquiries
  add constraint enterprise_inquiries_name_not_blank check (length(trim(name)) > 0),
  add constraint enterprise_inquiries_email_shape check (email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$');

-- Anyone (including a logged-out visitor) can submit an inquiry, but only
-- insert — no select/update/delete for anon or authenticated non-admin,
-- so a submitted inquiry can't be read back or tampered with by its
-- submitter or by other clients.
create policy enterprise_inquiries_insert_anyone
  on public.enterprise_inquiries for insert
  to anon, authenticated
  with check (true);

create policy enterprise_inquiries_admin_select
  on public.enterprise_inquiries for select
  to authenticated
  using (public.is_admin());

create policy enterprise_inquiries_admin_update
  on public.enterprise_inquiries for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

revoke all on public.enterprise_inquiries from public, anon, authenticated;
grant insert on public.enterprise_inquiries to anon, authenticated;
grant select, update on public.enterprise_inquiries to authenticated;
