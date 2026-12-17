-- Lawyer application form: bar name, bar country and date of admission
-- to the bar are now collected (required in the form, alongside the bar
-- registration number). Columns stay nullable so applications submitted
-- before this change remain valid. Credential documents (bar certificate,
-- ID, qualifications) are optional.
alter table public.lawyer_applications
  add column if not exists bar_name text,
  add column if not exists bar_country text,
  add column if not exists bar_admission_date date;
