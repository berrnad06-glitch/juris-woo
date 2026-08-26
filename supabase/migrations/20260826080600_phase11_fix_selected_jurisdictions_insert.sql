-- Fix: enforce_selected_jurisdictions (added in
-- 20260826080500_phase11_profiles_jurisdictions.sql) referenced OLD
-- unconditionally, but OLD is not assigned on an INSERT event — every new
-- signup (handle_new_user's profiles insert) would have hit
-- "record 'old' is not assigned yet" and failed. Same class of bug the
-- Phase 5 profile-trigger fixes already dealt with for
-- enforce_profile_column_restrictions. Guard on tg_op instead.
create or replace function public.enforce_selected_jurisdictions()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_fixed jsonb;
  v_choosable int;
  v_changed boolean;
begin
  if tg_op = 'INSERT' then
    v_changed := new.selected_jurisdictions <> '[]'::jsonb;
  else
    v_changed := new.selected_jurisdictions is distinct from old.selected_jurisdictions
      and new.selected_jurisdictions <> '[]'::jsonb;
  end if;

  if v_changed then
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
