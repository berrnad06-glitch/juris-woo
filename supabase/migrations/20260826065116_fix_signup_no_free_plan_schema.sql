-- Signup should not imply a free Essential plan. plan: null + the
-- already-existing subscription_status (also null until a real
-- subscription exists) is the honest "no active subscription yet" state
-- — no sentinel string needed, this project has no strong existing
-- convention against nulls for this kind of state, and the Stripe
-- webhook already treats a missing/unmatched plan correctly.
alter table public.profiles
  alter column plan drop default,
  alter column plan drop not null;

alter table public.profiles
  alter column docs_quota_standard set default 0,
  alter column docs_quota_premium set default 0;
