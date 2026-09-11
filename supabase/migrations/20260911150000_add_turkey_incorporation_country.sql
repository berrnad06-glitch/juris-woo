-- Add Turkey as a 3rd Company Incorporation country. Structural only —
-- process/document content built from the client's own source file
-- (juriswoo_creation_entreprise_international.html), which explicitly
-- marks its fiscalité/documents/formalités content as "indicative"
-- (provisional, pending a corrected "final" version — same situation
-- Algeria was in earlier). No Stripe product/pricing exists for Turkey
-- yet — deliberately deferred, see the Formule/Paiement steps in
-- CompanyIncorporationWizard.tsx, which show "pricing to be confirmed"
-- instead of attempting a real charge.
alter table public.company_incorporation_requests
  drop constraint company_incorporation_requests_country_check;

alter table public.company_incorporation_requests
  add constraint company_incorporation_requests_country_check
    check (country in ('France', 'Algérie', 'Turquie'));
