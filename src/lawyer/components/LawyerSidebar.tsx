import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useLawyerAuth } from '../../shared/context/AuthContext';
import { useLawyer } from '../context/LawyerContext';
import { useSidebarCollapse } from '../../shared/lib/useSidebarCollapse';
import { WP_LINKS } from '../../constants/wpLinks';
import '../../i18n';

interface LawyerSidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export function LawyerSidebar({ isOpen, onClose }: LawyerSidebarProps) {
  const { t } = useTranslation();
  const { lawyer, logout } = useLawyerAuth();
  const { myActiveDocs } = useLawyer();
  const { collapsed, toggle } = useSidebarCollapse('jw-sidebar-collapsed-lawyer');

  const activeCount = myActiveDocs.length;

  if (!lawyer) return null;

  return (
    <>
      {isOpen && <div className="adm-nav-overlay" onClick={onClose} />}
      <aside className={`adm-sidebar lwr-sidebar${isOpen ? ' adm-sidebar--open' : ''}${collapsed ? ' adm-sidebar--collapsed' : ''}`}>
      <div className="adm-sidebar__brand">
        <div className="adm-sidebar__brand-main">
          <img src="/juriswoo%20logo%20.jpeg" alt="JurisWoo" className="adm-sidebar__logo-img" />
          <span className="adm-sidebar__tag lwr-tag">{t('lawyer.brand.title')}</span>
        </div>
        <button
          type="button"
          className="adm-sidebar__collapse-toggle"
          onClick={toggle}
          aria-label={collapsed ? t('lawyer.nav.expand') : t('lawyer.nav.collapse')}
          title={collapsed ? t('lawyer.nav.expand') : t('lawyer.nav.collapse')}
        >
          <svg className="adm-sidebar__collapse-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M12.5 5L7.5 10L12.5 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>

      <div className="adm-sidebar__section-label">{t('lawyer.nav.queue')}</div>

      <nav className="adm-sidebar__nav">
        <Link
          to="/lawyer"
          className="adm-sidebar__link"
          activeProps={{ className: 'adm-sidebar__link adm-sidebar__link--active' }}
          activeOptions={{ exact: true }}
        >
          <span className="adm-sidebar__link-icon">▤</span>
          <span className="adm-sidebar__link-label">{t('lawyer.nav.overview')}</span>
        </Link>
        <Link
          to="/lawyer/my-cases"
          className="adm-sidebar__link"
          activeProps={{ className: 'adm-sidebar__link adm-sidebar__link--active' }}
        >
          <span className="adm-sidebar__link-icon">⏳</span>
          <span className="adm-sidebar__link-label">{t('lawyer.nav.myCases')}</span>
          {activeCount > 0 && <span className="adm-sidebar__badge lwr-badge--active">{activeCount}</span>}
        </Link>
        <Link
          to="/lawyer/completed"
          className="adm-sidebar__link"
          activeProps={{ className: 'adm-sidebar__link adm-sidebar__link--active' }}
        >
          <span className="adm-sidebar__link-icon">✓</span>
          <span className="adm-sidebar__link-label">{t('lawyer.nav.completed')}</span>
        </Link>
        <Link
          to="/lawyer/incorporation-cases"
          className="adm-sidebar__link"
          activeProps={{ className: 'adm-sidebar__link adm-sidebar__link--active' }}
        >
          <span className="adm-sidebar__link-icon">🏢</span>
          <span className="adm-sidebar__link-label">{t('lawyer.nav.incorporationCases')}</span>
        </Link>
      </nav>

      <div style={{ marginTop: 'auto' }}>
      <div className="adm-sidebar__section-label">{t('lawyer.nav.myProfile')}</div>

      <div className="adm-sidebar__footer">
        <div className="adm-sidebar__user">
          <div className="adm-sidebar__user-avatar">{lawyer.avatar_initials}</div>
          <div className="adm-sidebar__user-info">
            <span className="adm-sidebar__user-name">{lawyer.name}</span>
            <span className="adm-sidebar__user-email">{lawyer.email}</span>
          </div>
        </div>
        <div className="adm-sidebar__footer-links">
          <a href={WP_LINKS.home} className="adm-sidebar__back">{t('lawyer.nav.back')}</a>
          <button className="adm-sidebar__logout" onClick={logout}>{t('lawyer.nav.signOut')}</button>
        </div>
      </div>
      </div>
    </aside>
    </>
  );
}
