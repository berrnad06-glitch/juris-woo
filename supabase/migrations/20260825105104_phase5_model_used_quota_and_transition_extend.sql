-- Phase 5: model_used bookkeeping + quota check/increment + extending
-- apply_document_transition to also (optionally) set model_used, so the
-- generate-document edge function can write draft+model_used and, for
-- review_type:'none', the status transition to 'delivered' all through
-- the same audited write path Phase 4 established.
-- Applied live via `apply_migration` (version 20260825105104).

alter table public.document_requests
  add column model_used text; -- 'luna' | 'terra' | 'template_fallback'

-- ============================================================
-- increment_quota_and_check: atomic "is there room, and if so take it"
-- check. `for update` locks the profiles row for the duration of the
-- check+increment so two near-simultaneous submissions from the same
-- client can't both slip through at exactly quota-1.
-- ============================================================
create function public.increment_quota_and_check(
  p_client_id uuid,
  p_is_premium boolean
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_used int;
  v_quota int;
begin
  if p_is_premium then
    select docs_used_premium, docs_quota_premium into v_used, v_quota
      from profiles where id = p_client_id for update;
  else
    select docs_used_standard, docs_quota_standard into v_used, v_quota
      from profiles where id = p_client_id for update;
  end if;

  if v_used >= v_quota then
    return false; -- at/over quota, caller must not proceed
  end if;

  if p_is_premium then
    update profiles set docs_used_premium = docs_used_premium + 1 where id = p_client_id;
  else
    update profiles set docs_used_standard = docs_used_standard + 1 where id = p_client_id;
  end if;

  return true;
end;
$$;

revoke execute on function public.increment_quota_and_check(uuid, boolean) from public, anon, authenticated;
grant execute on function public.increment_quota_and_check(uuid, boolean) to service_role;

-- ============================================================
-- apply_document_transition, extended with p_set_model_used/p_model_used.
-- `create or replace` with new trailing defaulted params changes the
-- function's identity (arg list), which does NOT reliably carry over the
-- previous grants in every Postgres version/setup — so this migration
-- re-issues the revoke/grant explicitly rather than assuming they
-- survived, exactly the mistake caught (twice) in Phase 2 and Phase 4.
-- (It also leaves a stale 10-param overload behind, since `create or
-- replace` with a different arg count creates a second overload rather
-- than replacing the first — dropped in the very next migration,
-- 20260825105140_phase5_drop_old_transition_overload.sql.)
--
-- System-initiated transitions (review_type:'none' auto-delivery, called
-- only by generate-document's service-role client — no client/lawyer/
-- admin JWT-based path can reach this function at all, the same
-- guarantee Phase 4's document-transition relies on) pass
-- p_changed_by = null. That's the documented sentinel for "no human
-- actor" — status_history.changed_by has no NOT NULL constraint
-- specifically to allow this.
-- ============================================================
create or replace function public.apply_document_transition(
  p_document_id uuid,
  p_to_status text,
  p_changed_by uuid,
  p_note text default null,
  p_set_assigned_lawyer boolean default false,
  p_assigned_lawyer_id uuid default null,
  p_set_draft boolean default false,
  p_draft_text text default null,
  p_set_review_notes boolean default false,
  p_review_notes text default null,
  p_set_model_used boolean default false,
  p_model_used text default null
)
returns public.document_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_from_status text;
  v_row public.document_requests;
begin
  select status into v_from_status from public.document_requests where id = p_document_id for update;
  if v_from_status is null then
    raise exception 'document not found';
  end if;

  update public.document_requests
  set
    status = p_to_status,
    assigned_lawyer_id = case when p_set_assigned_lawyer then p_assigned_lawyer_id else assigned_lawyer_id end,
    generated_draft = case when p_set_draft then p_draft_text else generated_draft end,
    review_notes = case when p_set_review_notes then p_review_notes else review_notes end,
    model_used = case when p_set_model_used then p_model_used else model_used end,
    updated_at = now()
  where id = p_document_id
  returning * into v_row;

  insert into public.status_history (document_request_id, from_status, to_status, changed_by, note)
  values (p_document_id, v_from_status, p_to_status, p_changed_by, p_note);

  return v_row;
end;
$$;

revoke execute on function public.apply_document_transition(
  uuid, text, uuid, text, boolean, uuid, boolean, text, boolean, text, boolean, text
) from public, anon, authenticated;
grant execute on function public.apply_document_transition(
  uuid, text, uuid, text, boolean, uuid, boolean, text, boolean, text, boolean, text
) to service_role;
