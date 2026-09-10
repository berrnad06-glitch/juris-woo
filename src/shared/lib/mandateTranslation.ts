import { supabase } from '../../lib/supabaseClient';
import { extractFunctionErrorMessage } from './documentTransition';

export type MandateTranslationResult = { ok: true; blob: Blob } | { ok: false; message: string };

// Calls supabase/functions/mandate-translation — generates the English
// informational-translation download for an already-signed Mandate.
// Purely a display/download convenience: the signed record stays the
// French PDF at mandate_signed_doc_path, untouched by this. The edge
// function returns the PDF bytes directly (Content-Type: application/pdf),
// which supabase-js's functions.invoke() surfaces as a Blob rather than
// parsing it as JSON.
export async function callDownloadMandateTranslationEnglish(requestId: string): Promise<MandateTranslationResult> {
  const { data, error } = await supabase.functions.invoke('mandate-translation', {
    body: { requestId },
  });
  if (error) return { ok: false, message: await extractFunctionErrorMessage(error) };
  if (!(data instanceof Blob)) return { ok: false, message: 'Unexpected response from server.' };
  return { ok: true, blob: data };
}
