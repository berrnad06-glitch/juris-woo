-- Yousign -> SignWell migration for the "Mandat JurisWoo" signature step.
-- Yousign's create-yousign-request/yousign-webhook functions and this
-- column's existing 'yousign'/'dev_bypass' values are left completely
-- untouched (rollback path, same no-deletion pattern as everywhere else in
-- this project) — this just widens the allowed set so new signings via
-- create-signwell-request/signwell-webhook can record 'signwell' here too.
alter table public.company_incorporation_requests
  drop constraint if exists company_incorporation_requests_mandate_signed_via_check;

alter table public.company_incorporation_requests
  add constraint company_incorporation_requests_mandate_signed_via_check
  check (mandate_signed_via is null or mandate_signed_via in ('yousign', 'dev_bypass', 'signwell'));
