-- Root cause of the "CORS" failures in create-document-checkout and
-- list-invoices after the live Stripe cutover: 7 profiles.stripe_customer_id
-- values were captured while STRIPE_SECRET_KEY was still the test key.
-- Stripe customer objects are siloed per mode, so those ids don't exist to
-- the live key ("No such customer: 'cus_...'", resource_missing, 400).
-- Both functions only call stripe.customers.create() when this column is
-- null, so clearing it lets them mint a fresh live customer on next use.
--
-- Two of the seven (a.girard@girardtextiles.com, k.haddad@haddadtrading.com)
-- have subscription_status = 'active' with a stripe_subscription_id that is
-- equally test-mode-only and invalid live — those are left untouched here
-- and need a manual decision (re-create the subscription live, or decide
-- how long to keep honoring their existing quota) rather than an automatic
-- data fix.
update public.profiles
set stripe_customer_id = null
where stripe_customer_id in (
  'cus_V8sFTg08Fna505',
  'cus_VBB360mtSNCMqw',
  'cus_VByKeAC930i2NG',
  'cus_VDe3dZuum7y1w8',
  'cus_V8sFvgIMdfgw0K',
  'cus_VAoeYNKmRAlyx0',
  'cus_V9o3FzwygNAD4e'
);
