-- Phase 11: real plan entitlement data — language and jurisdiction access,
-- per Audit 8's finding that the pricing cards' language/jurisdiction lists
-- exist only as translated marketing copy, not as queryable data. This adds
-- the columns and seeds them with the exact values already promised on the
-- pricing cards (cross-checked against src/locales/en.json directly, not
-- retyped from memory):
--   - essential:  g1 "Language: French" / "Country: France"
--   - business:   g1 "Languages: French, English" / "France + 2 jurisdictions of your choice"
--   - premium:    g1 "Languages: French, English, Arabic" /
--                 "France, Spain, Algeria, Tunisia, UAE, UK, USA" (7 countries — the
--                 full JURISDICTIONS list of 8 minus Morocco, so no picking needed)
--   - enterprise:  g1 "Languages: French, English, Arabic" / "Country: custom scope"
--                 (fixed_jurisdictions intentionally left empty; a custom scope is set
--                 per-client via profiles.jurisdiction_override, added in the next
--                 migration, not as a fixed plan-wide list)
alter table public.plans
  add column allowed_languages jsonb not null default '[]'::jsonb,
  add column fixed_jurisdictions jsonb not null default '[]'::jsonb,
  add column choosable_jurisdiction_count int not null default 0;

update public.plans set
  allowed_languages = '["French"]'::jsonb,
  fixed_jurisdictions = '["France"]'::jsonb,
  choosable_jurisdiction_count = 0
where id = 'essential';

update public.plans set
  allowed_languages = '["French", "English"]'::jsonb,
  fixed_jurisdictions = '["France"]'::jsonb,
  choosable_jurisdiction_count = 2
where id = 'business';

update public.plans set
  allowed_languages = '["French", "English", "Arabic"]'::jsonb,
  fixed_jurisdictions = '["France", "Spain", "Algeria", "Tunisia", "UAE", "United Kingdom", "United States"]'::jsonb,
  choosable_jurisdiction_count = 0
where id = 'premium';

update public.plans set
  allowed_languages = '["French", "English", "Arabic"]'::jsonb,
  fixed_jurisdictions = '[]'::jsonb,
  choosable_jurisdiction_count = 0
where id = 'enterprise';
