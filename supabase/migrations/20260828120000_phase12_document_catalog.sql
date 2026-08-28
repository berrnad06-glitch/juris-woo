-- Phase R1: Document Catalog Schema (Additive Only)
-- Applied live via the Supabase MCP `apply_migration` tool and mirrored
-- here per the standing file-tracking instruction.
--
-- Scope: additive only. No edge function changes, no frontend changes,
-- no Stripe changes, nothing removed or rewired. The existing
-- subscription/quota-based flow keeps writing document_type, is_premium,
-- review_type, and the original status values exactly as it does today.

-- ============================================================
-- document_catalog: new table, independent of the current flow.
-- ============================================================
create table public.document_catalog (
  id text primary key, -- slug, e.g. 'nda', 'it_development_agreement'
  name text not null,
  description text,
  category text, -- 'Commercial' | 'Employment' | 'Corporate' | 'Confidentiality' | 'Technology' | 'Sales' | 'International' | 'Other'
  complexity_tier text not null check (complexity_tier in ('essential', 'business', 'complex', 'custom')),
  price_cents int, -- null only for 'custom' tier (quote-based, no fixed price)
  currency text not null default 'eur',
  stripe_product_id text, -- null for now, filled in during the Stripe rework phase
  stripe_price_id text, -- null for now, same reason
  professional_review_available boolean not null default true,
  eligibility_criteria jsonb not null default '{}'::jsonb, -- reserved for the future AI-matching step
  question_schema jsonb not null default '[]'::jsonb, -- reserved for the future dynamic questionnaire
  clause_mapping jsonb not null default '[]'::jsonb,
  jurisdictions jsonb, -- null = all eligible; else an array
  languages jsonb, -- null = all; else an array
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.document_catalog enable row level security;

-- Public catalog info — clients need to see document types/prices
-- before logging in, per the landing page brief. Same descoped pattern
-- as `plans`: no insert/update/delete policy for any role in this
-- phase — a real catalog-management UI is later work, not this one.
create policy document_catalog_select_anyone
  on public.document_catalog for select
  to anon, authenticated
  using (true);

revoke all on public.document_catalog from public, anon, authenticated;
grant select on public.document_catalog to anon, authenticated;

-- Seed: the 6 existing document types plus IT Development Agreement
-- (the client's flagship end-to-end example). Tier mapping is a
-- reasonable placement onto the client's tier structure, not
-- confirmed exact figures from the client, except:
--  - partnership_agreement inherits 'complex' from the existing
--    DOCUMENT_TYPE_IS_PREMIUM flag (the only document currently
--    marked premium in the live system)
--  - it_development_agreement uses the exact EUR 149 the client used
--    in every example
insert into public.document_catalog (id, name, category, complexity_tier, price_cents) values
  ('nda_confidentiality', 'NDA – Confidentiality', 'Confidentiality', 'essential', 7900),
  ('terms_and_conditions', 'Terms & Conditions', 'Commercial', 'essential', 7900),
  ('service_agreement', 'Service Agreement', 'Commercial', 'business', 12900),
  ('sales_agreement', 'Sales Agreement', 'Sales', 'business', 12900),
  ('freelance_agreement', 'Freelance Agreement', 'Employment', 'business', 12900),
  ('partnership_agreement', 'Partnership Agreement', 'Corporate', 'complex', 19900),
  ('it_development_agreement', 'IT Development Agreement', 'Technology', 'complex', 14900);

-- ============================================================
-- document_requests: additive columns only. Existing columns
-- (document_type, is_premium, review_type, status values already in
-- use) stay completely untouched — the current flow keeps writing
-- them exactly as before. catalog_id sits alongside as the new
-- reference, unused by any current code path yet.
-- ============================================================
alter table public.document_requests
  add column catalog_id text references public.document_catalog(id),
  add column price_paid_cents int,
  add column payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'paid', 'refunded')),
  add column stripe_payment_intent_id text,
  add column review_requested_at timestamptz,
  add column review_fee_cents int,
  add column review_decision text check (review_decision in ('pending', 'accepted', 'declined')),
  add column review_decision_at timestamptz;

-- status: extend the allowed set, don't replace it. Union of the
-- existing values (still written by the current flow) plus new
-- values reserved for the upcoming Stripe cutover phase, unused
-- until then.
alter table public.document_requests
  drop constraint document_requests_status_check;

alter table public.document_requests
  add constraint document_requests_status_check
  check (status in (
    'submitted', 'in_review', 'approved', 'rejected', 'escalated', 'delivered', -- existing, keep working
    'pending_payment', 'paid', 'generated', 'review_requested', 'review_priced', 'review_accepted', 'review_declined' -- new, unused until the cutover phase
  ));
