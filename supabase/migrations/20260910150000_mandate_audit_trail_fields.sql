-- Real Mandate template build: audit-trail completeness check for the
-- "Mandat JurisWoo" signature step. Verified against the requirements
-- (date/time of signature, signer identity, document version, signature
-- status, timestamp, unique document/reference ID):
--   - already present: mandate_signature_status (status),
--     mandate_signature_request_id (unique Yousign reference id, unique
--     index already in place), mandate_signed_via, updated_at.
--   - missing: an explicit signed-at moment distinct from updated_at, a
--     snapshot of who actually signed (mandate_signer_id alone is an
--     opaque Yousign id, not a readable identity — and the profile it
--     points at can change name/email later), and any notion of which
--     template version produced the signed document.
-- Additive only — the Yousign signing mechanism itself (SES, sandbox,
-- create-yousign-request / yousign-webhook flow) is unchanged; this just
-- completes the bookkeeping captured around it.
alter table public.company_incorporation_requests
  add column mandate_signed_at timestamptz,
  add column mandate_signer_name text,
  add column mandate_signer_email text,
  add column mandate_template_version text;
