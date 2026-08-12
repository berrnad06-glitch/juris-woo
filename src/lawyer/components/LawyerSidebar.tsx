import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useLawyerAuth } from '../../shared/context/AuthContext';
import { useLawyer } from '../context/LawyerContext';
import '../../i18n';

interface LawyerSidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export function LawyerSidebar({ isOpen, onClose }: LawyerSidebarProps) {
  const { t } = useTranslation();
  const { lawyer, logout } = useLawyerAuth();
  const { myActiveDocs } = useLawyer();

  const activeCount = myActiveDocs.length;

  if (!lawyer) return null;

  return (
    <>
      {isOpen && <div className="adm-nav-overlay" onClick={onClose} />}
      <aside className={`adm-sidebar lwr-sidebar${isOpen ? ' adm-sidebar--open' : ''}`}>
      <div className="adm-sidebar__brand">
        <img src="/juriswoo%20logo%20.jpeg" alt="JurisWoo" className="adm-sidebar__logo-img" />
        <span className="adm-sidebar__tag lwr-tag">{t('lawyer.brand.title')}</span>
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
          <Link to="/" className="adm-sidebar__back">{t('lawyer.nav.back')}</Link>
          <button className="adm-sidebar__logout" onClick={logout}>{t('lawyer.nav.signOut')}</button>
        </div>
      </div>
      </div>
    </aside>
    </>
  );
}
