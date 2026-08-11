import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useLawyerAuth } from '../context/LawyerAuthContext';
import { useLawyer } from '../context/LawyerContext';
import '../../i18n';

export function LawyerSidebar() {
  const { t } = useTranslation();
  const { lawyer, logout } = useLawyerAuth();
  const { myActiveDocs } = useLawyer();

  const activeCount = myActiveDocs.length;

  if (!lawyer) return null;

  return (
    <aside className="adm-sidebar lwr-sidebar">
      <div className="adm-sidebar__brand">
        <div className="adm-sidebar__logo-wrap lwr-logo-wrap">
          <span className="adm-sidebar__logo">JW</span>
        </div>
        <div className="adm-sidebar__brand-text">
          <span className="adm-sidebar__name">JurisWoo</span>
          <span className="adm-sidebar__tag lwr-tag">{t('lawyer.brand.title')}</span>
        </div>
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

      <div className="adm-sidebar__section-label" style={{ marginTop: 'auto' }}>{t('lawyer.nav.myProfile')}</div>

      <div className="lwr-profile-card">
        <div className="lwr-profile-avatar">{lawyer.avatar_initials}</div>
        <div className="lwr-profile-info">
          <strong>{lawyer.name}</strong>
          <span className="adm-muted">{lawyer.email}</span>
        </div>
      </div>

      <div className="lwr-profile-meta">
        <div className="lwr-profile-chips">
          {lawyer.specialization.map(s => (
            <span key={s} className="lwr-chip">{s}</span>
          ))}
        </div>
        <div className="lwr-profile-langs">
          {lawyer.jurisdictions.slice(0, 4).join(' · ')}
        </div>
        <div className="lwr-profile-langs">
          {lawyer.languages.join(' · ')}
        </div>
      </div>

      <div className="adm-sidebar__footer-links" style={{ marginTop: 12 }}>
        <Link to="/" className="adm-sidebar__back">{t('lawyer.nav.back')}</Link>
        <button className="adm-sidebar__logout" onClick={logout}>{t('lawyer.nav.signOut')}</button>
      </div>
    </aside>
  );
}
