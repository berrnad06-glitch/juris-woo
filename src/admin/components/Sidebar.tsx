import { Link } from '@tanstack/react-router';
import { useAdmin } from '../context/AdminContext';
import { useAdminAuth } from '../../shared/context/AuthContext';

const navItems = [
  { to: '/admin', label: 'Dashboard', icon: '▤', exact: true },
  { to: '/admin/queue', label: 'Review Queue', icon: '⏳', exact: false },
  { to: '/admin/clients', label: 'Clients', icon: '👥', exact: false },
  { to: '/admin/lawyers', label: 'Lawyers', icon: '⚖', exact: false },
  { to: '/admin/escalations', label: 'Escalations', icon: '⚠', exact: false },
  { to: '/admin/enterprise-inquiries', label: 'Enterprise Inquiries', icon: '🏢', exact: false },
  { to: '/admin/plans', label: 'Plans', icon: '💳', exact: false },
  { to: '/admin/settings', label: 'Settings', icon: '⚙', exact: false },
];

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export function Sidebar({ isOpen, onClose }: SidebarProps) {
  const { documents } = useAdmin();
  const { logout } = useAdminAuth();

  const pendingCount = documents.filter(d => d.status === 'pending_review').length;
  const escalatedCount = documents.filter(d => d.status === 'escalated').length;

  const badges: Record<string, number> = {
    '/admin/queue': pendingCount,
    '/admin/escalations': escalatedCount,
  };

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && <div className="adm-nav-overlay" onClick={onClose} />}

      <aside className={`adm-sidebar${isOpen ? ' adm-sidebar--open' : ''}`}>
        <div className="adm-sidebar__brand">
          <img src="/juriswoo%20logo%20.jpeg" alt="JurisWoo" className="adm-sidebar__logo-img" />
          <span className="adm-sidebar__tag">Admin Portal</span>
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
    </>
  );
}
