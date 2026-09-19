import { supabase } from '../../lib/supabaseClient';
import { extractFunctionErrorMessage } from './documentTransition';

export type MonitoringSeverity = 'high' | 'monitor' | 'info';

// Fixed, UI-defined list — enforced server-side by a check constraint on
// monitoring_subscriptions.tracked_topics (see the migration adding that
// column). Reference info only for admins; no automated matching.
export const MONITORING_TOPICS = [
  'company_law',
  'labor_law',
  'taxation',
  'contracts',
  'gdpr',
  'ai',
  'cybersecurity',
  'environment',
  'urbanism_construction',
  'financial_regulation',
  'health_regulation',
  'consumer_law',
  'international_trade',
  'customs',
  'e_invoicing',
  'litigation',
  'eu_law',
] as const;

export type MonitoringTopic = (typeof MONITORING_TOPICS)[number];

export type TopicCategoryId = 'corporate_tax' | 'tech_privacy' | 'regulation_esg' | 'trade_disputes';

export interface TopicCategoryInfo {
  id: TopicCategoryId;
  labelKey: string;
}

export const TOPIC_CATEGORIES: TopicCategoryInfo[] = [
  { id: 'corporate_tax', labelKey: 'dashboard.monitoring.categories.corporate_tax' },
  { id: 'tech_privacy', labelKey: 'dashboard.monitoring.categories.tech_privacy' },
  { id: 'regulation_esg', labelKey: 'dashboard.monitoring.categories.regulation_esg' },
  { id: 'trade_disputes', labelKey: 'dashboard.monitoring.categories.trade_disputes' },
];

export interface TopicMetadata {
  id: MonitoringTopic;
  category: TopicCategoryId;
  iconName: string;
  defaultDesc: string;
}

export const TOPIC_METADATA_MAP: Record<MonitoringTopic, TopicMetadata> = {
  company_law: {
    id: 'company_law',
    category: 'corporate_tax',
    iconName: 'Building2',
    defaultDesc: 'Corporate governance, shareholder agreements & entity structuring',
  },
  taxation: {
    id: 'taxation',
    category: 'corporate_tax',
    iconName: 'Receipt',
    defaultDesc: 'Corporate taxation, VAT, international tax treaties & incentives',
  },
  contracts: {
    id: 'contracts',
    category: 'corporate_tax',
    iconName: 'FileText',
    defaultDesc: 'Commercial contracts, SLA, liability terms & vendor agreements',
  },
  labor_law: {
    id: 'labor_law',
    category: 'corporate_tax',
    iconName: 'Users',
    defaultDesc: 'Employment law, workplace regulations & executive mobility',
  },
  e_invoicing: {
    id: 'e_invoicing',
    category: 'corporate_tax',
    iconName: 'FileSpreadsheet',
    defaultDesc: 'Mandatory B2B electronic invoicing, formats & digital reporting',
  },
  ai: {
    id: 'ai',
    category: 'tech_privacy',
    iconName: 'Bot',
    defaultDesc: 'EU AI Act, algorithmic transparency & liability compliance',
  },
  gdpr: {
    id: 'gdpr',
    category: 'tech_privacy',
    iconName: 'ShieldAlert',
    defaultDesc: 'GDPR, data subject rights, international transfers & privacy',
  },
  cybersecurity: {
    id: 'cybersecurity',
    category: 'tech_privacy',
    iconName: 'Lock',
    defaultDesc: 'NIS2 directive, cyber resilience standards & breach protocols',
  },
  financial_regulation: {
    id: 'financial_regulation',
    category: 'regulation_esg',
    iconName: 'Landmark',
    defaultDesc: 'Banking compliance, AML/CFT, cryptoassets & payment services',
  },
  environment: {
    id: 'environment',
    category: 'regulation_esg',
    iconName: 'Leaf',
    defaultDesc: 'CSRD, ESG reporting, environmental impact & sustainability',
  },
  urbanism_construction: {
    id: 'urbanism_construction',
    category: 'regulation_esg',
    iconName: 'HardHat',
    defaultDesc: 'Zoning, building permits, commercial leases & real estate law',
  },
  health_regulation: {
    id: 'health_regulation',
    category: 'regulation_esg',
    iconName: 'Activity',
    defaultDesc: 'Medical devices, healthcare compliance & pharmaceutical rules',
  },
  consumer_law: {
    id: 'consumer_law',
    category: 'regulation_esg',
    iconName: 'ShoppingBag',
    defaultDesc: 'Consumer protection, terms of service, warranties & distance selling',
  },
  international_trade: {
    id: 'international_trade',
    category: 'trade_disputes',
    iconName: 'Globe',
    defaultDesc: 'Cross-border commerce, bilateral trade treaties & market access',
  },
  customs: {
    id: 'customs',
    category: 'trade_disputes',
    iconName: 'PackageCheck',
    defaultDesc: 'Customs clearance, HS tariff classifications & trade compliance',
  },
  litigation: {
    id: 'litigation',
    category: 'trade_disputes',
    iconName: 'Gavel',
    defaultDesc: 'Commercial dispute resolution, arbitration & judicial precedents',
  },
  eu_law: {
    id: 'eu_law',
    category: 'trade_disputes',
    iconName: 'Scale',
    defaultDesc: 'European directives, single market regulations & CJEU decisions',
  },
};

export interface MonitoringSubscription {
  id: string;
  client_id: string;
  stripe_subscription_id: string | null;
  status: 'trialing' | 'active' | 'cancelled' | 'past_due';
  trial_ends_at: string | null;
  created_at: string;
  tracked_topics: MonitoringTopic[];
}

// Client can only ever write tracked_topics on their own row (RLS + the
// column-restriction trigger enforce this) — editable anytime, not just
// at signup.
export async function saveTrackedTopics(
  clientId: string,
  topics: MonitoringTopic[],
): Promise<{ ok: true } | { ok: false; message: string }> {
  const { error } = await supabase
    .from('monitoring_subscriptions')
    .update({ tracked_topics: topics })
    .eq('client_id', clientId);
  if (error) return { ok: false, message: error.message };
  return { ok: true };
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
// recurring Legal Monitoring subscription (€79/month, billed immediately;
// the incentive is 1 free Legal Notice document, not a trial period).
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
