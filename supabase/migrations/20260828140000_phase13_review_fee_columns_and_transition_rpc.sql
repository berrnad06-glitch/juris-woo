-- Phase R3: Review Request -> Lawyer Price -> Client Accept (Paid) / Decline.
-- Applied live via the Supabase MCP `apply_migration` tool and mirrored
-- here per the standing file-tracking instruction.
--
-- review_fee_cents, review_requested_at, review_decision, review_decision_at
-- already exist from R1. This migration adds the review PAYMENT's own
-- audit trail (kept separate from document generation's price_paid_cents/
-- stripe_payment_intent_id) plus lawyer payout tracking.

alter table public.document_requests
  add column review_fee_paid_cents int,
  add column review_fee_stripe_session_id text,
  add column lawyer_payout_status text not null default 'unpaid' check (lawyer_payout_status in ('unpaid', 'paid')),
  add column lawyer_payout_at timestamptz;

-- ============================================================
-- apply_document_transition, extended with p_set_lawyer_payout/
-- p_lawyer_payout_status for the new `markPayout` admin action, which is
-- NOT a real status transition (p_to_status is passed back unchanged by
-- the caller) — this still routes through the same generic update-plus-
-- history-log mechanism so the payout action is audited in
-- status_history like every other document_requests write.
--
-- Same `create or replace` overload gotcha as Phase 5's own migration:
-- adding trailing default params creates a NEW 14-arg overload rather
-- than replacing the 12-arg one, so the old overload is dropped
-- explicitly below and grants are re-issued for the new signature.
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
  p_model_used text default null,
  p_set_lawyer_payout boolean default false,
  p_lawyer_payout_status text default null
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
    updated_at = now()
  where id = p_document_id
  returning * into v_row;

  insert into public.status_history (document_request_id, from_status, to_status, changed_by, note)
  values (p_document_id, v_from_status, p_to_status, p_changed_by, p_note);

  return v_row;
end;
$$;

revoke execute on function public.apply_document_transition(
  uuid, text, uuid, text, boolean, uuid, boolean, text, boolean, text, boolean, text, boolean, text
) from public, anon, authenticated;
grant execute on function public.apply_document_transition(
  uuid, text, uuid, text, boolean, uuid, boolean, text, boolean, text, boolean, text, boolean, text
) to service_role;

drop function public.apply_document_transition(
  uuid, text, uuid, text, boolean, uuid, boolean, text, boolean, text, boolean, text
);
