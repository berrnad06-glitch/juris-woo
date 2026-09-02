import { supabase } from '../../lib/supabaseClient';
import { extractFunctionErrorMessage } from './documentTransition';

export type MonitoringSeverity = 'high' | 'monitor' | 'info';

export interface MonitoringSubscription {
  id: string;
  client_id: string;
  stripe_subscription_id: string | null;
  status: 'trialing' | 'active' | 'cancelled' | 'past_due';
  trial_ends_at: string | null;
  created_at: string;
}

export interface MonitoringAlert {
  id: string;
  client_id: string;
  severity: MonitoringSeverity;
  title: string;
  description: string;
  impact: string | null;
  recommended_action: string | null;
  created_at: string;
}

export const SEVERITY_ORDER: MonitoringSeverity[] = ['high', 'monitor', 'info'];

export type BillingSessionResult = { ok: true; url: string } | { ok: false; message: string };

// Calls supabase/functions/create-monitoring-checkout-session — starts the
// recurring Legal Monitoring subscription (€79/month, 14-day trial).
export async function callCreateMonitoringCheckoutSession(): Promise<BillingSessionResult> {
  const { data, error } = await supabase.functions.invoke('create-monitoring-checkout-session', { body: {} });
  if (error) return { ok: false, message: await extractFunctionErrorMessage(error) };
  if (typeof data?.url !== 'string') return { ok: false, message: 'No checkout URL returned.' };
  return { ok: true, url: data.url };
}

export type PublishAlertResult = { ok: true; published: number } | { ok: false; message: string };

// Calls supabase/functions/publish-monitoring-alert — admin-only, inserts
// the alert row(s) and emails each targeted client.
export async function callPublishMonitoringAlert(payload: {
  clientIds: string[];
  severity: MonitoringSeverity;
  title: string;
  description: string;
  impact?: string;
  recommendedAction?: string;
}): Promise<PublishAlertResult> {
  const { data, error } = await supabase.functions.invoke('publish-monitoring-alert', { body: payload });
  if (error) return { ok: false, message: await extractFunctionErrorMessage(error) };
  return { ok: true, published: typeof data?.published === 'number' ? data.published : 0 };
}
