import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabaseClient';

interface Props {
  defaultName?: string;
  defaultEmail?: string;
  defaultCompany?: string;
  onClose: () => void;
}

// Phase 9: replaces the Enterprise plan's plain mailto: link, which was
// invisible to anyone browsing the admin panel — this inserts into
// enterprise_inquiries (anon/authenticated insert allowed by RLS, admin
// is the only role that can read them back) so an inquiry is actually
// visible and trackable, rather than living only in someone's inbox.
export function EnterpriseInquiryModal({ defaultName = '', defaultEmail = '', defaultCompany = '', onClose }: Props) {
  const { t } = useTranslation();
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [company, setCompany] = useState(defaultCompany);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      setError(t('enterpriseInquiry.requiredError'));
      return;
    }
    setSubmitting(true);
    setError('');
    const { error: insertError } = await supabase.from('enterprise_inquiries').insert({
      name: name.trim(),
      email: email.trim(),
      company: company.trim() || null,
      message: message.trim() || null,
    });
    setSubmitting(false);
    if (insertError) {
      setError(t('enterpriseInquiry.submitError'));
      return;
    }
    setSubmitted(true);
  }

  return (
    <div className="clt-modal-overlay" onClick={onClose}>
      <div className="clt-modal" onClick={e => e.stopPropagation()}>
        <div className="clt-modal__header">
          <h3 className="clt-modal__title">{t('enterpriseInquiry.title')}</h3>
          <button className="clt-modal__close" onClick={onClose} aria-label={t('enterpriseInquiry.close')}>
            ✕
          </button>
        </div>

        {submitted ? (
          <div style={{ padding: '8px 0' }}>
            <p className="jw-success">{t('enterpriseInquiry.sentMessage')}</p>
            <button className="jw-btn jw-btn-primary jw-btn-sm" onClick={onClose}>
              {t('enterpriseInquiry.close')}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="clt-account-form">
            <div className="jw-field">
              <label className="jw-label">{t('enterpriseInquiry.nameLabel')}</label>
              <input className="jw-input" value={name} onChange={e => setName(e.target.value)} />
            </div>
            <div className="jw-field">
              <label className="jw-label">{t('enterpriseInquiry.emailLabel')}</label>
              <input className="jw-input" type="email" value={email} onChange={e => setEmail(e.target.value)} />
            </div>
            <div className="jw-field">
              <label className="jw-label">{t('enterpriseInquiry.companyLabel')}</label>
              <input className="jw-input" value={company} onChange={e => setCompany(e.target.value)} />
            </div>
            <div className="jw-field">
              <label className="jw-label">{t('enterpriseInquiry.needLabel')}</label>
              <textarea
                className="jw-input"
                rows={4}
                value={message}
                onChange={e => setMessage(e.target.value)}
                placeholder={t('enterpriseInquiry.needPlaceholder')}
              />
            </div>
            {error && <div className="jw-auth-error">{error}</div>}
            <button type="submit" className="jw-btn jw-btn-primary" disabled={submitting}>
              {submitting ? t('enterpriseInquiry.sending') : t('enterpriseInquiry.send')}
            </button>
            <p className="acct-subtext">{t('enterpriseInquiry.preferEmail')}</p>
          </form>
        )}
      </div>
    </div>
  );
}
