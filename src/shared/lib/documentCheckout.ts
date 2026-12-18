import { supabase } from '../../lib/supabaseClient';
import { extractFunctionErrorMessage } from './documentTransition';

export type DocumentCheckoutResult = { ok: true; url: string } | { ok: false; message: string };

// Calls supabase/functions/create-document-checkout — R2's one-time
// Stripe Checkout entry point for a single document_requests row. Used
// both right after the wizard's submit-insert and to resume/retry
// checkout for a document still sitting at status 'pending_payment'
// (e.g. the client abandoned the first Checkout session).
export async function callCreateDocumentCheckout(
  documentId: string,
  promoCode?: string,
  residesInFrance?: boolean,
): Promise<DocumentCheckoutResult> {
  const { data, error } = await supabase.functions.invoke('create-document-checkout', {
    body: { documentId, ...(promoCode ? { promoCode } : {}), ...(residesInFrance !== undefined ? { residesInFrance } : {}) },
  });
  if (error) return { ok: false, message: await extractFunctionErrorMessage(error) };
  if (typeof data?.url !== 'string') return { ok: false, message: 'No checkout URL returned.' };
  return { ok: true, url: data.url };
}
