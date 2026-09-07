-- document_requests_client_view (hide-document-until-delivered migration)
-- predates deletion_requested_at/_by — the client-facing documents page
-- queries this view, not the base table, so without this it could never
-- see its own pending deletion request and would keep showing the normal
-- action buttons instead of the "pending admin approval" state.
create or replace view public.document_requests_client_view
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
  d.minor_revision_used,
  d.deletion_requested_at,
  d.deletion_requested_by
from public.document_requests d
left join public.document_catalog dc on dc.id = d.catalog_id;
