import { supabase } from '../../lib/supabaseClient';
import { extractFunctionErrorMessage } from './documentTransition';

export type SelfServePlan = 'essential' | 'business' | 'premium';

export type BillingSessionResult = { ok: true; url: string } | { ok: false; message: string };

// Calls supabase/functions/create-checkout-session — Phase 9's Stripe
// Checkout entry point. Enterprise is rejected server-side (not just
// excluded from this type) so a direct call can't bypass the business
// rule either.
export async function callCreateCheckoutSession(plan: SelfServePlan): Promise<BillingSessionResult> {
  const { data, error } = await supabase.functions.invoke('create-checkout-session', {
    body: { plan },
  });
  if (error) return { ok: false, message: await extractFunctionErrorMessage(error) };
  if (typeof data?.url !== 'string') return { ok: false, message: 'No checkout URL returned.' };
  return { ok: true, url: data.url };
}

// Calls supabase/functions/create-billing-portal-session — hands off to
// Stripe's own Billing Portal UI for managing/canceling a subscription,
// rather than reimplementing that locally.
export async function callCreateBillingPortalSession(): Promise<BillingSessionResult> {
  const { data, error } = await supabase.functions.invoke('create-billing-portal-session', {
    body: {},
  });
  if (error) return { ok: false, message: await extractFunctionErrorMessage(error) };
  if (typeof data?.url !== 'string') return { ok: false, message: 'No billing portal URL returned.' };
  return { ok: true, url: data.url };
}
