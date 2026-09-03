import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Building2, Info } from 'lucide-react';
import { useClientAuth } from '../../shared/context/AuthContext';
import { fetchCompanyProfile, saveCompanyProfile, type CompanyProfileFields } from '../../shared/lib/companyProfile';
import { JURISDICTIONS, COUNTRY_FLAGS } from '../../constants/wizardOptions';

export const Route = createFileRoute('/dashboard/my-company')({
  component: MyCompanyPage,
});

const EMPTY_FIELDS: CompanyProfileFields = {
  company_name: '',
  legal_form: '',
  registration_number: '',
  country: '',
  director_name: '',
  activity: '',
  address: '',
  description: '',
};

// Same legal-form codes as the incorporation wizard's LegalForm union
// (companyIncorporation.ts) — kept as a small local list rather than
// importing that module, since My Company is a freeform international
// profile, not tied to the France/Algeria-only incorporation workflows.
// Codes are official legal-entity designations, deliberately untranslated
// (same call made for the incorporation wizard's own legal-form step).
const LEGAL_FORM_OPTIONS = ['SASU', 'SAS', 'EURL', 'SARL', 'EI', 'SNC', 'SPA'];

// A select must always include the field's current value as an option, even
// one predating this dropdown (typed freely into the old plain-text input)
// that doesn't match today's fixed list — otherwise saving would silently
// blank it out. Appended once, only when it's a real mismatch.
function withCurrentValue(options: string[], current: string): string[] {
  return current && !options.includes(current) ? [...options, current] : options;
}

function MyCompanyPage() {
  const { t } = useTranslation();
  const { user } = useClientAuth();
  const [fields, setFields] = useState<CompanyProfileFields>(EMPTY_FIELDS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    void fetchCompanyProfile(user.id).then(profile => {
      if (cancelled) return;
      if (profile) {
        setFields({
          company_name: profile.company_name ?? '',
          legal_form: profile.legal_form ?? '',
          registration_number: profile.registration_number ?? '',
          country: profile.country ?? '',
          director_name: profile.director_name ?? '',
          activity: profile.activity ?? '',
          address: profile.address ?? '',
          description: profile.description ?? '',
        });
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  function set<K extends keyof CompanyProfileFields>(key: K, value: string) {
    setFields(f => ({ ...f, [key]: value }));
    setSaved(false);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setError('');
    const result = await saveCompanyProfile(user.id, {
      company_name: fields.company_name?.trim() || null,
      legal_form: fields.legal_form?.trim() || null,
      registration_number: fields.registration_number?.trim() || null,
      country: fields.country?.trim() || null,
      director_name: fields.director_name?.trim() || null,
      activity: fields.activity?.trim() || null,
      address: fields.address?.trim() || null,
      description: fields.description?.trim() || null,
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setSaved(true);
  }

  if (loading) return null;

  return (
    <div className="clt-dashboard">
      <div className="clt-section-header">
        <h2 className="clt-section-title">
          <Building2 size={16} className="clt-section-title-icon" aria-hidden="true" />
          <span>{t('dashboard.myCompany.title')}</span>
        </h2>
      </div>
      <p className="acct-subtext" style={{ marginBottom: 16 }}>{t('dashboard.myCompany.subtitle')}</p>

      {/* Phase 27: distinct from the subtitle above — that one explains what
          this page does, this one heads off the specific misunderstanding
          that filling it in somehow starts a real incorporation. Kept as its
          own jw-notice box (not appended to the subtitle) so it stays
          visually separate rather than crowding the form. */}
      <div className="jw-notice" style={{ marginBottom: 16, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
        <Info size={16} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
        <p style={{ margin: 0 }}>
          {t('dashboard.myCompany.noCompanyNote')}{' '}
          <Link to="/dashboard/company" className="jw-btn-text">{t('dashboard.myCompany.noCompanyLink')}</Link>
        </p>
      </div>

      <div className="acct-card">
        <form onSubmit={handleSave}>
          {/* Phase 29: 2-column layout matching the client's reference —
              Denomination|Legal status, SIREN/Identifier|Country,
              Manager/Representative|Activity, then Address and Activity
              description full-width. Reuses jw-form-grid/jw-field/jw-select,
              the same 2-col pattern the document wizard's Parties step uses,
              instead of the old single-column clt-account-form. */}
          <div className="jw-form-grid">
            <div className="jw-field">
              <label className="jw-label jw-label--upper">{t('dashboard.myCompany.fields.companyName')}</label>
              <input className="jw-input" value={fields.company_name ?? ''} onChange={e => set('company_name', e.target.value)} />
            </div>
            <div className="jw-field">
              <label className="jw-label jw-label--upper">{t('dashboard.myCompany.fields.legalForm')}</label>
              <select
                className="jw-select"
                value={fields.legal_form ?? ''}
                onChange={e => set('legal_form', e.target.value)}
              >
                <option value="">{t('dashboard.myCompany.fields.selectPlaceholder')}</option>
                {withCurrentValue(LEGAL_FORM_OPTIONS, fields.legal_form ?? '').map(o => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </div>
            <div className="jw-field">
              <label className="jw-label jw-label--upper">{t('dashboard.myCompany.fields.registrationNumber')}</label>
              <input className="jw-input" value={fields.registration_number ?? ''} onChange={e => set('registration_number', e.target.value)} />
            </div>
            <div className="jw-field">
              <label className="jw-label jw-label--upper">{t('dashboard.myCompany.fields.country')}</label>
              <select
                className="jw-select"
                value={fields.country ?? ''}
                onChange={e => set('country', e.target.value)}
              >
                <option value="">{t('dashboard.myCompany.fields.selectPlaceholder')}</option>
                {withCurrentValue(JURISDICTIONS, fields.country ?? '').map(o => (
                  <option key={o} value={o}>
                    {COUNTRY_FLAGS[o] ? `${COUNTRY_FLAGS[o]} ` : ''}{t(`wizard.countries.${o}`, { defaultValue: o })}
                  </option>
                ))}
              </select>
            </div>
            <div className="jw-field">
              <label className="jw-label jw-label--upper">{t('dashboard.myCompany.fields.directorName')}</label>
              <input className="jw-input" value={fields.director_name ?? ''} onChange={e => set('director_name', e.target.value)} />
            </div>
            <div className="jw-field">
              <label className="jw-label jw-label--upper">{t('dashboard.myCompany.fields.activity')}</label>
              <input className="jw-input" value={fields.activity ?? ''} onChange={e => set('activity', e.target.value)} />
            </div>
            <div className="jw-field full">
              <label className="jw-label jw-label--upper">{t('dashboard.myCompany.fields.address')}</label>
              <input className="jw-input" value={fields.address ?? ''} onChange={e => set('address', e.target.value)} />
            </div>
            <div className="jw-field full">
              <label className="jw-label jw-label--upper">{t('dashboard.myCompany.fields.description')}</label>
              <textarea
                className="jw-textarea"
                rows={4}
                value={fields.description ?? ''}
                onChange={e => set('description', e.target.value)}
              />
            </div>
          </div>

          {error && <div className="jw-auth-error" style={{ marginTop: 16 }}>{error}</div>}
          {saved && <div className="jw-success" style={{ marginTop: 16 }}>{t('dashboard.myCompany.saved')}</div>}

          <button type="submit" className="jw-btn jw-btn-primary" style={{ marginTop: 16 }} disabled={saving}>
            {saving ? t('common.saving') : t('dashboard.myCompany.saveButton')}
          </button>
        </form>
      </div>
    </div>
  );
}
