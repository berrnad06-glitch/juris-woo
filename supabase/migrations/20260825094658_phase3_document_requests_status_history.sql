-- Phase 3: document_requests + status_history tables, RLS.
-- Applied live via the Supabase MCP `apply_migration` tool
-- (version 20260825094658) and mirrored here per the standing
-- file-tracking instruction — this file's content is exactly what
-- was run against the live database.

-- ============================================================
-- document_requests: one row per wizard submission.
-- Extended with `payment_terms text` beyond the Phase 3 prompt's
-- given column list — the wizard's Step 3 collects a Payment
-- Terms field (form.paymentTerms) with no other column to land
-- in, and dropping it would repeat exactly the kind of silent
-- field-loss this phase exists to fix. Same precedent as Phase 2's
-- `lawyers` table extension.
-- ============================================================
create table public.document_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete cascade,
  assigned_lawyer_id uuid references public.lawyers(id),

  -- Need step
  document_type text not null,
  jurisdiction text not null,
  objective text, -- free text, new field per handover Section 4

  -- Parties step
  party_a_name text,
  party_a_country text,
  party_b_name text,
  party_b_country text,
  relationship_type text,

  -- Context step
  contract_date date,
  duration text,
  amount numeric,
  payment_terms text,
  language text,
  business_context text,
  clauses jsonb default '[]'::jsonb, -- checkbox selections
  notes text,

  -- Verification step
  review_type text not null default 'included', -- included | extra_requested | none

  -- Generation (Phase 5 will populate/use this, column exists now)
  generated_draft text,
  is_premium boolean not null default false, -- drives Luna/Terra routing in Phase 5

  -- Status
  status text not null default 'submitted'
    check (status in ('submitted', 'in_review', 'approved', 'rejected', 'escalated', 'delivered')),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.document_requests enable row level security;

create table public.status_history (
  id uuid primary key default gen_random_uuid(),
  document_request_id uuid not null references public.document_requests(id) on delete cascade,
  from_status text,
  to_status text not null,
  changed_by uuid references auth.users(id),
  note text,
  created_at timestamptz not null default now()
);

alter table public.status_history enable row level security;

-- ============================================================
-- document_requests RLS
-- ============================================================
create policy "document_requests_client_select_own"
  on public.document_requests for select
  using (client_id = auth.uid());

create policy "document_requests_client_insert_own"
  on public.document_requests for insert
  with check (client_id = auth.uid());

-- No client update/delete — all status/content changes happen
-- through Phase 4's endpoints using elevated privileges.

create policy "document_requests_lawyer_select_own"
  on public.document_requests for select
  using (
    assigned_lawyer_id in (
      select id from public.lawyers where auth_user_id = auth.uid()
    )
  );

create policy "document_requests_lawyer_update_own"
  on public.document_requests for update
  using (
    assigned_lawyer_id in (
      select id from public.lawyers where auth_user_id = auth.uid()
    )
  )
  with check (
    assigned_lawyer_id in (
      select id from public.lawyers where auth_user_id = auth.uid()
    )
  );

create policy "document_requests_admin_select_all"
  on public.document_requests for select
  using (public.is_admin());

-- No admin update policy here on purpose — assignment lands as a
-- Phase 4 endpoint action using the service role, not a direct
-- client-side admin update. Admin can currently only read.

-- ============================================================
-- status_history RLS — no insert/update/delete policies for any
-- role yet. Phase 4's endpoints write here using the service
-- role, which always bypasses RLS by design. This is correct,
-- not an oversight: there is deliberately no client-writable path
-- into this table at all in this phase.
-- ============================================================
create policy "status_history_lawyer_select_own"
  on public.status_history for select
  using (
    document_request_id in (
      select dr.id from public.document_requests dr
      join public.lawyers l on l.id = dr.assigned_lawyer_id
      where l.auth_user_id = auth.uid()
    )
  );

create policy "status_history_admin_select_all"
  on public.status_history for select
  using (public.is_admin());
