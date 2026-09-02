-- Real Yousign integration for the "Mandat JurisWoo" step's client signature.
-- This is a separate artifact from the doc checklist's indexed uploaded_docs
-- (which tracks the *Documents* step's own "Mandat de formalités" upload) —
-- tracked with dedicated columns since the webhook needs an indexed lookup
-- from a Yousign signature_request id back to the owning row.
ALTER TABLE company_incorporation_requests
  ADD COLUMN mandate_signature_status text NOT NULL DEFAULT 'unsigned'
    CHECK (mandate_signature_status IN ('unsigned', 'pending', 'signed')),
  ADD COLUMN mandate_signature_request_id text,
  ADD COLUMN mandate_signer_id text,
  ADD COLUMN mandate_signed_doc_path text;

CREATE UNIQUE INDEX incorp_mandate_signature_request_id_idx
  ON company_incorporation_requests (mandate_signature_request_id)
  WHERE mandate_signature_request_id IS NOT NULL;
