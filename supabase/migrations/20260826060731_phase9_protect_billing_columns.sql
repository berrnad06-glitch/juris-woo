-- Phase 9: extend the existing plan/quota lock (Phase 2) to also cover the
-- new Stripe-mirrored columns — same reasoning, a client must never be able
-- to set their own subscription_status/stripe ids by calling updateProfile
-- with extra fields, even though the current client UI doesn't expose them.
create or replace function public.enforce_profile_column_restrictions()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not public.is_admin() and coalesce(auth.role(), 'service_role') <> 'service_role' then
    if new.plan is distinct from old.plan
      or new.docs_used_standard is distinct from old.docs_used_standard
      or new.docs_used_premium is distinct from old.docs_used_premium
      or new.docs_quota_standard is distinct from old.docs_quota_standard
      or new.docs_quota_premium is distinct from old.docs_quota_premium
      or new.stripe_customer_id is distinct from old.stripe_customer_id
      or new.stripe_subscription_id is distinct from old.stripe_subscription_id
      or new.subscription_status is distinct from old.subscription_status
      or new.current_period_end is distinct from old.current_period_end
    then
      raise exception 'plan, quota, and billing fields are admin/system-managed';
    end if;
  end if;
  new.updated_at = now();
  return new;
end;
$$;
