import { supabase } from '../../lib/supabaseClient';
import { extractFunctionErrorMessage } from './documentTransition';

export type IncorporationCheckoutResult = { ok: true; url: string } | { ok: false; message: string };

// Calls supabase/functions/create-incorporation-checkout — same one-time
// Stripe Checkout pattern as callCreateDocumentCheckout, for a single
// company_incorporation_requests row.
export async function callCreateIncorporationCheckout(requestId: string): Promise<IncorporationCheckoutResult> {
  const { data, error } = await supabase.functions.invoke('create-incorporation-checkout', {
    body: { requestId },
  });
  if (error) return { ok: false, message: await extractFunctionErrorMessage(error) };
  if (typeof data?.url !== 'string') return { ok: false, message: 'No checkout URL returned.' };
  return { ok: true, url: data.url };
}
