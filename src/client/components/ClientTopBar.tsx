import { useRouterState } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useClientAuth } from '../context/ClientAuthContext';

const pageTitles: Record<string, string> = {
  '/dashboard':          'dashboard.documents.title',
  '/dashboard/billing':  'dashboard.billing.title',
  '/dashboard/new':      'dashboard.new.title',
};

export function ClientTopBar() {
  const { t } = useTranslation();
  const { user } = useClientAuth();
  const pathname = useRouterState({ select: s => s.location.pathname });

  const firstName = user?.name.split(' ')[0] ?? '';
  const titleKey = pageTitles[pathname] ?? 'dashboard.documents.title';

  return (
    <header className="clt-topbar">
      <div className="clt-topbar__left">
        <h1 className="clt-topbar__title">{t(titleKey)}</h1>
      </div>
      <div className="clt-topbar__right">
        <span className="clt-topbar__greeting">
          {t('dashboard.topbar.greeting')}, {firstName}
        </span>
      </div>
    </header>
  );
}
