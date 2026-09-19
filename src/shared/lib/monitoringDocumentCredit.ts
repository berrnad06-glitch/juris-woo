import { supabase } from '../../lib/supabaseClient';
import { extractFunctionErrorMessage } from './documentTransition';

export type RedeemMonitoringDocumentCreditResult = { ok: true } | { ok: false; message: string };

// Calls supabase/functions/redeem-monitoring-document-credit — consumes a
// client's free Legal Notice document credit (granted when their Legal
// Monitoring subscription starts) instead of routing the document through
// Stripe Checkout like every other document.
export async function callRedeemMonitoringDocumentCredit(documentId: string): Promise<RedeemMonitoringDocumentCreditResult> {
  const { error } = await supabase.functions.invoke('redeem-monitoring-document-credit', {
    body: { documentId },
  });
  if (error) return { ok: false, message: await extractFunctionErrorMessage(error) };
  return { ok: true };
}
