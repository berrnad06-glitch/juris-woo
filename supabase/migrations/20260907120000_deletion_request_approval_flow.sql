-- Deletion / queue-removal request+approval flow, across client, lawyer,
-- and admin portals. Once real work exists on a document or incorporation
-- case, the owner can no longer delete it outright — they request it, and
-- admin approves (executes the real delete) or rejects (clears the
-- request, item returns to normal). Admin's own direct-delete stays a
-- completely separate, always-available path (see the
-- document_requests_admin_delete_all / incorp_admin_delete_all policies
-- below) — this flow is additive, not a replacement.
alter table public.document_requests
  add column deletion_requested_at timestamptz,
  add column deletion_requested_by uuid references auth.users(id),
  add column removal_from_queue_requested_at timestamptz,
  add column removal_from_queue_requested_by uuid references auth.users(id);

alter table public.company_incorporation_requests
  add column deletion_requested_at timestamptz,
  add column deletion_requested_by uuid references auth.users(id);

-- Company incorporation had no delete path at all yet, for anyone. Mirrors
-- document_requests_client_delete_pending exactly: an unpaid case is
-- genuinely unstarted (no real work, nothing to approve), so the client
-- can remove it directly, same as an unpaid/pending_payment document.
create policy incorp_client_delete_own_unpaid
  on public.company_incorporation_requests
  for delete
  using (client_id = auth.uid() and payment_status = 'unpaid');

-- Admin's independent, always-available direct-delete power — separate
-- from (and unaffected by) the request/approval flow. Neither table had an
-- admin DELETE policy before this; every existing admin-triggered write to
-- these tables instead goes through a service-role edge function
-- (document-transition, admin's incorporation update calls), which is why
-- the new deletion-requests edge function also uses the service role for
-- its own approve/reject/admin-delete actions rather than relying on
-- these policies directly — but they stand as the real, independent RLS
-- grant admin has regardless of that function's existence.
create policy document_requests_admin_delete_all
  on public.document_requests
  for delete
  using (is_admin());

create policy incorp_admin_delete_all
  on public.company_incorporation_requests
  for delete
  using (is_admin());
