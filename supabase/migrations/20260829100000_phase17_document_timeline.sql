-- Phase 17: rich 5-stage client timeline + named-lawyer display,
-- vigilance note, and 7-day minor-revision window. Applied live via the
-- Supabase MCP `apply_migration` tool and mirrored here per the standing
-- file-tracking instruction.

-- ============================================================
-- document_requests: additive columns only.
-- ============================================================
alter table public.document_requests
  add column delivered_at timestamptz,
  add column vigilance_note text,
  add column minor_revision_used boolean not null default false;

-- Backfill delivered_at for documents already delivered before this
-- migration, from status_history's own 'delivered' transition row —
-- status_history is the real source of truth for "when did this
-- change," so this is exact, not approximated.
update public.document_requests dr
set delivered_at = sh.created_at
from public.status_history sh
where sh.document_request_id = dr.id
  and sh.to_status = 'delivered'
  and dr.status = 'delivered'
  and dr.delivered_at is null;

-- ============================================================
-- status_history: clients had no select policy at all — the timeline
-- needs each stage's real timestamp (payment confirmed, generated,
-- assigned, delivered), which only exists in this table.
-- ============================================================
create policy "status_history_client_select_own"
  on public.status_history for select
  using (
    document_request_id in (
      select id from public.document_requests where client_id = auth.uid()
    )
  );

-- ============================================================
-- lawyers: clients had no select policy at all. Scoped narrowly — a
-- client can only see the lawyer row(s) actually assigned to one of
-- their own documents, never the full roster.
-- ============================================================
create policy "lawyers_select_by_assigned_client"
  on public.lawyers for select
  using (
    exists (
      select 1 from public.document_requests dr
      where dr.assigned_lawyer_id = lawyers.id
        and dr.client_id = auth.uid()
    )
  );

-- ============================================================
-- apply_document_transition, extended with p_set_vigilance_note/
-- p_vigilance_note (lawyer's risk-flagging note, separate from
-- review_notes which stays internal-only) and
-- p_mark_minor_revision_used (one-time flag, never reset — once a
-- client's single minor revision is consumed it stays consumed even
-- through a later redelivery). delivered_at needs no new param: it's
-- derived directly from p_to_status = 'delivered', set every time a
-- document reaches that status (including a second time, after a
-- minor-revision cycle — the 7-day window is measured from the most
-- recent delivery, not the first).
--
-- Same overload gotcha as every prior extension of this function:
-- adding trailing default params creates a NEW 17-arg overload rather
-- than replacing the 14-arg one, so the old overload is dropped
-- explicitly below and grants re-issued for the new signature.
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
  p_lawyer_payout_status text default null,
  p_set_vigilance_note boolean default false,
  p_vigilance_note text default null,
  p_mark_minor_revision_used boolean default false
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
  uuid, text, uuid, text, boolean, uuid, boolean, text, boolean, text, boolean, text, boolean, text, boolean, text, boolean
) from public, anon, authenticated;
grant execute on function public.apply_document_transition(
  uuid, text, uuid, text, boolean, uuid, boolean, text, boolean, text, boolean, text, boolean, text, boolean, text, boolean
) to service_role;

drop function public.apply_document_transition(
  uuid, text, uuid, text, boolean, uuid, boolean, text, boolean, text, boolean, text, boolean, text
);
