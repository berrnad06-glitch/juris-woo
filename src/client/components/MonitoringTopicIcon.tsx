import type { ComponentType } from 'react';
import {
  Building2,
  Receipt,
  FileText,
  Users,
  FileSpreadsheet,
  Bot,
  ShieldAlert,
  Lock,
  Landmark,
  Leaf,
  HardHat,
  Activity,
  ShoppingBag,
  Globe,
  PackageCheck,
  Gavel,
  Scale,
  Sparkles,
} from 'lucide-react';
import type { MonitoringTopic } from '../../shared/lib/monitoring';

const TOPIC_ICON_MAP: Record<MonitoringTopic, ComponentType<{ size?: number | string; className?: string | undefined; 'aria-hidden'?: boolean | 'true' | 'false' }>> = {
  company_law: Building2,
  taxation: Receipt,
  contracts: FileText,
  labor_law: Users,
  e_invoicing: FileSpreadsheet,
  ai: Bot,

  gdpr: ShieldAlert,
  cybersecurity: Lock,
  financial_regulation: Landmark,
  environment: Leaf,
  urbanism_construction: HardHat,
  health_regulation: Activity,
  consumer_law: ShoppingBag,
  international_trade: Globe,
  customs: PackageCheck,
  litigation: Gavel,
  eu_law: Scale,
};


export function MonitoringTopicIcon({
  topic,
  size = 18,
  className,

}: {
  topic: MonitoringTopic;
  size?: number | string;
  className?: string;
}) {
  const Icon = TOPIC_ICON_MAP[topic] ?? Sparkles;
  return <Icon size={size} className={className} aria-hidden="true" />;
}
