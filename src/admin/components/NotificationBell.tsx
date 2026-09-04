import { useEffect, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Bell } from 'lucide-react';
import {
  SECTION_KEYS,
  SECTION_ROUTES,
  fetchUnreadCounts,
  markSectionViewed,
  type SectionKey,
} from '../../shared/lib/adminNotifications';

const SECTION_LABEL_KEYS: Record<SectionKey, string> = {
  review_queue: 'admin.nav.queue',
  company_incorporation: 'admin.nav.incorporation',
  legal_monitoring: 'admin.nav.legalMonitoring',
  escalations: 'admin.nav.escalations',
};

interface NotificationBellProps {
  adminId: string;
}

export function NotificationBell({ adminId }: NotificationBellProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [counts, setCounts] = useState<Record<SectionKey, number> | null>(null);

  function loadCounts() {
    void fetchUnreadCounts(adminId).then(setCounts);
  }

  // Loaded once up front (for the bell's own total badge, visible before
  // ever opening the dropdown) and again every time the dropdown opens —
  // counts can go stale between opens as new items arrive or other tabs/
  // pages mark a section viewed.
  useEffect(() => {
    loadCounts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminId]);

  const total = counts ? SECTION_KEYS.reduce((sum, key) => sum + counts[key], 0) : 0;

  function toggleOpen() {
    setOpen(v => {
      const next = !v;
      if (next) loadCounts();
      return next;
    });
  }

  function handleSectionClick(section: SectionKey) {
    setOpen(false);
    void markSectionViewed(adminId, section).then(loadCounts);
    void navigate({ to: SECTION_ROUTES[section] });
  }

  return (
    <div className="adm-notif-bell">
      <button
        type="button"
        className="adm-notif-bell__btn"
        onClick={toggleOpen}
        aria-label={t('admin.notifications.title')}
      >
        <Bell size={17} aria-hidden="true" />
        {total > 0 && <span className="adm-notif-bell__badge">{total > 99 ? '99+' : total}</span>}
      </button>

      {open && (
        <>
          <div className="adm-notif-backdrop" onClick={() => setOpen(false)} />
          <div className="adm-notif-dropdown">
            <div className="adm-notif-dropdown__header">{t('admin.notifications.title')}</div>
            {counts && total === 0 ? (
              <div className="adm-notif-dropdown__empty">{t('admin.notifications.empty')}</div>
            ) : (
              SECTION_KEYS.map(section => {
                const count = counts?.[section] ?? 0;
                return (
                  <button
                    key={section}
                    type="button"
                    className="adm-notif-dropdown__item"
                    data-unread={count > 0}
                    onClick={() => handleSectionClick(section)}
                  >
                    <span>{t(SECTION_LABEL_KEYS[section])}</span>
                    <span className="adm-notif-dropdown__count">{count}</span>
                  </button>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );
}
