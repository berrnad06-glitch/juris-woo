import { useRouterState } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useLawyerAuth } from '../context/LawyerAuthContext';
import '../../i18n';

export function LawyerTopBar() {
  const { t } = useTranslation();
  const { lawyer } = useLawyerAuth();
  const pathname = useRouterState({ select: s => s.location.pathname });

  const pageTitles: Record<string, string> = {
    '/lawyer': t('lawyer.nav.overview'),
    '/lawyer/my-cases': t('lawyer.nav.myCases'),
    '/lawyer/completed': t('lawyer.nav.completed'),
  };

  const isReview = /^\/lawyer\/queue\/.+/.test(pathname);
  const title = isReview ? t('lawyer.review.pageTitle') : (pageTitles[pathname] ?? t('lawyer.brand.title'));

  return (
    <header className="adm-topbar">
      <h1 className="adm-topbar__title">{title}</h1>
      <div className="adm-topbar__right">
        {lawyer && (
          <div className="lwr-topbar-user">
            <span className="lwr-topbar-name">{lawyer.name}</span>
            <span className="adm-topbar__avatar lwr-topbar-avatar">{lawyer.avatar_initials}</span>
          </div>
        )}
      </div>
    </header>
  );
}
