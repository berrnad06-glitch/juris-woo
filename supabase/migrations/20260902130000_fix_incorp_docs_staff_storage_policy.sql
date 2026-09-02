-- Fix ambiguous column reference bug: the original staff SELECT policy
-- resolved the unqualified `name` column to lawyers.name (lawyer's own
-- name) instead of storage.objects.name (the file path), because the
-- subquery's FROM clause included `lawyers l`. This made the policy
-- always false in practice. Also adds missing staff INSERT/UPDATE
-- policies (staff only had SELECT before) so assigned staff can upload,
-- not just read, per task requirement.

DROP POLICY IF EXISTS incorp_docs_staff_select_own ON storage.objects;

CREATE POLICY incorp_docs_staff_select_own ON storage.objects
FOR SELECT
USING (
  bucket_id = 'incorporation-documents' AND EXISTS (
    SELECT 1 FROM company_incorporation_requests r
    JOIN lawyers l ON l.id = r.assigned_staff_id
    WHERE r.id::text = (storage.foldername(objects.name))[1]
      AND l.auth_user_id = auth.uid()
  )
);

CREATE POLICY incorp_docs_staff_insert_own ON storage.objects
FOR INSERT
WITH CHECK (
  bucket_id = 'incorporation-documents' AND EXISTS (
    SELECT 1 FROM company_incorporation_requests r
    JOIN lawyers l ON l.id = r.assigned_staff_id
    WHERE r.id::text = (storage.foldername(objects.name))[1]
      AND l.auth_user_id = auth.uid()
  )
);

CREATE POLICY incorp_docs_staff_update_own ON storage.objects
FOR UPDATE
USING (
  bucket_id = 'incorporation-documents' AND EXISTS (
    SELECT 1 FROM company_incorporation_requests r
    JOIN lawyers l ON l.id = r.assigned_staff_id
    WHERE r.id::text = (storage.foldername(objects.name))[1]
      AND l.auth_user_id = auth.uid()
  )
)
WITH CHECK (
  bucket_id = 'incorporation-documents' AND EXISTS (
    SELECT 1 FROM company_incorporation_requests r
    JOIN lawyers l ON l.id = r.assigned_staff_id
    WHERE r.id::text = (storage.foldername(objects.name))[1]
      AND l.auth_user_id = auth.uid()
  )
);
