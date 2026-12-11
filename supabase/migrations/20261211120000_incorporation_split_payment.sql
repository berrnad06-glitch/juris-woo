-- Split the incorporation fee in two (client, 2026-12-11): 50% to start
-- the dossier, 50% once it is delivered.
--
-- 'deposit_paid' sits between 'unpaid' and 'paid'. That ordering matters
-- for more than tidiness: every client-write RLS policy on this table is
-- gated on payment_status = 'unpaid', so a dossier whose deposit has been
-- taken stops being editable by the client without a single policy
-- change — which is what we want, since the deposit is what sends the
-- dossier to be worked on.
alter table public.company_incorporation_requests
  drop constraint if exists company_incorporation_requests_payment_status_check;

alter table public.company_incorporation_requests
  add constraint company_incorporation_requests_payment_status_check
  check (payment_status in ('unpaid', 'deposit_paid', 'paid', 'refunded'));

-- Kept apart from price_cents, which stays the dossier's full price. These
-- two record what was actually taken and when, so a half-finished split
-- is always reconstructable from the row alone rather than from Stripe.
alter table public.company_incorporation_requests
  add column if not exists deposit_paid_cents int,
  add column if not exists deposit_paid_at timestamptz,
  add column if not exists balance_paid_cents int,
  add column if not exists balance_paid_at timestamptz;

comment on column public.company_incorporation_requests.deposit_paid_cents is
  'Amount taken as the opening 50% instalment, in cents. Null until paid.';
comment on column public.company_incorporation_requests.balance_paid_cents is
  'Amount taken as the closing instalment, in cents. Null until paid.';

-- Dossiers paid in full before the split existed keep payment_status
-- 'paid' and null instalment columns: they were never split, and
-- back-filling a deposit that was never charged would invent a payment.
