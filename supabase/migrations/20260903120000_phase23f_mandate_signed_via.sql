-- Fix round 4 (Yousign error display + dev bypass): distinguishes a real
-- Yousign signature from the dev-only testing bypass so the two can never
-- be confused later. NULL means "not signed yet" (unsigned/pending rows).
ALTER TABLE company_incorporation_requests
  ADD COLUMN mandate_signed_via text
    CHECK (mandate_signed_via IS NULL OR mandate_signed_via IN ('yousign', 'dev_bypass'));
