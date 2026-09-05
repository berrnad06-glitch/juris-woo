-- Reverses the earlier "review is optional, client sees the document
-- immediately after generation" decision: while a document sits anywhere
-- in the review pipeline (review_requested, in_review, approved), the
-- client must not be able to read its content at all — not just have the
-- Open/Download buttons hidden. The previous implementation had the
-- client's own queries (ClientContext.tsx, dashboard/documents.tsx) select
-- `generated_draft` straight off `document_requests` for every one of
-- their own rows regardless of status — RLS's
-- `document_requests_client_select_own` policy allows the whole row, so
-- the full draft text was already reaching the browser over the wire for
-- an in-review document; only the UI chose not to render a button for it.
-- That's a real data leak, not a UI nicety, so the fix has to live at the
-- data layer, not in another client-side conditional.
--
-- Postgres RLS is row-level, not column-level, and this project's
-- authenticated role is shared by every portal (client/lawyer/admin) —
-- REVOKE/GRANT at the column level would block lawyers and admins too,
-- who legitimately need `generated_draft` throughout the whole pipeline
-- (unchanged, per this phase's scope). A view is the standard fix:
-- `security_invoker = true` (Postgres 15+) means the view still runs
-- under the CALLING user's own RLS, so it stays exactly as row-restricted
-- as the base table (client_id = auth.uid()) — it just additionally nulls
-- out `generated_draft` for the three hidden statuses. Client-facing reads
-- (ClientContext.tsx, dashboard/documents.tsx) switch to this view;
-- lawyer/admin reads keep querying `document_requests` directly,
-- completely untouched, since their access was never the problem.
--
-- `professional_review_available` is exposed here as a plain boolean
-- column instead of the base table's `document_catalog!catalog_id(...)`
-- PostgREST embed — embedding requires a real FK-backed relationship on
-- the *queried* relation, which a view doesn't carry from its underlying
-- table. The two client-facing callers switch their select string to the
-- flat column; shared/lib/dbRows.ts's mapping now accepts either shape
-- (embedded, from lawyer/admin reads of the base table; flat, from this
-- view) so nothing downstream needs to fork.
create view public.document_requests_client_view
with (security_invoker = true) as
select
  d.id,
  d.client_id,
  d.assigned_lawyer_id,
  d.document_type,
  d.jurisdiction,
  d.objective,
  d.party_a_name,
  d.party_a_country,
  d.party_b_name,
  d.party_b_country,
  d.relationship_type,
  d.contract_date,
  d.duration,
  d.amount,
  d.payment_terms,
  d.language,
  d.business_context,
  d.clauses,
  d.notes,
  d.review_type,
  case
    when d.status in ('review_requested', 'in_review', 'approved') then null
    else d.generated_draft
  end as generated_draft,
  d.is_premium,
  d.status,
  d.created_at,
  d.updated_at,
  d.catalog_id,
  d.payment_status,
  d.review_requested_at,
  coalesce(dc.professional_review_available, false) as professional_review_available,
  d.price_paid_cents,
  d.stripe_payment_intent_id,
  d.delivered_at,
  d.vigilance_note,
  d.minor_revision_used
from public.document_requests d
left join public.document_catalog dc on dc.id = d.catalog_id;

grant select on public.document_requests_client_view to authenticated;
