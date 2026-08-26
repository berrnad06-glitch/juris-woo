create table public.plans (
  id text primary key, -- 'essential' | 'business' | 'premium' | 'enterprise'
  display_name text not null,
  stripe_product_id text not null,
  stripe_price_id text not null,
  amount_cents int, -- null for enterprise (custom/negotiated, no fixed figure)
  currency text not null default 'eur',
  interval text not null default 'month',
  quota_standard int not null,
  quota_premium int not null,
  self_serve_checkout boolean not null default true, -- false for enterprise
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.plans enable row level security;

-- Public pricing info — the marketing page needs this unauthenticated.
create policy plans_select_anyone
  on public.plans for select
  to anon, authenticated
  using (true);

-- This phase deliberately descopes admin-editable pricing (no UI, no
-- edge function) — changes happen via direct SQL/dashboard only. An
-- admin-only update policy costs nothing to have and doesn't require
-- building any UI to use it, so it's included for later without needing
-- a follow-up migration.
create policy plans_admin_update
  on public.plans for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

revoke all on public.plans from public, anon, authenticated;
grant select on public.plans to anon, authenticated;
grant update on public.plans to authenticated;

-- Seeded with real current Stripe price/product ids (matching the
-- STRIPE_PRICE_* secrets) and real amounts. Enterprise amount_cents is
-- null on purpose — Stripe has a placeholder price object for it (needed
-- only so admin-lawyer-account-style manual onboarding has a Price ID to
-- reference), but real Enterprise deals are individually negotiated, not
-- a fixed marketing figure.
insert into public.plans (id, display_name, stripe_product_id, stripe_price_id, amount_cents, currency, interval, quota_standard, quota_premium, self_serve_checkout, active)
values
  ('essential', 'Essential', 'prod_V8rO80nOwoZAg0', 'price_1U8ZfqR9zg2xXfrL2shNmiHH', 4900, 'eur', 'month', 2, 0, true, true),
  ('business', 'Business', 'prod_V8rPXl3ocejZv9', 'price_1U8ZguR9zg2xXfrL0yoESJWs', 14900, 'eur', 'month', 6, 2, true, true),
  ('premium', 'Premium', 'prod_V8rQ5x7qvGrjy4', 'price_1U8ZheR9zg2xXfrLFpvQD5qe', 34900, 'eur', 'month', 12, 6, true, true),
  ('enterprise', 'Enterprise', 'prod_V8rYLcfBgZpYBH', 'price_1U8Zp5R9zg2xXfrLvHIHXZ5t', null, 'eur', 'month', 50, 50, false, true);
