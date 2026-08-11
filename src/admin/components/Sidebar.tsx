import { Link } from '@tanstack/react-router';
import { useAdmin } from '../context/AdminContext';
import { useAdminAuth } from '../context/AdminAuthContext';

const navItems = [
  { to: '/admin', label: 'Dashboard', icon: '▤', exact: true },
  { to: '/admin/queue', label: 'Review Queue', icon: '⏳', exact: false },
  { to: '/admin/clients', label: 'Clients', icon: '👥', exact: false },
  { to: '/admin/lawyers', label: 'Lawyers', icon: '⚖', exact: false },
  { to: '/admin/escalations', label: 'Escalations', icon: '⚠', exact: false },
];

export function Sidebar() {
  const { documents } = useAdmin();
  const { logout } = useAdminAuth();

  const pendingCount = documents.filter(d => d.status === 'pending_review').length;
  const escalatedCount = documents.filter(d => d.status === 'escalated').length;

  const badges: Record<string, number> = {
    '/admin/queue': pendingCount,
    '/admin/escalations': escalatedCount,
  };

  return (
    <aside className="adm-sidebar">
      <div className="adm-sidebar__brand">
        <div className="adm-sidebar__logo-wrap">
          <span className="adm-sidebar__logo">JW</span>
        </div>
        <div className="adm-sidebar__brand-text">
          <span className="adm-sidebar__name">JurisWoo</span>
          <span className="adm-sidebar__tag">Admin Portal</span>
        </div>
      </div>

      <div className="adm-sidebar__section-label">Navigation</div>

      <nav className="adm-sidebar__nav">
        {navItems.map(item => (
          <Link
            key={item.to}
            to={item.to}
            className="adm-sidebar__link"
            activeProps={{ className: 'adm-sidebar__link adm-sidebar__link--active' }}
            activeOptions={{ exact: item.exact }}
          >
            <span className="adm-sidebar__link-icon">{item.icon}</span>
            <span className="adm-sidebar__link-label">{item.label}</span>
            {badges[item.to] ? (
              <span className="adm-sidebar__badge">{badges[item.to]}</span>
            ) : null}
          </Link>
        ))}
      </nav>

      <div className="adm-sidebar__footer">
        <div className="adm-sidebar__user">
          <div className="adm-sidebar__user-avatar">A</div>
          <div className="adm-sidebar__user-info">
            <span className="adm-sidebar__user-name">Admin</span>
            <span className="adm-sidebar__user-email">admin@juriswoo.com</span>
          </div>
        </div>
        <div className="adm-sidebar__footer-links">
          <Link to="/" className="adm-sidebar__back">
            ← Back to site
          </Link>
          <button className="adm-sidebar__logout" onClick={logout}>
            Sign out
          </button>
        </div>
      </div>
    </aside>
  );
}
