-- Applied live via the Supabase MCP `apply_migration` tool and mirrored
-- here per the standing file-tracking instruction.
--
-- Real Guichet Unique upload constraints (France incorporation content
-- correction): PDF only, 10MB max per file. Enforced client-side too (see
-- validateUploadFile in companyIncorporation.ts) for immediate feedback,
-- but the bucket-level constraint here is the real guarantee — a client
-- bypassing the app's own check still can't upload a non-PDF or oversized
-- file to Supabase Storage.
update storage.buckets
set file_size_limit = 10485760, -- 10 MB
    allowed_mime_types = array['application/pdf']
where id = 'incorporation-documents';
