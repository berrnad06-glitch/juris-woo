-- Admin<->Partner Mandate: language is now a genuine per-generation choice
-- made by the admin (fr/en), not fixed to French like the original
-- specimen — lawyers may be English-speaking. Recorded on the row so the
-- language used for each generated Mandate is visible later (e.g. the
-- admin Mandate list page). Default 'fr' matches the document's original
-- French-only behavior for any historical rows.
alter table public.partner_mandates
  add column language text not null default 'fr' check (language in ('fr', 'en'));
