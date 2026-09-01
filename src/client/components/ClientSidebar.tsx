import { Link, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useClientAuth } from '../../shared/context/AuthContext';
import { PLAN_NAMES } from '../../shared/lib/planConstants';
import { useSidebarCollapse } from '../../shared/lib/useSidebarCollapse';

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
  const { collapsed, toggle } = useSidebarCollapse('jw-sidebar-collapsed-client');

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
      <aside className={`clt-sidebar${open ? ' clt-sidebar--open' : ''}${collapsed ? ' clt-sidebar--collapsed' : ''}`}>
        <div className="clt-sidebar__brand">
          <div className="clt-sidebar__brand-main">
            <img src="/juriswoo%20logo%20.jpeg" alt="JurisWoo" className="adm-sidebar__logo-img" />
            <span className="clt-sidebar__tag">{t('dashboard.sidebar.tag')}</span>
          </div>
          <button
            type="button"
            className="clt-sidebar__collapse-toggle"
            onClick={toggle}
            aria-label={collapsed ? t('dashboard.sidebar.expand') : t('dashboard.sidebar.collapse')}
            title={collapsed ? t('dashboard.sidebar.expand') : t('dashboard.sidebar.collapse')}
          >
            <svg className="clt-sidebar__collapse-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M12.5 5L7.5 10L12.5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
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
