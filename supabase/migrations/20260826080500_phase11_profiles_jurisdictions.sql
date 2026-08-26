-- Phase 11 (cont.): client-facing jurisdiction picks + admin-only Enterprise
-- override, plus the server-side enforcement each needs.
--
-- selected_jurisdictions: the client's own picks (Business's "2 jurisdictions
-- of your choice"), capped by plans.choosable_jurisdiction_count. Deliberately
-- NOT added to enforce_profile_column_restrictions's blocklist below — per
-- this phase's step 1, that trigger is an explicit blocklist (plan/quota/
-- billing columns only), not a default-deny, so a plain new column is
-- already freely self-editable like name/company/country. Confirmed by
-- reading the function body rather than assumed.
--
-- jurisdiction_override: null normally; an admin-set custom jurisdiction
-- list for Enterprise clients ("custom scope"), bypassing plan defaults
-- entirely when non-null. This one DOES need an explicit exemption — unlike
-- selected_jurisdictions, it must behave like plan/quota (admin/system-managed
-- only), so it's added to the same blocklist enforce_profile_column_restrictions
-- already maintains.
alter table public.profiles
  add column selected_jurisdictions jsonb not null default '[]'::jsonb,
  add column jurisdiction_override jsonb;

-- Re-declares the Phase 9 version of the function (see
-- 20260826060731_phase9_protect_billing_columns.sql) with one added column
-- in the blocklist. Everything else is unchanged.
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
      or new.jurisdiction_override is distinct from old.jurisdiction_override
    then
      raise exception 'plan, quota, billing, and jurisdiction_override fields are admin/system-managed';
    end if;
  end if;
  new.updated_at = now();
  return new;
end;
$$;

-- selected_jurisdictions is freely client-editable (RLS + the trigger above
-- already allow that), but its *contents* still need validating against the
-- client's plan: at most plans.choosable_jurisdiction_count entries, and none
-- of them already present in plans.fixed_jurisdictions (picking what's
-- already included is redundant/confusing, not an extra jurisdiction).
-- Runs for every actor (including admin/service_role) since this is a data
-- integrity rule, not an ownership check — unlike
-- enforce_profile_column_restrictions above.
create or replace function public.enforce_selected_jurisdictions()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_fixed jsonb;
  v_choosable int;
begin
  if new.selected_jurisdictions is distinct from old.selected_jurisdictions
    and new.selected_jurisdictions <> '[]'::jsonb
  then
    if new.plan is null then
      raise exception 'cannot select jurisdictions without an active plan';
    end if;

    select fixed_jurisdictions, choosable_jurisdiction_count
      into v_fixed, v_choosable
      from public.plans
      where id = new.plan;

    if not found then
      raise exception 'unknown plan %', new.plan;
    end if;

    if jsonb_array_length(new.selected_jurisdictions) > v_choosable then
      raise exception 'selected_jurisdictions exceeds this plan''s allowance of % (got %)',
        v_choosable, jsonb_array_length(new.selected_jurisdictions);
    end if;

    if exists (
      select 1
      from jsonb_array_elements_text(new.selected_jurisdictions) as sel(value)
      where sel.value in (select jsonb_array_elements_text(v_fixed))
    ) then
      raise exception 'selected_jurisdictions cannot include a jurisdiction already included in the plan';
    end if;
  end if;
  return new;
end;
$$;

create trigger profiles_enforce_selected_jurisdictions
  before insert or update on public.profiles
  for each row execute function public.enforce_selected_jurisdictions();
