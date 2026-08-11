import { Link, useRouterState } from '@tanstack/react-router';
import { useLawyerAuth } from '../context/LawyerAuthContext';
import { useLawyer } from '../context/LawyerContext';

export function LawyerSidebar() {
  const { lawyer, logout } = useLawyerAuth();
  const { myActiveDocs } = useLawyer();
  const pathname = useRouterState({ select: s => s.location.pathname });

  const pendingCount = myActiveDocs.filter(d => d.status === 'pending_review').length;
  const inReviewCount = myActiveDocs.filter(d => d.status === 'in_review' || d.status === 'escalated').length;

  if (!lawyer) return null;

  return (
    <aside className="adm-sidebar lwr-sidebar">
      <div className="adm-sidebar__brand">
        <div className="adm-sidebar__logo-wrap lwr-logo-wrap">
          <span className="adm-sidebar__logo">JW</span>
        </div>
        <div className="adm-sidebar__brand-text">
          <span className="adm-sidebar__name">JurisWoo</span>
          <span className="adm-sidebar__tag lwr-tag">Reviewer Portal</span>
        </div>
      </div>

      <div className="adm-sidebar__section-label">Queue</div>

      <nav className="adm-sidebar__nav">
        <Link
          to="/lawyer"
          className="adm-sidebar__link"
          activeProps={{ className: 'adm-sidebar__link adm-sidebar__link--active' }}
          activeOptions={{ exact: true }}
        >
          <span className="adm-sidebar__link-icon">📥</span>
          <span className="adm-sidebar__link-label">Unassigned</span>
          {pendingCount > 0 && <span className="adm-sidebar__badge">{pendingCount}</span>}
        </Link>
        <Link
          to="/lawyer/my-cases"
          className="adm-sidebar__link"
          activeProps={{ className: 'adm-sidebar__link adm-sidebar__link--active' }}
        >
          <span className="adm-sidebar__link-icon">⏳</span>
          <span className="adm-sidebar__link-label">My Cases</span>
          {inReviewCount > 0 && <span className="adm-sidebar__badge lwr-badge--active">{inReviewCount}</span>}
        </Link>
        <Link
          to="/lawyer/completed"
          className="adm-sidebar__link"
          activeProps={{ className: 'adm-sidebar__link adm-sidebar__link--active' }}
        >
          <span className="adm-sidebar__link-icon">✓</span>
          <span className="adm-sidebar__link-label">Completed</span>
        </Link>
      </nav>

      <div className="adm-sidebar__section-label" style={{ marginTop: 'auto' }}>My profile</div>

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
        <Link to="/" className="adm-sidebar__back">← Back to site</Link>
        <button className="adm-sidebar__logout" onClick={logout}>Sign out</button>
      </div>
    </aside>
  );
}
