import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useAdmin } from '../context/AdminContext';
import { useAdminAuth } from '../../shared/context/AuthContext';
import { useSidebarCollapse } from '../../shared/lib/useSidebarCollapse';
import { WP_LINKS } from '../../constants/wpLinks';
import '../../i18n';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export function Sidebar({ isOpen, onClose }: SidebarProps) {
  const { t } = useTranslation();
  const { documents } = useAdmin();
  const { logout } = useAdminAuth();
  const { collapsed, toggle } = useSidebarCollapse('jw-sidebar-collapsed-admin');

  const navItems = [
    { to: '/admin', label: t('admin.nav.dashboard'), icon: '▤', exact: true },
    { to: '/admin/queue', label: t('admin.nav.queue'), icon: '⏳', exact: false },
    { to: '/admin/incorporation', label: t('admin.nav.incorporation'), icon: '🏢', exact: false },
    { to: '/admin/mandates', label: t('admin.nav.mandates'), icon: '✍', exact: false },
    { to: '/admin/legal-monitoring', label: t('admin.nav.legalMonitoring'), icon: '📡', exact: false },
    { to: '/admin/client-messages', label: t('admin.nav.clientMessages', 'Messages clients'), icon: '✉', exact: false },
    { to: '/admin/clients', label: t('admin.nav.clients'), icon: '👥', exact: false },
    { to: '/admin/lawyers', label: t('admin.nav.lawyers'), icon: '⚖', exact: false },
    { to: '/admin/lawyer-applications', label: t('admin.nav.lawyerApplications'), icon: '📝', exact: false },
    { to: '/admin/deletion-requests', label: t('admin.nav.deletionRequests'), icon: '🗑', exact: false },
    { to: '/admin/escalations', label: t('admin.nav.escalations'), icon: '⚠', exact: false },
    { to: '/admin/enterprise-inquiries', label: t('admin.nav.enterpriseInquiries'), icon: '🏢', exact: false },
    { to: '/admin/settings', label: t('admin.nav.settings'), icon: '⚙', exact: false },
  ];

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

      <aside className={`adm-sidebar${isOpen ? ' adm-sidebar--open' : ''}${collapsed ? ' adm-sidebar--collapsed' : ''}`}>
        <div className="adm-sidebar__brand">
          <div className="adm-sidebar__brand-main">
            <img src="/juriswoo%20logo%20.jpeg" alt="JurisWoo" className="adm-sidebar__logo-img" />
            <span className="adm-sidebar__tag">{t('admin.nav.tag')}</span>
          </div>
          <button
            type="button"
            className="adm-sidebar__collapse-toggle"
            onClick={toggle}
            aria-label={collapsed ? t('admin.nav.expand') : t('admin.nav.collapse')}
            title={collapsed ? t('admin.nav.expand') : t('admin.nav.collapse')}
          >
            <svg className="adm-sidebar__collapse-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M12.5 5L7.5 10L12.5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>

        <div className="adm-sidebar__section-label">{t('admin.nav.sectionLabel')}</div>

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
            <a href={WP_LINKS.home} className="adm-sidebar__back">
              ← {t('admin.nav.back')}
            </a>
            <button className="adm-sidebar__logout" onClick={logout}>
              {t('admin.nav.signOut')}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
