import { useRouterState } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useAdminAuth } from '../../shared/context/AuthContext';
import { LanguageSwitcher } from '../../shared/components/LanguageSwitcher';
import { NotificationBell } from './NotificationBell';
import '../../i18n';

interface TopBarProps {
  onMenuClick: () => void;
}

export function TopBar({ onMenuClick }: TopBarProps) {
  const { t } = useTranslation();
  const { admin, adminId } = useAdminAuth();
  const pathname = useRouterState({ select: s => s.location.pathname });

  const pageTitles: Record<string, string> = {
    '/admin':             t('admin.nav.dashboard'),
    '/admin/queue':       t('admin.nav.queue'),
    '/admin/incorporation': t('admin.nav.incorporation'),
    '/admin/legal-monitoring': t('admin.nav.legalMonitoring'),
    '/admin/clients':     t('admin.nav.clients'),
    '/admin/lawyers':     t('admin.nav.lawyers'),
    '/admin/lawyer-applications': t('admin.nav.lawyerApplications'),
    '/admin/deletion-requests': t('admin.nav.deletionRequests'),
    '/admin/escalations': t('admin.nav.escalations'),
    '/admin/enterprise-inquiries': t('admin.nav.enterpriseInquiries'),
    '/admin/settings':    t('admin.nav.settings'),
  };

  const isDocReview = /^\/admin\/queue\/.+/.test(pathname);
  const isIncorporationCase = /^\/admin\/incorporation\/.+/.test(pathname);
  const isLawyerApplicationCase = /^\/admin\/lawyer-applications\/.+/.test(pathname);
  const title = isDocReview
    ? t('admin.nav.documentReview')
    : isIncorporationCase
      ? t('admin.nav.incorporation')
      : isLawyerApplicationCase
        ? t('admin.nav.lawyerApplications')
        : (pageTitles[pathname] ?? t('admin.brand.title'));

  const initials = admin?.name
    .split(' ')
    .map(n => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() ?? 'A';

  return (
    <header className="adm-topbar">
      <div className="adm-topbar__left">
        <button className="adm-topbar__burger" onClick={onMenuClick} aria-label="Open navigation">
          <span />
          <span />
          <span />
        </button>
        <h1 className="adm-topbar__title">{title}</h1>
      </div>
      <div className="adm-topbar__right">
        {adminId && <NotificationBell adminId={adminId} />}
        <LanguageSwitcher />
        {admin && (
          <div className="lwr-topbar-user">
            <span className="lwr-topbar-name">{admin.name}</span>
            <span className="adm-topbar__avatar">{initials}</span>
          </div>
        )}
      </div>
    </header>
  );
}
