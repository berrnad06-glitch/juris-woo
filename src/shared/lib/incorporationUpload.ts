import { supabase } from '../../lib/supabaseClient';

export const INCORPORATION_BUCKET = 'incorporation-documents';

export interface UploadedDocMeta {
  path: string;
  fileName: string;
  uploadedAt: string;
  // Who attached this file — 'staff' covers both admin and lawyer uploads
  // (JurisWoo-provided docs: Statuts, Attestation de parution, etc.).
  // Undefined is treated as 'client' for rows written before this field
  // existed, since every prior upload path was client-only.
  uploadedBy?: 'client' | 'staff';
}

export type UploadDocResult = { ok: true; meta: UploadedDocMeta } | { ok: false; message: string };

// Real upload (replaces the mockup's `downloadDoc()` boolean-flip
// placeholder — see AUDIT_12.md §2.2/§3.1) — stores the object at
// `{requestId}/{docIndex}/{fileName}`, matching the storage RLS policies'
// foldername lookup (see the phase-3 migration). `upsert: true` so
// re-uploading the same doc (client fixing/replacing a file, or staff
// replacing a JurisWoo-provided one) overwrites rather than erroring.
export async function uploadIncorporationDoc(
  requestId: string,
  docIndex: number,
  file: File,
  uploadedBy: 'client' | 'staff' = 'client',
): Promise<UploadDocResult> {
  const path = `${requestId}/${docIndex}/${file.name}`;
  const { error } = await supabase.storage.from(INCORPORATION_BUCKET).upload(path, file, { upsert: true });
  if (error) return { ok: false, message: error.message };
  return { ok: true, meta: { path, fileName: file.name, uploadedAt: new Date().toISOString(), uploadedBy } };
}

// Short-lived signed URL — the bucket is private, so staff/client both
// need a fresh signed link rather than a public URL to view/download.
// `download` forces Content-Disposition: attachment (same option used by
// getLawyerCredentialSignedUrl) — same signed URL otherwise serves fine
// inline (e.g. in an <iframe> preview).
export async function getIncorporationDocSignedUrl(path: string, download = false): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(INCORPORATION_BUCKET)
    .createSignedUrl(path, 3600, download ? { download: true } : undefined);
  if (error || !data) return null;
  return data.signedUrl;
}
