-- Lawyer self-registration with admin approval. Reuses the real
-- supabase.auth.signUp() flow (same email-verification mechanism clients
-- already use) — the auth.users row is created immediately at signup, this
-- table just tracks the credentials/documents submitted for admin review
-- before the real `lawyers` row (real workspace access) is created.

-- ============================================================
-- Fix: handle_new_user fired unconditionally on every auth.users insert,
-- including admin-created lawyer accounts (admin-lawyer-account edge
-- function) — creating a bogus `profiles` row for every lawyer, not just
-- clients. Self-registering lawyers would hit the same bug. Gate it on
-- role so only client signups (role='client' or unset) get a profiles row.
-- ============================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(new.raw_user_meta_data->>'role', 'client') = 'client' then
    insert into public.profiles (id, name, email)
    values (new.id, coalesce(new.raw_user_meta_data->>'name', new.email), new.email);
  end if;
  return new;
end;
$$;

-- ============================================================
-- lawyer_applications
-- ============================================================
create table public.lawyer_applications (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null references auth.users(id) on delete cascade,
  full_name text not null,
  bar_registration_number text,
  specializations text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (auth_user_id)
);

alter table public.lawyer_applications enable row level security;

-- Applicant can always read their own application (any status) — item 7
-- of the phase spec needs a rejected/pending applicant to see their real
-- status on login, not just while pending. Write access, however, is
-- "while pending" only, per the phase spec.
create policy "lawyer_applications_select_own"
  on public.lawyer_applications for select
  using (auth_user_id = auth.uid());

create policy "lawyer_applications_insert_own"
  on public.lawyer_applications for insert
  with check (auth_user_id = auth.uid());

-- with check repeats status='pending' so an applicant can never escalate
-- their own row to 'approved'/'rejected' via a direct client update — the
-- using clause additionally means they lose update rights entirely the
-- moment admin moves it away from 'pending'.
create policy "lawyer_applications_update_own_while_pending"
  on public.lawyer_applications for update
  using (auth_user_id = auth.uid() and status = 'pending')
  with check (auth_user_id = auth.uid() and status = 'pending');

create policy "lawyer_applications_admin_all"
  on public.lawyer_applications for all
  using (public.is_admin())
  with check (public.is_admin());

-- ============================================================
-- lawyer_application_documents
-- ============================================================
create table public.lawyer_application_documents (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.lawyer_applications(id) on delete cascade,
  file_path text not null,
  document_type text,
  uploaded_at timestamptz not null default now()
);

alter table public.lawyer_application_documents enable row level security;

create policy "lawyer_application_documents_select_own"
  on public.lawyer_application_documents for select
  using (
    exists (
      select 1 from public.lawyer_applications la
      where la.id = lawyer_application_documents.application_id
        and la.auth_user_id = auth.uid()
    )
  );

create policy "lawyer_application_documents_insert_own_while_pending"
  on public.lawyer_application_documents for insert
  with check (
    exists (
      select 1 from public.lawyer_applications la
      where la.id = lawyer_application_documents.application_id
        and la.auth_user_id = auth.uid()
        and la.status = 'pending'
    )
  );

create policy "lawyer_application_documents_admin_all"
  on public.lawyer_application_documents for all
  using (public.is_admin())
  with check (public.is_admin());

-- ============================================================
-- lawyer-credentials storage bucket — distinct from
-- incorporation-documents (different purpose/owner concept). Objects are
-- keyed by application id: {applicationId}/{documentType}/{fileName},
-- matched the same way incorp_docs_client_all_own does. Only the
-- applicant themselves and admin — no staff/other-lawyer policy at all,
-- unlike incorp_docs_staff_select_own (these are private credential
-- documents, not case files any lawyer might need to see).
-- ============================================================
insert into storage.buckets (id, name, public)
values ('lawyer-credentials', 'lawyer-credentials', false)
on conflict (id) do nothing;

create policy "lawyer_credentials_applicant_all_own"
  on storage.objects for all
  to authenticated
  using (
    bucket_id = 'lawyer-credentials'
    and exists (
      select 1 from public.lawyer_applications la
      where la.id::text = (storage.foldername(objects.name))[1]
        and la.auth_user_id = auth.uid()
    )
  )
  with check (
    bucket_id = 'lawyer-credentials'
    and exists (
      select 1 from public.lawyer_applications la
      where la.id::text = (storage.foldername(objects.name))[1]
        and la.auth_user_id = auth.uid()
    )
  );

create policy "lawyer_credentials_admin_all"
  on storage.objects for all
  to authenticated
  using (bucket_id = 'lawyer-credentials' and public.is_admin())
  with check (bucket_id = 'lawyer-credentials' and public.is_admin());
