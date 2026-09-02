import { supabase } from '../../lib/supabaseClient';

export const INCORPORATION_BUCKET = 'incorporation-documents';

export interface UploadedDocMeta {
  path: string;
  fileName: string;
  uploadedAt: string;
}

export type UploadDocResult = { ok: true; meta: UploadedDocMeta } | { ok: false; message: string };

// Real upload (replaces the mockup's `downloadDoc()` boolean-flip
// placeholder — see AUDIT_12.md §2.2/§3.1) — stores the object at
// `{requestId}/{docIndex}/{fileName}`, matching the storage RLS policies'
// foldername lookup (see the phase-3 migration). `upsert: true` so
// re-uploading the same doc (client fixing/replacing a file) overwrites
// rather than erroring.
export async function uploadIncorporationDoc(
  requestId: string,
  docIndex: number,
  file: File,
): Promise<UploadDocResult> {
  const path = `${requestId}/${docIndex}/${file.name}`;
  const { error } = await supabase.storage.from(INCORPORATION_BUCKET).upload(path, file, { upsert: true });
  if (error) return { ok: false, message: error.message };
  return { ok: true, meta: { path, fileName: file.name, uploadedAt: new Date().toISOString() } };
}

// Short-lived signed URL — the bucket is private, so staff/client both
// need a fresh signed link rather than a public URL to view/download.
export async function getIncorporationDocSignedUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(INCORPORATION_BUCKET).createSignedUrl(path, 3600);
  if (error || !data) return null;
  return data.signedUrl;
}
