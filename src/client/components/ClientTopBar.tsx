import { Link, useRouterState } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useClientAuth } from '../../shared/context/AuthContext';
import { LanguageSwitcher } from '../../shared/components/LanguageSwitcher';

const pageTitles: Record<string, string> = {
  '/dashboard':              'dashboard.sidebar.dashboard',
  '/dashboard/documents':    'dashboard.documents.title',
  '/dashboard/verification': 'dashboard.verification.pageTitle',
  '/dashboard/billing':      'dashboard.billing.title',
  '/dashboard/new':          'dashboard.new.title',
  '/dashboard/account':      'dashboard.account.title',
};

interface ClientTopBarProps {
  onMenuClick: () => void;
}

export function ClientTopBar({ onMenuClick }: ClientTopBarProps) {
  const { t } = useTranslation();
  const { user } = useClientAuth();
  const pathname = useRouterState({ select: s => s.location.pathname });

  const firstName = user?.name.split(' ')[0] ?? '';
  const titleKey = pathname.startsWith('/dashboard/verification')
    ? 'dashboard.verification.pageTitle'
    : pageTitles[pathname] ?? 'dashboard.sidebar.dashboard';
  const initials = user?.name
    .split(' ')
    .map(n => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() ?? 'U';

  return (
    <header className="clt-topbar">
      <div className="clt-topbar__left">
        <button className="clt-topbar__burger" onClick={onMenuClick} aria-label="Toggle menu">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <rect y="3" width="20" height="2" rx="1" fill="currentColor" />
            <rect y="9" width="20" height="2" rx="1" fill="currentColor" />
            <rect y="15" width="20" height="2" rx="1" fill="currentColor" />
          </svg>
        </button>
        <h1 className="clt-topbar__title">{t(titleKey)}</h1>
      </div>
      <div className="clt-topbar__right">
        <LanguageSwitcher />
        <Link to="/dashboard/account" className="clt-topbar__user-chip" style={{ textDecoration: 'none' }} title={t('dashboard.sidebar.account')}>
          <span className="clt-topbar__greeting">
            {t('dashboard.topbar.greeting')}, {firstName}
          </span>
          <span className="clt-topbar__avatar">{initials}</span>
        </Link>
      </div>
    </header>
  );
}

