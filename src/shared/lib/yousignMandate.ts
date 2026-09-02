import { supabase } from '../../lib/supabaseClient';
import { extractFunctionErrorMessage } from './documentTransition';

export type CreateYousignRequestResult =
  | { ok: true; signatureLink: string; isSandbox: boolean }
  | { ok: false; message: string };

// Calls supabase/functions/create-yousign-request — creates a real Yousign
// (sandbox) signature request for the Mandate step and returns the
// embeddable signature_link, same invoke pattern as
// callCreateIncorporationCheckout. SES level — no phone number needed.
// `lang` is the client's current platform language (fr/en/es/ar) — the
// generated Mandate document follows it, same as documents/catalog content.
export async function callCreateYousignRequest(requestId: string, lang: string): Promise<CreateYousignRequestResult> {
  const { data, error } = await supabase.functions.invoke('create-yousign-request', {
    body: { requestId, lang },
  });
  if (error) return { ok: false, message: await extractFunctionErrorMessage(error) };
  if (typeof data?.signatureLink !== 'string') return { ok: false, message: 'No signature link returned.' };
  return { ok: true, signatureLink: data.signatureLink, isSandbox: Boolean(data.isSandbox) };
}
