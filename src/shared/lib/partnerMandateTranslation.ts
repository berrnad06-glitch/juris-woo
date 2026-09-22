import { supabase } from '../../lib/supabaseClient';
import { extractFunctionErrorMessage } from './documentTransition';

export type PartnerMandateTranslationResult = { ok: true; blob: Blob } | { ok: false; message: string };

// Calls supabase/functions/get-partner-mandate-translation — generates the
// English informational-translation download for an already (fully)
// signed Admin<->Partner Mandate. Exact same pattern as
// mandateTranslation.ts's callDownloadMandateTranslationEnglish for the
// Client Mandate: purely a display/download convenience, the signed
// record stays the French PDF at partner_mandates.signed_doc_path,
// untouched by this. Callable by an admin or by the assigned lawyer.
export async function callDownloadPartnerMandateTranslationEnglish(mandateId: string): Promise<PartnerMandateTranslationResult> {
  const { data, error } = await supabase.functions.invoke('get-partner-mandate-translation', {
    body: { mandateId },
  });
  if (error) return { ok: false, message: await extractFunctionErrorMessage(error) };
  if (!(data instanceof Blob)) return { ok: false, message: 'Unexpected response from server.' };
  return { ok: true, blob: data };
}
