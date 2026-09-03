-- ============================================================
-- Migration: Allow clients to delete unpaid pending documents
-- ============================================================
-- Clients can abandon or create multiple draft requests waiting for
-- checkout. This policy allows clients to delete their own document_requests
-- rows strictly while status = 'pending_payment'.
-- Once payment occurs (status transitions to paid/generating/etc.),
-- this policy no longer matches, preventing deletion of paid or active work.

create policy "document_requests_client_delete_pending"
  on public.document_requests for delete
  using (client_id = auth.uid() and status = 'pending_payment');
