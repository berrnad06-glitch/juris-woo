import type { PaymentPhase } from './companyIncorporation';
import { supabase } from '../../lib/supabaseClient';
import { extractFunctionErrorMessage } from './documentTransition';

export type IncorporationCheckoutResult = { ok: true; url: string } | { ok: false; message: string };

// Calls supabase/functions/create-incorporation-checkout — same one-time
// Stripe Checkout pattern as callCreateDocumentCheckout, for a single
// company_incorporation_requests row.
export async function callCreateIncorporationCheckout(
  requestId: string,
  // Which instalment to take. The fee is split in two (client,
  // 2026-12-11); the edge function re-derives the amount and re-checks
  // that this instalment is actually due, so passing a phase here asks
  // for a payment rather than authorising one.
  phase: PaymentPhase = 'deposit',
  // Code promo saisi à l'étape Paiement (acompte seulement ; le solde
  // reprend celui retenu sur le dossier, côté serveur).
  promoCode?: string,
): Promise<IncorporationCheckoutResult> {
  const { data, error } = await supabase.functions.invoke('create-incorporation-checkout', {
    body: { requestId, phase, ...(promoCode ? { promoCode } : {}) },
  });
  if (error) return { ok: false, message: await extractFunctionErrorMessage(error) };
  if (typeof data?.url !== 'string') return { ok: false, message: 'No checkout URL returned.' };
  return { ok: true, url: data.url };
}
