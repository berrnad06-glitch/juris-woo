import { supabase } from '../../lib/supabaseClient';

// Admin notification bell (see admin_section_views migration) — a simple
// per-admin "last viewed" timestamp per section, not a per-item read/unread
// feed. Each section's unread count is just "how many relevant rows were
// created after I last looked here."
export const SECTION_KEYS = ['review_queue', 'company_incorporation', 'legal_monitoring', 'escalations'] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];

export const SECTION_ROUTES: Record<SectionKey, string> = {
  review_queue: '/admin/queue',
  company_incorporation: '/admin/incorporation',
  legal_monitoring: '/admin/legal-monitoring',
  escalations: '/admin/escalations',
};

// A never-visited section must count every existing item as unread, not
// show zero — an epoch timestamp makes "created_at > since" true for
// every real row without a separate branch in the count queries.
const EPOCH = '1970-01-01T00:00:00.000Z';

async function countForSection(section: SectionKey, since: string): Promise<number> {
  switch (section) {
    case 'review_queue': {
      const { count } = await supabase
        .from('document_requests')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'submitted')
        .gt('created_at', since);
      return count ?? 0;
    }
    case 'company_incorporation': {
      const { count } = await supabase
        .from('company_incorporation_requests')
        .select('id', { count: 'exact', head: true })
        .gt('created_at', since);
      return count ?? 0;
    }
    case 'legal_monitoring': {
      const { count } = await supabase
        .from('monitoring_subscriptions')
        .select('id', { count: 'exact', head: true })
        .gt('created_at', since);
      return count ?? 0;
    }
    case 'escalations': {
      // Escalation is a status a document *moves into*, sometimes long
      // after it was created — status_history.created_at (when the
      // transition to 'escalated' actually happened) is what "new" means
      // here, not the underlying document's own created_at.
      const { count } = await supabase
        .from('status_history')
        .select('id', { count: 'exact', head: true })
        .eq('to_status', 'escalated')
        .gt('created_at', since);
      return count ?? 0;
    }
    default:
      return 0;
  }
}

export async function fetchUnreadCounts(adminId: string): Promise<Record<SectionKey, number>> {
  const { data } = await supabase
    .from('admin_section_views')
    .select('section, last_viewed_at')
    .eq('admin_id', adminId);
  const lastViewedBySection = new Map<string, string>(
    (data ?? []).map(row => [row.section as string, row.last_viewed_at as string]),
  );

  const entries = await Promise.all(
    SECTION_KEYS.map(async section => {
      const since = lastViewedBySection.get(section) ?? EPOCH;
      const count = await countForSection(section, since);
      return [section, count] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<SectionKey, number>;
}

export async function markSectionViewed(adminId: string, section: SectionKey): Promise<void> {
  await supabase
    .from('admin_section_views')
    .upsert({ admin_id: adminId, section, last_viewed_at: new Date().toISOString() }, { onConflict: 'admin_id,section' });
}
