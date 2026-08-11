import { useRouterState } from '@tanstack/react-router';
import { useLawyerAuth } from '../context/LawyerAuthContext';

const pageTitles: Record<string, string> = {
  '/lawyer': 'Unassigned Queue',
  '/lawyer/my-cases': 'My Cases',
  '/lawyer/completed': 'Completed',
};

export function LawyerTopBar() {
  const { lawyer } = useLawyerAuth();
  const pathname = useRouterState({ select: s => s.location.pathname });

  const isReview = /^\/lawyer\/queue\/.+/.test(pathname);
  const title = isReview ? 'Document Review' : (pageTitles[pathname] ?? 'Reviewer Portal');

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
