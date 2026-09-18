import { useEffect, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import {
  LayoutDashboard,
  PlusCircle,
  FileText,
  ShieldCheck,
  Settings,
  ArrowLeft,
  LogOut,
  Building2,
  Briefcase,
  Radar,
} from 'lucide-react';
import { useClientAuth } from '../../shared/context/AuthContext';
import { PLAN_NAMES } from '../../shared/lib/planConstants';
import { useSidebarCollapse } from '../../shared/lib/useSidebarCollapse';
import { WP_LINKS, isFromWordpress } from '../../constants/wpLinks';

// Phase 3 fix: "Créer mon entreprise" (the incorporation service) stays.
// The locked "Veille juridique" entry was removed entirely back then — it
// was never confirmed as something to actually build. Phase 24 confirmed
// and built it for real (recurring subscription, real alerts) — it's back
// below as a fully functional item, not a locked placeholder. "Mes
// démarches" remains deliberately absent — still a known gap, not guessed.
const navItems = [
  { to: '/dashboard',              label: 'dashboard.sidebar.overview',     icon: LayoutDashboard, exact: true  },
  { to: '/dashboard/company',      label: 'dashboard.sidebar.companyIncorporation', icon: Building2, exact: false },
  { to: '/dashboard/my-company',   label: 'dashboard.sidebar.myCompany',    icon: Briefcase,       exact: false },
  { to: '/dashboard/monitoring',   label: 'dashboard.sidebar.legalMonitoring', icon: Radar,        exact: false },
  { to: '/dashboard/new',          label: 'dashboard.sidebar.newDocument',  icon: PlusCircle,      exact: false },
  { to: '/dashboard/documents',    label: 'dashboard.sidebar.myDocuments',  icon: FileText,        exact: false },
  { to: '/dashboard/verification', label: 'dashboard.sidebar.verification', icon: ShieldCheck,     exact: false },
  { to: '/dashboard/account',      label: 'dashboard.sidebar.account',      icon: Settings,        exact: false },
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
  // Read after mount (see AuthShell) — SSR has no window to detect the
  // wp referral flag, and React won't patch a mismatched href post-hydration.
  const [fromWordpress, setFromWordpress] = useState(false);
  useEffect(() => {
    setFromWordpress(isFromWordpress());
  }, []);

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
          <Link to="/dashboard" className="clt-sidebar__brand-main" onClick={onClose}>
            <img src="/juriswoo%20logo%20.jpeg" alt="JurisWoo" className="clt-sidebar__logo-img" />
            <span className="clt-sidebar__tag">{t('dashboard.sidebar.tag')}</span>
          </Link>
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
          {navItems.map(item => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="clt-sidebar__link"
                activeProps={{ className: 'clt-sidebar__link clt-sidebar__link--active' }}
                activeOptions={{ exact: item.exact }}
                onClick={onClose}
                title={collapsed ? t(item.label) : undefined}
              >
                <span className="clt-sidebar__link-icon">
                  <Icon size={17} aria-hidden="true" />
                </span>
                <span>{t(item.label)}</span>
              </Link> 
            );
          })}
        </nav>

        <div className="clt-sidebar__footer">
          {user && (
            <Link to="/dashboard/account" className="clt-sidebar__user" style={{ textDecoration: 'none' }} onClick={onClose}>
              <div className="clt-sidebar__user-avatar">{initials}</div>
              <div className="clt-sidebar__user-info">
                <span className="clt-sidebar__user-name">{user.name}</span>
                <span className="clt-sidebar__user-plan">
                  {user.plan ? `${PLAN_NAMES[user.plan]} plan` : 'Client Portal'}
                </span>
              </div>
            </Link>
          )}
          <div className="clt-sidebar__footer-links">
            {fromWordpress ? (
              <a href={WP_LINKS.home} className="clt-sidebar__back" onClick={onClose} title={t('dashboard.sidebar.backToSite')}>
                <ArrowLeft size={13} aria-hidden="true" />
                <span>{t('dashboard.sidebar.backToSite')}</span>
              </a>
            ) : (
              <Link to="/" className="clt-sidebar__back" onClick={onClose} title={t('dashboard.sidebar.backToSite')}>
                <ArrowLeft size={13} aria-hidden="true" />
                <span>{t('dashboard.sidebar.backToSite')}</span>
              </Link>
            )}
            <button className="clt-sidebar__logout" onClick={handleLogout} title={t('dashboard.sidebar.signOut')}>
              <LogOut size={13} aria-hidden="true" />
              <span>{t('dashboard.sidebar.signOut')}</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

