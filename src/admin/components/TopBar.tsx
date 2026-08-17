import { useRouterState } from '@tanstack/react-router';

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
  const pathname = useRouterState({ select: s => s.location.pathname });

  const isDocReview = /^\/admin\/queue\/.+/.test(pathname);
  const title = isDocReview ? 'Document Review' : (pageTitles[pathname] ?? 'Admin');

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
        <span className="adm-topbar__avatar">A</span>
      </div>
    </header>
  );
}
