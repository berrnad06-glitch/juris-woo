import { useRouterState } from '@tanstack/react-router';
import { useAdminAuth } from '../../shared/context/AuthContext';

const pageTitles: Record<string, string> = {
  '/admin': 'Dashboard',
  '/admin/queue': 'Review Queue',
  '/admin/clients': 'Clients',
  '/admin/escalations': 'Escalations',
  '/admin/settings': 'Settings',
};

interface TopBarProps {
  onMenuClick: () => void;
}

export function TopBar({ onMenuClick }: TopBarProps) {
  const { admin } = useAdminAuth();
  const pathname = useRouterState({ select: s => s.location.pathname });

  const isDocReview = /^\/admin\/queue\/.+/.test(pathname);
  const title = isDocReview ? 'Document Review' : (pageTitles[pathname] ?? 'Admin');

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
