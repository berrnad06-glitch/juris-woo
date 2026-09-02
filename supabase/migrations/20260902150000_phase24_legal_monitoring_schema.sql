-- Phase 24: Legal Monitoring (standalone). Real recurring Stripe
-- subscription (mode: 'subscription', 14-day trial), admin-authored
-- alerts (no AI/automation), one email per published alert. No
-- lawyer-assignment, no AI calls anywhere in this phase.
--
-- `unique (client_id)` on monitoring_subscriptions is a deliberate
-- addition beyond the literal spec columns — the webhook needs to
-- upsert-by-client on checkout.session.completed, and a client only
-- ever has one Legal Monitoring subscription at a time.
create table public.monitoring_subscriptions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete restrict,
  stripe_subscription_id text,
  status text not null default 'trialing' check (status in ('trialing', 'active', 'cancelled', 'past_due')),
  trial_ends_at timestamptz,
  created_at timestamptz not null default now(),
  unique (client_id)
);

create table public.monitoring_alerts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles(id) on delete restrict,
  severity text not null check (severity in ('high', 'monitor', 'info')),
  title text not null,
  description text not null,
  impact text,
  recommended_action text,
  created_at timestamptz not null default now()
);

create index monitoring_alerts_client_id_created_at_idx
  on public.monitoring_alerts (client_id, created_at desc);

alter table public.monitoring_subscriptions enable row level security;
alter table public.monitoring_alerts enable row level security;

-- Client: read own subscription only (writes only ever happen via the
-- service-role webhook / edge functions, same as document_requests
-- payment fields).
create policy "monitoring_subscriptions_client_select_own"
  on public.monitoring_subscriptions for select
  using (client_id = auth.uid());

create policy "monitoring_subscriptions_admin_all"
  on public.monitoring_subscriptions for all
  using (public.is_admin())
  with check (public.is_admin());

-- Client: read own alerts only. Alerts are always admin-authored
-- (publish-monitoring-alert edge function, service role) — no client
-- insert/update policy exists on purpose.
create policy "monitoring_alerts_client_select_own"
  on public.monitoring_alerts for select
  using (client_id = auth.uid());

create policy "monitoring_alerts_admin_all"
  on public.monitoring_alerts for all
  using (public.is_admin())
  with check (public.is_admin());
