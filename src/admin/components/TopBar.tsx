import { useRouterState } from '@tanstack/react-router';

const pageTitles: Record<string, string> = {
  '/admin': 'Dashboard',
  '/admin/queue': 'Review Queue',
  '/admin/clients': 'Clients',
  '/admin/escalations': 'Escalations',
};

export function TopBar() {
  const pathname = useRouterState({ select: s => s.location.pathname });

  // Match /admin/queue/req_xxx → "Document Review"
  const isDocReview = /^\/admin\/queue\/.+/.test(pathname);
  const title = isDocReview ? 'Document Review' : (pageTitles[pathname] ?? 'Admin');

  return (
    <header className="adm-topbar">
      <h1 className="adm-topbar__title">{title}</h1>
      <div className="adm-topbar__right">
        <span className="adm-topbar__avatar">A</span>
      </div>
    </header>
  );
}
