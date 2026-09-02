-- Phase 22 (Phase 3 per the client's own numbering): Company Incorporation
-- service — new "Créer mon entreprise" mini-platform, reachable through the
-- new Services Hub rather than being folded into the existing document
-- wizard. Applied live via the Supabase MCP `apply_migration` tool and
-- mirrored here per the standing file-tracking instruction.
--
-- Schema is exactly the client-provided shape (Ali Shan, Slack), plus the
-- RLS this phase's prompt specifies: client sees/edits their own rows only
-- while unpaid (mirrors "no client edits after submission" from the
-- document flow — document_requests never even grants client UPDATE at
-- all; this is slightly looser, letting the client keep editing their own
-- in-progress answers up until payment, since the workflow itself is much
-- longer and iterative). Staff (via assigned_staff_id -> lawyers,
-- reused as general "staff" per the brief, not just legal reviewers) see
-- and update only their assigned rows. Admin gets full access directly
-- (no separate privileged-endpoint indirection like document_requests'
-- assignment flow — deliberately simpler for this phase, see AUDIT_12
-- follow-up notes / the phase report for why).

create table public.company_incorporation_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete restrict,
  country text not null check (country in ('France', 'Algérie')),
  legal_form text, -- 'SASU'|'SAS'|'EURL'|'SARL'|'EI' (France) | 'EURL'|'SARL'|'SNC'|'SPA' (Algérie)
  current_step_index int not null default 0,
  answers jsonb not null default '{}'::jsonb, -- flexible per-step field storage
  uploaded_docs jsonb not null default '{}'::jsonb, -- doc index -> upload metadata
  plan text, -- France: '79'|'149'|'229'; Algeria: always the flat pack
  price_cents int,
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'paid')),
  stripe_checkout_session_id text,
  assigned_staff_id uuid references public.lawyers(id), -- reuse the lawyers table as "staff" for this purpose
  status text not null default 'in_progress' check (status in ('in_progress', 'submitted', 'in_review', 'delivered')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.company_incorporation_requests enable row level security;

-- Public, read-only-adjacent table — no anon access at all (unlike
-- document_catalog/plans, this is authenticated-only data from the first
-- byte, so no anon grant here).
revoke all on public.company_incorporation_requests from public, anon;
grant select, insert, update on public.company_incorporation_requests to authenticated;

create policy "incorp_client_select_own"
  on public.company_incorporation_requests for select
  using (client_id = auth.uid());

create policy "incorp_client_insert_own"
  on public.company_incorporation_requests for insert
  with check (client_id = auth.uid());

create policy "incorp_client_update_own_while_unpaid"
  on public.company_incorporation_requests for update
  using (client_id = auth.uid() and payment_status = 'unpaid')
  with check (client_id = auth.uid() and payment_status = 'unpaid');

create policy "incorp_staff_select_own"
  on public.company_incorporation_requests for select
  using (
    assigned_staff_id in (
      select id from public.lawyers where auth_user_id = auth.uid()
    )
  );

create policy "incorp_staff_update_own"
  on public.company_incorporation_requests for update
  using (
    assigned_staff_id in (
      select id from public.lawyers where auth_user_id = auth.uid()
    )
  )
  with check (
    assigned_staff_id in (
      select id from public.lawyers where auth_user_id = auth.uid()
    )
  );

create policy "incorp_admin_select_all"
  on public.company_incorporation_requests for select
  using (public.is_admin());

create policy "incorp_admin_update_all"
  on public.company_incorporation_requests for update
  using (public.is_admin())
  with check (public.is_admin());

-- ============================================================
-- Storage: new bucket for incorporation document uploads.
-- Private (not public) — every access goes through RLS below, same
-- "no anon at all" posture as the table itself. Objects are stored under
-- `{request_id}/{doc_index}/{filename}` so a single foldername lookup
-- against company_incorporation_requests covers both the client-owner
-- check and the assigned-staff check.
-- ============================================================
insert into storage.buckets (id, name, public)
values ('incorporation-documents', 'incorporation-documents', false)
on conflict (id) do nothing;

create policy "incorp_docs_client_all_own"
  on storage.objects for all
  to authenticated
  using (
    bucket_id = 'incorporation-documents'
    and exists (
      select 1 from public.company_incorporation_requests r
      where r.id::text = (storage.foldername(name))[1]
        and r.client_id = auth.uid()
    )
  )
  with check (
    bucket_id = 'incorporation-documents'
    and exists (
      select 1 from public.company_incorporation_requests r
      where r.id::text = (storage.foldername(name))[1]
        and r.client_id = auth.uid()
    )
  );

create policy "incorp_docs_staff_select_own"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'incorporation-documents'
    and exists (
      select 1 from public.company_incorporation_requests r
      join public.lawyers l on l.id = r.assigned_staff_id
      where r.id::text = (storage.foldername(name))[1]
        and l.auth_user_id = auth.uid()
    )
  );

create policy "incorp_docs_admin_all"
  on storage.objects for all
  to authenticated
  using (bucket_id = 'incorporation-documents' and public.is_admin())
  with check (bucket_id = 'incorporation-documents' and public.is_admin());
