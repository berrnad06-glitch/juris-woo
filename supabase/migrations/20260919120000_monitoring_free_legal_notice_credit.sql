-- Replaces the Legal Monitoring 14-day Stripe trial with a 1-free-document
-- incentive: a client gets one free Legal Notice (mentions_legales) document,
-- redeemable through the normal Documents wizard, when their subscription
-- starts. See stripe-webhook's legal_monitoring checkout.session.completed
-- branch (grants this) and the new redeem-monitoring-document-credit
-- function (consumes it).
alter table public.profiles
  add column free_legal_notice_credit boolean not null default false;

comment on column public.profiles.free_legal_notice_credit is
  'Unredeemed free Legal Notice (mentions_legales) document credit granted when a Legal Monitoring subscription starts. Consumed by redeem-monitoring-document-credit when the client submits that document type through the wizard.';
