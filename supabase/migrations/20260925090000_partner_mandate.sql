-- Admin<->Partner (Lawyer) Mandate: JurisWoo signs first as Mandant, then
-- the assigned lawyer signs as Mandataire, via SignWell (same provider as
-- the Client Mandate, built in the prior phase). One template, two
-- possible mission clauses (company incorporation vs document review),
-- selected by `mission_type` — never both in the same document.
--
-- `bar_registration_number` already exists on `lawyer_applications`
-- (self-registration intake) but was never carried over onto the real
-- `lawyers` row on approval — needed here for the Mandataire section's
-- "registration number (bar/ordre)" field. See admin-lawyer-account's
-- approve_application action, updated alongside this migration to copy it.
alter table public.lawyers
  add column bar_registration_number text;

-- Polymorphic on purpose: a partner mandate can attach to either mission
-- type (document review or company incorporation), which live on two
-- separate tables — exactly one of document_id/incorporation_id is set,
-- enforced below, rather than duplicating a mandate_* column family onto
-- both parent tables the way the Client Mandate's columns live directly
-- on company_incorporation_requests.
create table public.partner_mandates (
  id uuid primary key default gen_random_uuid(),
  mission_type text not null check (mission_type in ('document_review', 'company_incorporation')),
  document_id uuid references public.document_requests(id) on delete cascade,
  incorporation_id uuid references public.company_incorporation_requests(id) on delete cascade,
  lawyer_id uuid not null references public.lawyers(id),
  -- unsigned: not yet created. admin_pending: SignWell document created,
  -- waiting on JurisWoo's own (admin) signature. partner_pending: admin
  -- signed, waiting on the lawyer. signed: both signed, PDF stored.
  status text not null default 'unsigned' check (status in ('unsigned', 'admin_pending', 'partner_pending', 'signed')),
  signwell_document_id text,
  admin_recipient_id text,
  lawyer_recipient_id text,
  admin_signer_name text,
  admin_signer_email text,
  admin_signed_at timestamptz,
  lawyer_signer_name text,
  lawyer_signer_email text,
  lawyer_signed_at timestamptz,
  signed_doc_path text,
  signed_via text check (signed_via is null or signed_via = 'signwell'),
  template_version text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint partner_mandates_mission_ref_check check (
    (mission_type = 'document_review' and document_id is not null and incorporation_id is null)
    or
    (mission_type = 'company_incorporation' and incorporation_id is not null and document_id is null)
  )
);

create unique index partner_mandates_signwell_document_id_idx
  on public.partner_mandates (signwell_document_id)
  where signwell_document_id is not null;

create index partner_mandates_document_id_idx on public.partner_mandates (document_id) where document_id is not null;
create index partner_mandates_incorporation_id_idx on public.partner_mandates (incorporation_id) where incorporation_id is not null;
create index partner_mandates_lawyer_id_idx on public.partner_mandates (lawyer_id);

alter table public.partner_mandates enable row level security;

-- No anon access; every write goes through the service-role edge functions
-- (create-partner-mandate-request / signwell-partner-mandate-webhook) —
-- authenticated users only ever read their own relevant rows.
revoke all on public.partner_mandates from public, anon;
grant select on public.partner_mandates to authenticated;

create policy "partner_mandates_admin_select_all"
  on public.partner_mandates for select
  using (public.is_admin());

create policy "partner_mandates_lawyer_select_own"
  on public.partner_mandates for select
  using (
    lawyer_id in (
      select id from public.lawyers where auth_user_id = auth.uid()
    )
  );
