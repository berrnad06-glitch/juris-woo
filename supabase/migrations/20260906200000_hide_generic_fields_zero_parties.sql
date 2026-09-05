-- Fix round (post Phase 3): Phase 1 skipped the Parties step for
-- zero-parties document types but never reconsidered whether the other
-- generic Context fields still made sense for them. Confirmed via
-- screenshot: Legal Notice showed Amount/value, Payment terms, and
-- Clauses to include — none of which apply to a legal disclosure
-- document. Extends the hideFields mechanism (built in Phase 3 for
-- Employment Contract's relationshipType, see per_document_fields_phase3
-- migration and WizardSection.tsx) to these 4 generic fields, applied
-- per type rather than uniformly:
--
--   - Amount/Payment terms/Clauses to include: hidden for all 7 —
--     none of these are transactional documents, so a price, a payment
--     schedule, and a set of contract clauses (confidentiality,
--     termination, etc.) are all equally meaningless here.
--   - Business context: judged per type (see Phase 3 fix report for the
--     full reasoning) — hidden for Legal Notice, Cookie Policy, Meeting
--     Minutes, and Internal Regulations (no business relationship being
--     described); kept for Privacy Policy (what the business does/
--     collects data for), Terms & Conditions and CGV (the service/
--     product being sold) — genuinely informs the AI generation prompt
--     for these three.
--
-- jsonb `||` merges hideFields into each row's existing question_schema
-- (hasParties/fields untouched) rather than rewriting the whole object.
update public.document_catalog set question_schema = question_schema || '{"hideFields": ["amount", "paymentTerms", "clauses", "businessContext"]}'::jsonb
  where id = 'pv_assemblee';

update public.document_catalog set question_schema = question_schema || '{"hideFields": ["amount", "paymentTerms", "clauses", "businessContext"]}'::jsonb
  where id = 'reglement_interieur';

update public.document_catalog set question_schema = question_schema || '{"hideFields": ["amount", "paymentTerms", "clauses"]}'::jsonb
  where id = 'politique_confidentialite';

update public.document_catalog set question_schema = question_schema || '{"hideFields": ["amount", "paymentTerms", "clauses", "businessContext"]}'::jsonb
  where id = 'politique_cookies';

update public.document_catalog set question_schema = question_schema || '{"hideFields": ["amount", "paymentTerms", "clauses"]}'::jsonb
  where id = 'terms_and_conditions';

update public.document_catalog set question_schema = question_schema || '{"hideFields": ["amount", "paymentTerms", "clauses", "businessContext"]}'::jsonb
  where id = 'mentions_legales';

update public.document_catalog set question_schema = question_schema || '{"hideFields": ["amount", "paymentTerms", "clauses"]}'::jsonb
  where id = 'cgv';
