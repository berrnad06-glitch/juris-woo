import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../../lib/supabaseClient';
import { EmptyState } from '../../../shared/components/EmptyState';
import { TableSkeleton } from '../../../shared/components/TableSkeleton';

export const Route = createFileRoute('/lawyer/incorporation-cases/')({
  component: IncorporationCases,
});

interface Row {
  id: string;
  country: string;
  legal_form: string | null;
  status: string;
  payment_status: 'unpaid' | 'deposit_paid' | 'paid';
  created_at: string;
  answers: Record<string, string> | null;
}

// Same derivation stripe-webhook uses to auto-fill the client's company
// profile once incorporation is paid — there's no dedicated company_name
// column on this table, just the wizard's free-form answers jsonb.
function companyNameFromAnswers(answers: Row['answers']): string {
  return answers?.['company'] || answers?.['project'] || '—';
}

// RLS (incorp_staff_select_own) already scopes this to the signed-in
// staff member's own assigned cases — no separate client-side filter
// needed, same pattern LawyerContext uses for document_requests.
function IncorporationCases() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void supabase
      .from('company_incorporation_requests')
      .select('id, country, legal_form, status, payment_status, created_at, answers')
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (!error && data) setRows(data as Row[]);
        setLoading(false);
      });
  }, []);

  return (
    <div className="adm-clients">
      <section className="adm-section">
        <div className="adm-section-header">
          <h2>{t('lawyer.incorporation.title')}</h2>
        </div>
        {!loading && rows.length === 0 ? (
          <EmptyState icon="🏢" title={t('lawyer.incorporation.emptyTitle')} />
        ) : (
          <div className="adm-table-wrap">
            <table className="adm-table adm-table--cards">
              <thead>
                <tr>
                  <th>{t('incorporation.payment.company')}</th>
                  <th>{t('admin.incorporation.country')}</th>
                  <th>{t('admin.incorporation.legalForm')}</th>
                  <th>{t('lawyer.table.status')}</th>
                  <th>{t('lawyer.table.submitted')}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {loading && rows.length === 0 && (
                  <TableSkeleton columns={['text', 'text', 'text', 'badge', 'text', 'button']} />
                )}
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td data-label={t('incorporation.payment.company')}>{companyNameFromAnswers(row.answers)}</td>
                    <td data-label={t('admin.incorporation.country')}>{row.country}</td>
                    <td data-label={t('admin.incorporation.legalForm')}>{row.legal_form ?? '—'}</td>
                    <td data-label={t('lawyer.table.status')}>{t(`incorporation.status.${row.status}`)}</td>
                    <td data-label={t('lawyer.table.submitted')}>{new Date(row.created_at).toLocaleDateString()}</td>
                    <td className="adm-table__actions-cell">
                      <Link
                        to="/lawyer/incorporation-cases/$id"
                        params={{ id: row.id }}
                        className="adm-btn adm-btn--sm adm-btn--ghost"
                      >
                        {t('admin.queue.open')}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
