import { Link, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useClientAuth } from '../../shared/context/AuthContext';
import { PLAN_NAMES } from '../../shared/lib/planConstants';

const navItems = [
  { to: '/dashboard',              label: 'dashboard.sidebar.dashboard',    icon: '◼', exact: true  },
  { to: '/dashboard/new',          label: 'dashboard.sidebar.newDocument',  icon: '✦', exact: false },
  { to: '/dashboard/documents',    label: 'dashboard.sidebar.myDocuments',  icon: '📄', exact: false },
  { to: '/dashboard/verification', label: 'dashboard.sidebar.verification', icon: '✓', exact: false },
  { to: '/dashboard/account',      label: 'dashboard.sidebar.account',      icon: '⚙', exact: false },
];

interface ClientSidebarProps {
  open: boolean;
  onClose: () => void;
}

export function ClientSidebar({ open, onClose }: ClientSidebarProps) {
  const { t } = useTranslation();
  const { user, logout } = useClientAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    onClose();
    void navigate({ to: '/login' });
  }

  const initials = user?.name
    .split(' ')
    .map(n => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() ?? 'U';

  return (
    <>
      {open && <div className="clt-sidebar-overlay" onClick={onClose} />}
      <aside className={`clt-sidebar${open ? ' clt-sidebar--open' : ''}`}>
        <div className="clt-sidebar__brand">
          <img src="/juriswoo%20logo%20.jpeg" alt="JurisWoo" className="adm-sidebar__logo-img" />
          <span className="clt-sidebar__tag">{t('dashboard.sidebar.tag')}</span>
        </div>

        <div className="clt-sidebar__section-label">Menu</div>

        <nav className="clt-sidebar__nav">
          {navItems.map(item => (
            <Link
              key={item.to}
              to={item.to}
              className="clt-sidebar__link"
              activeProps={{ className: 'clt-sidebar__link clt-sidebar__link--active' }}
              activeOptions={{ exact: item.exact }}
              onClick={onClose}
            >
              <span className="clt-sidebar__link-icon">{item.icon}</span>
              <span>{t(item.label)}</span>
            </Link>
          ))}
        </nav>

        <div className="clt-sidebar__footer">
          {user && (
            <div className="clt-sidebar__user">
              <div className="clt-sidebar__user-avatar">{initials}</div>
              <div className="clt-sidebar__user-info">
                <span className="clt-sidebar__user-name">{user.name}</span>
                <span className="clt-sidebar__user-plan">
                  {user.plan ? `${PLAN_NAMES[user.plan]} plan` : 'No active plan'}
                </span>
              </div>
            </div>
          )}
          <div className="clt-sidebar__footer-links">
            <Link to="/" className="clt-sidebar__back" onClick={onClose}>
              {t('dashboard.sidebar.backToSite')}
            </Link>
            <button className="clt-sidebar__logout" onClick={handleLogout}>
              {t('dashboard.sidebar.signOut')}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
