-- Phase 19: capture the client's actual "what would you like changed"
-- text when requesting a minor revision, so the lawyer sees a specific,
-- narrow ask instead of a document that looks identical to a fresh
-- review request. Never cleared once set — same lifetime as
-- minor_revision_used (one-time revision per document), so its presence
-- alone is a stable signal for "this document is/was a revision request",
-- not something that needs a separate "is this current" check.
alter table public.document_requests
  add column minor_revision_note text;

-- apply_document_transition, extended with p_set_minor_revision_note/
-- p_minor_revision_note. Same overload gotcha as every prior extension of
-- this function: adding trailing default params creates a NEW 19-arg
-- overload rather than replacing the 17-arg one, so the old overload is
-- dropped explicitly below and grants re-issued for the new signature.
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
  p_model_used text default null,
  p_set_lawyer_payout boolean default false,
  p_lawyer_payout_status text default null,
  p_set_vigilance_note boolean default false,
  p_vigilance_note text default null,
  p_mark_minor_revision_used boolean default false,
  p_set_minor_revision_note boolean default false,
  p_minor_revision_note text default null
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
    lawyer_payout_status = case when p_set_lawyer_payout then p_lawyer_payout_status else lawyer_payout_status end,
    lawyer_payout_at = case when p_set_lawyer_payout then now() else lawyer_payout_at end,
    vigilance_note = case when p_set_vigilance_note then p_vigilance_note else vigilance_note end,
    minor_revision_used = case when p_mark_minor_revision_used then true else minor_revision_used end,
    minor_revision_note = case when p_set_minor_revision_note then p_minor_revision_note else minor_revision_note end,
    delivered_at = case when p_to_status = 'delivered' then now() else delivered_at end,
    updated_at = now()
  where id = p_document_id
  returning * into v_row;

  insert into public.status_history (document_request_id, from_status, to_status, changed_by, note)
  values (p_document_id, v_from_status, p_to_status, p_changed_by, p_note);

  return v_row;
end;
$$;

revoke execute on function public.apply_document_transition(
  uuid, text, uuid, text, boolean, uuid, boolean, text, boolean, text, boolean, text, boolean, text, boolean, text, boolean, boolean, text
) from public, anon, authenticated;
grant execute on function public.apply_document_transition(
  uuid, text, uuid, text, boolean, uuid, boolean, text, boolean, text, boolean, text, boolean, text, boolean, text, boolean, boolean, text
) to service_role;

drop function public.apply_document_transition(
  uuid, text, uuid, text, boolean, uuid, boolean, text, boolean, text, boolean, text, boolean, text, boolean, text, boolean
);
