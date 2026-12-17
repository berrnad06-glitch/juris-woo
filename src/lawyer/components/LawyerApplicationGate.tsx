import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../shared/context/AuthContext';
import { AuthShell } from '../../components/auth/AuthShell';
import { SUPPORTED_COUNTRIES } from '../../constants/wizardOptions';
import { worldCountries } from '../../constants/worldCountries';
import {
  fetchOwnApplication,
  submitApplication,
  uploadLawyerCredentialDoc,
  type LawyerApplication,
} from '../../shared/lib/lawyerApplication';

// Rendered by routes/lawyer.tsx's LawyerGate in place of the whole portal
// whenever there's a real session with sessionRole === 'lawyer' but no
// active `lawyers` row yet (self-registered, not yet approved) — same
// architectural slot as LawyerSetPasswordScreen, just for a different
// pre-portal-access state. Three states in one component rather than
// separate routes, since they're really one screen reacting to whichever
// lawyer_applications row (or lack of one) the session's owner has:
//   1. no application row yet -> the credentials + document submission form
//   2. status === 'pending'   -> "under review" message
//   3. status === 'rejected'  -> rejection message
// (status === 'approved' shouldn't reach here at all — that means a real
// `lawyers` row exists, so LawyerGate's normal isAuthed path takes over —
// kept as a defensive fallback only.)
const DOCUMENT_TYPES = ['bar_certificate', 'id_document', 'qualifications'] as const;
type DocumentType = (typeof DOCUMENT_TYPES)[number];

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
  const { t, i18n } = useTranslation();
  const [fullName, setFullName] = useState('');
  const [barRegistrationNumber, setBarRegistrationNumber] = useState('');
  const [barName, setBarName] = useState('');
  const [barCountry, setBarCountry] = useState('');
  const [barAdmissionDate, setBarAdmissionDate] = useState('');
  const [specializations, setSpecializations] = useState('');
  const [jurisdictions, setJurisdictions] = useState<string[]>([]);
  const [files, setFiles] = useState<Partial<Record<DocumentType, File>>>({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const fileInputRefs = useRef<Partial<Record<DocumentType, HTMLInputElement | null>>>({});

  function handleFileChange(docType: DocumentType, file: File | null) {
    if (!file) return;
    setFiles(f => ({ ...f, [docType]: file }));
  }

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
    if (!barRegistrationNumber.trim() || !barName.trim() || !barCountry.trim() || !barAdmissionDate) {
      setError(t('lawyer.application.errorBarRequired'));
      return;
    }

    setSubmitting(true);
    const result = await submitApplication(userId, {
      fullName,
      barRegistrationNumber,
      barName,
      barCountry,
      barAdmissionDate,
      specializations,
      jurisdictions,
    });
    if (!result.ok) {
      setSubmitting(false);
      setError(result.message);
      return;
    }

    // Document upload failures are surfaced but don't block the
    // application itself — the row is already submitted (status
    // 'pending'), and a missing document is something admin can flag
    // during review rather than something that should trap the applicant
    // in a half-submitted state.
    const uploadErrors: string[] = [];
    for (const docType of DOCUMENT_TYPES) {
      const file = files[docType];
      if (!file) continue;
      const uploadResult = await uploadLawyerCredentialDoc(result.applicationId, docType, file);
      if (!uploadResult.ok) uploadErrors.push(`${t(`lawyer.application.docTypes.${docType}`)}: ${uploadResult.message}`);
    }
    setSubmitting(false);
    if (uploadErrors.length > 0) setError(uploadErrors.join(' — '));

    onSubmitted({
      id: result.applicationId,
      auth_user_id: userId,
      full_name: fullName.trim(),
      bar_registration_number: barRegistrationNumber.trim() || null,
      bar_name: barName.trim(),
      bar_country: barCountry.trim(),
      bar_admission_date: barAdmissionDate,
      specializations: specializations.trim() || null,
      jurisdictions,
      status: 'pending',
      reviewed_by: null,
      reviewed_at: null,
      created_at: new Date().toISOString(),
    });
  }

  return (
    <AuthShell>
      <div className="jw-auth-card__header">
        <h1 className="jw-auth-title">{t('lawyer.application.formTitle')}</h1>
        <p className="jw-auth-sub">{t('lawyer.application.formSubtitle')}</p>
      </div>

      <form className="jw-auth-form" onSubmit={handleSubmit} noValidate>
        <div className="jw-field">
          <label className="jw-label">{t('lawyer.application.fields.fullName')} *</label>
          <input className="jw-input" required value={fullName} onChange={e => setFullName(e.target.value)} />
        </div>
        <div className="jw-field">
          <label className="jw-label">{t('lawyer.application.fields.barRegistrationNumber')} *</label>
          <input
            className="jw-input"
            required
            value={barRegistrationNumber}
            onChange={e => setBarRegistrationNumber(e.target.value)}
          />
        </div>
        <div className="jw-field">
          <label className="jw-label">{t('lawyer.application.fields.barName')} *</label>
          <input
            className="jw-input"
            required
            placeholder={t('lawyer.application.fields.barNamePlaceholder')}
            value={barName}
            onChange={e => setBarName(e.target.value)}
          />
        </div>
        <div className="jw-field">
          <label className="jw-label">{t('lawyer.application.fields.barCountry')} *</label>
          <select
            className="jw-input"
            required
            value={barCountry}
            onChange={e => setBarCountry(e.target.value)}
          >
            <option value="" disabled>
              {t('lawyer.application.fields.barCountryPlaceholder')}
            </option>
            {worldCountries(i18n.language).map(({ code, name }) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <div className="jw-field">
          <label className="jw-label">{t('lawyer.application.fields.barAdmissionDate')} *</label>
          <input
            className="jw-input"
            type="date"
            required
            max={new Date().toISOString().slice(0, 10)}
            value={barAdmissionDate}
            onChange={e => setBarAdmissionDate(e.target.value)}
          />
        </div>
        <div className="jw-field">
          <label className="jw-label">{t('lawyer.application.fields.specializations')}</label>
          <input
            className="jw-input"
            placeholder={t('lawyer.application.fields.specializationsPlaceholder')}
            value={specializations}
            onChange={e => setSpecializations(e.target.value)}
          />
        </div>

        <div className="jw-field">
          <label className="jw-label">{t('lawyer.application.fields.jurisdictions')}</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {SUPPORTED_COUNTRIES.map(({ country: jurisdiction }) => {
              const selected = jurisdictions.includes(jurisdiction);
              return (
                <button
                  key={jurisdiction}
                  type="button"
                  aria-pressed={selected}
                  className={`jw-btn jw-btn-sm ${selected ? 'jw-btn-primary' : 'jw-btn-outline'}`}
                  onClick={() => toggleJurisdiction(jurisdiction)}
                >
                  {t(`wizard.countries.${jurisdiction}`, { defaultValue: jurisdiction })}
                </button>
              );
            })}
          </div>
        </div>

        <div className="jw-field">
          <label className="jw-label">
            {t('lawyer.application.fields.documents')} ({t('lawyer.application.fields.optional')})
          </label>
          <p className="adm-muted" style={{ fontSize: 12.5, margin: '0 0 8px' }}>
            {t('lawyer.application.fields.documentsHint')}
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {DOCUMENT_TYPES.map(docType => (
              <div key={docType} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <input
                  ref={el => { fileInputRefs.current[docType] = el; }}
                  type="file"
                  style={{ display: 'none' }}
                  onChange={e => handleFileChange(docType, e.target.files?.[0] ?? null)}
                />
                <button
                  type="button"
                  className="jw-btn jw-btn-outline jw-btn-sm"
                  onClick={() => fileInputRefs.current[docType]?.click()}
                >
                  {t(`lawyer.application.docTypes.${docType}`)} ({t('lawyer.application.fields.optional')})
                </button>
                <span className="adm-muted" style={{ fontSize: 12.5 }}>
                  {files[docType]?.name ?? t('lawyer.application.noFileChosen')}
                </span>
              </div>
            ))}
          </div>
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
