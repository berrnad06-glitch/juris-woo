import { createFileRoute } from '@tanstack/react-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabaseClient';
import { EmptyState } from '../../shared/components/EmptyState';

export const Route = createFileRoute('/admin/enterprise-inquiries')({
  component: EnterpriseInquiries,
});

type InquiryStatus = 'new' | 'contacted' | 'closed';

interface Inquiry {
  id: string;
  name: string;
  email: string;
  company: string | null;
  message: string | null;
  created_at: string;
  status: InquiryStatus;
}

// Phase 9: basic visibility for Enterprise "Contact us" submissions —
// genuinely simple by design, just a table + a status dropdown, no
// pagination/filtering beyond what's asked for this phase.
function EnterpriseInquiries() {
  const { t } = useTranslation();
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refetch = useCallback(async () => {
    setLoading(true);
    const { data, error: fetchError } = await supabase
      .from('enterprise_inquiries')
      .select('id, name, email, company, message, created_at, status')
      .order('created_at', { ascending: false });
    if (fetchError) {
      setError(fetchError.message);
      setInquiries([]);
    } else {
      setError('');
      // Les messages de l'espace client ont leur propre page (« Messages clients »).
      setInquiries(((data as Inquiry[] | null) ?? []).filter(r => !r.company?.startsWith('Espace client — ')));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  async function updateStatus(id: string, status: InquiryStatus) {
    const { error: updateError } = await supabase.from('enterprise_inquiries').update({ status }).eq('id', id);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setInquiries(rows => rows.map(r => (r.id === id ? { ...r, status } : r)));
  }

  return (
    <div className="adm-clients">
      <div className="adm-section-header">
        <h2>{t('admin.enterpriseInquiries.title')}</h2>
      </div>

      {error && <p className="adm-login-error">{error}</p>}

      {!loading && inquiries.length === 0 ? (
        <EmptyState icon="🏢" title={t('admin.enterpriseInquiries.emptyTitle')} body={t('admin.enterpriseInquiries.emptyBody')} />
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>{t('admin.enterpriseInquiries.table.name')}</th>
                <th>{t('admin.enterpriseInquiries.table.email')}</th>
                <th>{t('admin.enterpriseInquiries.table.company')}</th>
                <th>{t('admin.enterpriseInquiries.table.message')}</th>
                <th>{t('admin.enterpriseInquiries.table.date')}</th>
                <th>{t('admin.enterpriseInquiries.table.status')}</th>
              </tr>
            </thead>
            <tbody>
              {inquiries.map(inq => (
                <tr key={inq.id}>
                  <td>{inq.name}</td>
                  <td>{inq.email}</td>
                  <td>{inq.company ?? '—'}</td>
                  <td style={{ maxWidth: 320, whiteSpace: 'pre-wrap' }}>{inq.message ?? '—'}</td>
                  <td>{new Date(inq.created_at).toLocaleDateString()}</td>
                  <td>
                    <select
                      className="adm-login-input"
                      value={inq.status}
                      onChange={e => void updateStatus(inq.id, e.target.value as InquiryStatus)}
                    >
                      <option value="new">{t('admin.enterpriseInquiries.statusNew')}</option>
                      <option value="contacted">{t('admin.enterpriseInquiries.statusContacted')}</option>
                      <option value="closed">{t('admin.enterpriseInquiries.statusClosed')}</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
