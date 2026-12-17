import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../shared/context/AuthContext';
import { AuthShell } from '../../components/auth/AuthShell';
import { JURISDICTIONS } from '../../constants/wizardOptions';
import {
  fetchOwnApplication,
  submitApplication,
  type LawyerApplication,
} from '../../shared/lib/lawyerApplication';
import { supabase } from '../../lib/supabaseClient';

// Rendered by routes/lawyer.tsx's LawyerGate in place of the whole portal
// whenever there's a real session with sessionRole === 'lawyer' but no
// active `lawyers` row yet (self-registered, not yet approved) — same
// architectural slot as LawyerSetPasswordScreen, just for a different
// pre-portal-access state. Three states in one component rather than
// separate routes, since they're really one screen reacting to whichever
// lawyer_applications row (or lack of one) the session's owner has:
//   1. no application row yet -> filed automatically from the details given
//      at sign-up (bar number + jurisdictions); a short form only if missing
//   2. status === 'pending'   -> "under review" message
//   3. status === 'rejected'  -> rejection message
// (status === 'approved' shouldn't reach here at all — that means a real
// `lawyers` row exists, so LawyerGate's normal isAuthed path takes over —
// kept as a defensive fallback only.)
export function LawyerApplicationGate({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const { logout } = useAuth();
  const [loading, setLoading] = useState(true);
  const [application, setApplication] = useState<LawyerApplication | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchOwnApplication(userId).then(app => {
      if (cancelled) return;
      setApplication(app);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (loading) return null;

  if (application?.status === 'pending') {
    return (
      <StatusScreen
        title={t('lawyer.application.pendingTitle')}
        body={t('lawyer.application.pendingBody')}
        onSignOut={logout}
      />
    );
  }

  if (application?.status === 'rejected') {
    return (
      <StatusScreen
        title={t('lawyer.application.rejectedTitle')}
        body={t('lawyer.application.rejectedBody')}
        onSignOut={logout}
      />
    );
  }

  if (application?.status === 'approved') {
    // Defensive only — see comment above, shouldn't be reachable in
    // practice since an approved application always has an active
    // `lawyers` row by then.
    return (
      <StatusScreen
        title={t('lawyer.application.approvedTitle')}
        body={t('lawyer.application.approvedBody')}
        onSignOut={logout}
      />
    );
  }

  return <ApplicationForm userId={userId} onSubmitted={setApplication} onSignOut={logout} />;
}

function StatusScreen({ title, body, onSignOut }: { title: string; body: string; onSignOut: () => void }) {
  const { t } = useTranslation();
  return (
    <AuthShell>
      <div className="jw-auth-card__header">
        <h1 className="jw-auth-title">{title}</h1>
        <p className="jw-auth-sub">{body}</p>
      </div>
      <button className="jw-btn jw-btn-outline jw-btn-full" style={{ marginTop: 16 }} onClick={onSignOut}>
        {t('lawyer.application.signOut')}
      </button>
    </AuthShell>
  );
}

function ApplicationForm({
  userId,
  onSubmitted,
  onSignOut,
}: {
  userId: string;
  onSubmitted: (app: LawyerApplication) => void;
  onSignOut: () => void;
}) {
  const { t } = useTranslation();
  const [fullName, setFullName] = useState('');
  const [barRegistrationNumber, setBarRegistrationNumber] = useState('');
  const [jurisdictions, setJurisdictions] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  // True while we try to file the application straight from the details
  // given at sign-up (apply-lawyer.tsx stores them in user_metadata) —
  // the form below only shows if those details are missing, e.g. for an
  // account created before this change.
  const [autoSubmitting, setAutoSubmitting] = useState(true);
  const autoTried = useRef(false);

  async function send(fields: { fullName: string; barRegistrationNumber: string; jurisdictions: string[] }) {
    const result = await submitApplication(userId, { ...fields, specializations: '' });
    if (!result.ok) return result.message;
    onSubmitted({
      id: result.applicationId,
      auth_user_id: userId,
      full_name: fields.fullName.trim(),
      bar_registration_number: fields.barRegistrationNumber.trim() || null,
      specializations: null,
      jurisdictions: fields.jurisdictions,
      status: 'pending',
      reviewed_by: null,
      reviewed_at: null,
      created_at: new Date().toISOString(),
    });
    return null;
  }

  useEffect(() => {
    if (autoTried.current) return;
    autoTried.current = true;
    void (async () => {
      const { data } = await supabase.auth.getSession();
      const meta = data.session?.user.user_metadata ?? {};
      const name = typeof meta['name'] === 'string' ? meta['name'] : '';
      const bar = typeof meta['bar_registration_number'] === 'string' ? meta['bar_registration_number'] : '';
      const juris = Array.isArray(meta['jurisdictions'])
        ? (meta['jurisdictions'] as unknown[]).filter((j): j is string => typeof j === 'string')
        : [];
      setFullName(name);
      setBarRegistrationNumber(bar);
      setJurisdictions(juris);
      if (name.trim() && bar.trim() && juris.length > 0) {
        const message = await send({ fullName: name, barRegistrationNumber: bar, jurisdictions: juris });
        if (message) setError(message);
      }
      setAutoSubmitting(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggleJurisdiction(jurisdiction: string) {
    setJurisdictions(current =>
      current.includes(jurisdiction) ? current.filter(j => j !== jurisdiction) : [...current, jurisdiction],
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!fullName.trim()) {
      setError(t('lawyer.application.errorNameRequired'));
      return;
    }
    if (!barRegistrationNumber.trim() || jurisdictions.length === 0) {
      setError(t('auth.errors.required'));
      return;
    }
    setSubmitting(true);
    const message = await send({ fullName, barRegistrationNumber, jurisdictions });
    setSubmitting(false);
    if (message) setError(message);
  }

  if (autoSubmitting) return null;

  return (
    <AuthShell>
      <div className="jw-auth-card__header">
        <h1 className="jw-auth-title">{t('lawyer.application.formTitle')}</h1>
        <p className="jw-auth-sub">{t('lawyer.application.formSubtitle')}</p>
      </div>

      <form className="jw-auth-form" onSubmit={handleSubmit} noValidate>
        <div className="jw-field">
          <label className="jw-label">{t('lawyer.application.fields.fullName')}</label>
          <input className="jw-input" value={fullName} onChange={e => setFullName(e.target.value)} />
        </div>

        <div className="jw-field">
          <label className="jw-label">{t('lawyer.application.fields.jurisdictions')}</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {JURISDICTIONS.map(jurisdiction => {
              const selected = jurisdictions.includes(jurisdiction);
              return (
                <button
                  key={jurisdiction}
                  type="button"
                  aria-pressed={selected}
                  className={`jw-btn jw-btn-sm ${selected ? 'jw-btn-primary' : 'jw-btn-outline'}`}
                  onClick={() => toggleJurisdiction(jurisdiction)}
                >
                  {jurisdiction}
                </button>
              );
            })}
          </div>
        </div>

        <div className="jw-field">
          <label className="jw-label">{t('lawyer.application.fields.barRegistrationNumber')}</label>
          <input
            className="jw-input"
            value={barRegistrationNumber}
            onChange={e => setBarRegistrationNumber(e.target.value)}
          />
        </div>

        {error && <div className="jw-auth-error">{error}</div>}

        <button className="jw-btn jw-btn-primary jw-btn-full" type="submit" disabled={submitting}>
          {submitting ? t('lawyer.application.submitting') : t('lawyer.application.submit')}
        </button>
        <button type="button" className="jw-auth-link" onClick={onSignOut}>
          {t('lawyer.application.signOut')}
        </button>
      </form>
    </AuthShell>
  );
}
