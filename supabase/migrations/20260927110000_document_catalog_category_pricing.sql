-- Document generation: replaces the flat €89-per-document pricing with a
-- fixed category (Standard/Personalized/Complex) per document, priced by
-- category × country at checkout time (see resolveDocumentPrice in
-- src/shared/lib/documentPricing.ts, duplicated in
-- supabase/functions/create-document-checkout/index.ts since edge
-- functions can't import from src/). Country isn't stored here — it's
-- already the existing document_requests.jurisdiction column, set from
-- the wizard's jurisdiction step.
--
-- complexity_tier's three real values become 'standard'/'personalized'/
-- 'complex' (renamed from 'essential'/'business'/'complex' — the mapping
-- below is the client's own exact category assignment per document, not
-- a guess). 'custom' is kept in the constraint for any future quote-based
-- entry, though none exist today.
alter table public.document_catalog
  drop constraint document_catalog_complexity_tier_check;

-- Client's exact category mapping, by catalog id.
update public.document_catalog set complexity_tier = 'standard' where id in (
  'pv_assemblee',
  'contrat_fournisseur',
  'freelance_agreement',
  'service_agreement',
  'sales_agreement',
  'nda_confidentiality',
  'accord_teletravail',
  'politique_confidentialite',
  'cgv',
  'politique_cookies',
  'mentions_legales',
  'terms_and_conditions'
);
update public.document_catalog set complexity_tier = 'personalized' where id in (
  'cession_parts_actions',
  'it_development_agreement',
  'partnership_agreement',
  'reglement_interieur',
  'contrat_travail',
  'accord_sous_traitance_donnees',
  'nda_international'
);
update public.document_catalog set complexity_tier = 'complex' where id in (
  'statuts_de_societe',
  'pacte_associes',
  'contrat_distribution',
  'contrat_commercial_international'
);

-- price_cents/stripe_price_id/stripe_product_id become each row's "Other
-- jurisdiction" default (the base price for its category, no
-- country-specific fee) — the real per-country price is resolved at
-- checkout time from complexity_tier + document_requests.jurisdiction,
-- never read off these columns directly for the 7 named countries. Real
-- Stripe Price/Product ids, live mode.
update public.document_catalog set
  price_cents = 8900,
  stripe_price_id = 'price_1UItc93p35nLtrvwrAOgo8WK',
  stripe_product_id = 'prod_VJWf0NldhawoLX'
where complexity_tier = 'standard';

update public.document_catalog set
  price_cents = 12900,
  stripe_price_id = 'price_1UItca3p35nLtrvwxz74gGZh',
  stripe_product_id = 'prod_VJWfa8dAICGcIp'
where complexity_tier = 'personalized';

update public.document_catalog set
  price_cents = 19900,
  stripe_price_id = 'price_1UItcs3p35nLtrvwL7GVNsyv',
  stripe_product_id = 'prod_VJWgjgyh16ppyo'
where complexity_tier = 'complex';

alter table public.document_catalog
  add constraint document_catalog_complexity_tier_check
  check (complexity_tier in ('standard', 'personalized', 'complex', 'custom'));

comment on column public.document_catalog.complexity_tier is
  'Fixed per document by the client: standard (89€ base) | personalized (129€ base) | complex (199€ base) | custom (quote-based, unused today). Real price resolved at checkout by category × document_requests.jurisdiction — see resolveDocumentPrice.';
comment on column public.document_catalog.price_cents is
  'Base price for this row''s category — used only as the "Other jurisdiction" default. The 7 named countries (France/Spain/Germany/Italy/Turkey/Monaco/UAE) each have their own Stripe price, resolved at checkout time, not stored per row.';
comment on column public.document_catalog.stripe_price_id is
  'Stripe Price id for the "Other jurisdiction" default of this row''s category — not used for the 7 named countries, see resolveDocumentPrice.';
