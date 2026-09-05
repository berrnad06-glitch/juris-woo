-- Legal Monitoring: client-selectable topic preferences (reference info
-- only — admin still manually decides who gets which alert; no
-- automated topic-matching/filtering here).
--
-- tracked_topics is the client's own picks, freely editable at any time
-- (not just at signup). It's the only column on monitoring_subscriptions
-- clients get to write themselves — status/stripe_subscription_id/
-- trial_ends_at stay webhook/admin-managed, same reasoning as
-- enforce_profile_column_restrictions on public.profiles. Since this
-- table previously had no client update policy at all (select-only), the
-- new policy below would otherwise open every column to the client, so
-- it's paired with an explicit blocklist trigger rather than relying on
-- profiles' "new column is free by default" convention.
--
-- The fixed list of 17 topics is enforced with a plain check constraint
-- (array containment) rather than a lookup table — it's a short, static,
-- UI-defined list (see MONITORING_TOPICS in src/shared/lib/monitoring.ts),
-- not something admins manage independently.
alter table public.monitoring_subscriptions
  add column tracked_topics text[] not null default '{}'
  check (tracked_topics <@ array[
    'company_law', 'labor_law', 'taxation', 'contracts', 'gdpr',
    'ai', 'cybersecurity', 'environment', 'urbanism_construction',
    'financial_regulation', 'health_regulation', 'consumer_law',
    'international_trade', 'customs', 'e_invoicing', 'litigation',
    'eu_law'
  ]::text[]);

create policy "monitoring_subscriptions_client_update_own"
  on public.monitoring_subscriptions for update
  using (client_id = auth.uid())
  with check (client_id = auth.uid());

create function public.enforce_monitoring_subscription_column_restrictions()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not public.is_admin() and coalesce(auth.role(), 'service_role') <> 'service_role' then
    if new.status is distinct from old.status
      or new.stripe_subscription_id is distinct from old.stripe_subscription_id
      or new.trial_ends_at is distinct from old.trial_ends_at
      or new.client_id is distinct from old.client_id
      or new.created_at is distinct from old.created_at
    then
      raise exception 'status, stripe_subscription_id, trial_ends_at, client_id, and created_at are admin/system-managed';
    end if;
  end if;
  return new;
end;
$$;

create trigger monitoring_subscriptions_restrict_client_columns
  before update on public.monitoring_subscriptions
  for each row execute function public.enforce_monitoring_subscription_column_restrictions();
