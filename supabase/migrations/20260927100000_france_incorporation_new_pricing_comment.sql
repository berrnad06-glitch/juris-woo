-- France incorporation new pricing model: no schema change (plan/answers
-- stay free-form text/jsonb, same as before) — this migration only fixes
-- the now-stale column comment left over from the old flat 79/149/229
-- Essentiel/Accompagné/Premium tiers. New pricing is residency + legal
-- form driven (see determineFrancePlan in src/shared/lib/companyIncorporation.ts):
--   Resident, SASU/EURL   -> '790'  (790€)
--   Resident, SAS/SARL    -> '990'  (990€)
--   Non-resident          -> '1290' (1290€)
--   Complex dossier       -> '1690' (1690€, regulated-activity override)
-- Residency and regulated-activity answers themselves live in the existing
-- `answers` jsonb column (isResidentOfCreationCountry / isRegulatedSector
-- keys, same field names Turkey's flow already used) — no new column
-- needed for those either.
comment on column public.company_incorporation_requests.plan is
  'France: ''790''|''990''|''1290''|''1690'' (residency/legal-form/complex tier); Algeria: always the flat pack';
