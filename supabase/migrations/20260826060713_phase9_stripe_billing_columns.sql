alter table public.profiles
  add column stripe_customer_id text,
  add column stripe_subscription_id text,
  add column subscription_status text, -- mirrors Stripe's status: active | past_due | canceled | incomplete | etc.
  add column current_period_end timestamptz;

-- stripe_customer_id is looked up by the webhook to resolve which profile
-- an incoming event is for; must be unique so that lookup is unambiguous.
alter table public.profiles
  add constraint profiles_stripe_customer_id_unique unique (stripe_customer_id);
