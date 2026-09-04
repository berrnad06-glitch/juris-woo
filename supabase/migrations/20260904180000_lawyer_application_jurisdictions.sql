-- Lawyer application form was missing a jurisdiction field entirely —
-- needed so admin can match approved lawyers to document reviews/cases by
-- jurisdiction the same way documents already carry one. Array (not the
-- comma-separated text used by `specializations`) to match the shape
-- `lawyers.jurisdictions` already uses, since this value flows straight
-- into that column on approval with no reformatting.
alter table public.lawyer_applications
  add column jurisdictions text[] not null default '{}';
