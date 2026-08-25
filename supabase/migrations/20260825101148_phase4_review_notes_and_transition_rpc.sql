-- Phase 4: review_notes column + the atomic status-transition RPC.
-- Applied live via the Supabase MCP `apply_migration` tool
-- (version 20260825101148) and mirrored here per the standing
-- file-tracking instruction.

-- Phase 3's document_requests schema had no column for a lawyer's review
-- notes — Phase 4's updateReviewNotes action needs somewhere real to write,
-- so it's added here via a proper migration rather than bolted on silently.
alter table public.document_requests add column review_notes text;

-- ============================================================
-- apply_document_transition: the single atomic write path behind
-- the document-transition edge function. Not callable by anon/
-- authenticated — only the edge function's service-role client
-- may call it. All authorization + transition-graph validation
-- happens in the edge function *before* this is called; this
-- function's only job is to make "update the row" and "insert
-- the audit row" happen as one atomic unit.
--
-- Boolean "p_set_*" flags exist because several of the optional
-- values (draft text, review notes) are legitimately settable to
-- an empty string — NULL alone can't distinguish "leave this
-- column alone" from "set it to null/empty".
-- ============================================================
create function public.apply_document_transition(
  p_document_id uuid,
  p_to_status text,
  p_changed_by uuid,
  p_note text default null,
  p_set_assigned_lawyer boolean default false,
  p_assigned_lawyer_id uuid default null,
  p_set_draft boolean default false,
  p_draft_text text default null,
  p_set_review_notes boolean default false,
  p_review_notes text default null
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
    updated_at = now()
  where id = p_document_id
  returning * into v_row;

  insert into public.status_history (document_request_id, from_status, to_status, changed_by, note)
  values (p_document_id, v_from_status, p_to_status, p_changed_by, p_note);

  return v_row;
end;
$$;

revoke execute on function public.apply_document_transition(
  uuid, text, uuid, text, boolean, uuid, boolean, text, boolean, text
) from public;
grant execute on function public.apply_document_transition(
  uuid, text, uuid, text, boolean, uuid, boolean, text, boolean, text
) to service_role;
