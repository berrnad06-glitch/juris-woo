-- a.girard@girardtextiles.com and k.haddad@haddadtrading.com are lawyer
-- profile rows (role = 'lawyer'), not real client accounts — 2 of the 6
-- stray admin/lawyer legacy rows from the earlier Clients-list audit. Their
-- 'enterprise' plan/subscription_status/stripe_subscription_id are leftover
-- test data from the retired pre-pivot subscription model, already
-- confirmed unreachable in live mode (see the stale-stripe-customer-id
-- migration from the same cutover). Nothing to reconcile — clear it.
update public.profiles set
  stripe_subscription_id = null,
  subscription_status = null,
  plan = null
where email in (
  'a.girard@girardtextiles.com',
  'k.haddad@haddadtrading.com'
);
