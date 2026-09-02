import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAdmin } from '../../../admin/context/AdminContext';
import { supabase } from '../../../lib/supabaseClient';
import { EmptyState } from '../../../shared/components/EmptyState';
import { TableSkeleton } from '../../../shared/components/TableSkeleton';

export const Route = createFileRoute('/admin/incorporation/')({
  component: AdminIncorporation,
});

interface Row {
  id: string;
  country: string;
  legal_form: string | null;
  plan: string | null;
  price_cents: number | null;
  payment_status: 'unpaid' | 'paid';
  status: string;
  assigned_staff_id: string | null;
  created_at: string;
  profiles: { name: string; email: string } | null;
}

// Phase 3, B6: admin list + assign. Assignment is now informational only
// (see fix round 5) — any admin can open and upload documents for any
// case regardless of this field, since `incorp_docs_admin_all` doesn't
// gate on assigned_staff_id. Kept because the lawyer portal still uses it
// to scope its own "my cases" view.
function AdminIncorporation() {
  const { t } = useTranslation();
  const { lawyers } = useAdmin();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [assignError, setAssignError] = useState('');

  async function refetch() {
    setLoading(true);
    const { data, error } = await supabase
      .from('company_incorporation_requests')
      .select('id, country, legal_form, plan, price_cents, payment_status, status, assigned_staff_id, created_at, profiles!client_id(name, email)')
      .order('created_at', { ascending: false });
    if (!error && data) setRows(data as unknown as Row[]);
    setLoading(false);
  }

  useEffect(() => {
    void refetch();
  }, []);

  async function handleAssign(id: string, staffId: string) {
    setAssignError('');
    const { error } = await supabase
      .from('company_incorporation_requests')
      .update({ assigned_staff_id: staffId || null, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) {
      setAssignError(error.message);
      return;
    }
    void refetch();
  }

  return (
    <div className="adm-queue">
      <div className="adm-section-header">
        <h2>{t('admin.incorporation.title')}</h2>
      </div>
      {assignError && <div className="jw-auth-error" style={{ marginBottom: 12 }}>{assignError}</div>}

      {!loading && rows.length === 0 ? (
        <EmptyState icon="🏢" title={t('admin.incorporation.emptyTitle')} />
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table adm-table--cards">
            <thead>
              <tr>
                <th>{t('lawyer.table.client')}</th>
                <th>{t('admin.incorporation.country')}</th>
                <th>{t('admin.incorporation.legalForm')}</th>
                <th>{t('admin.incorporation.payment')}</th>
                <th>{t('lawyer.table.status')}</th>
                <th>{t('admin.incorporation.assignedTo')}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loading && rows.length === 0 && (
                <TableSkeleton columns={['stacked', 'text', 'text', 'text', 'badge', 'button']} />
              )}
              {rows.map((row) => (
                <tr key={row.id}>
                  <td data-label={t('lawyer.table.client')}>
                    <div className="adm-client-cell">
                      <span className="adm-client-name">{row.profiles?.name ?? '—'}</span>
                      <span className="adm-client-email">{row.profiles?.email ?? ''}</span>
                    </div>
                  </td>
                  <td data-label={t('admin.incorporation.country')}>{row.country}</td>
                  <td data-label={t('admin.incorporation.legalForm')}>{row.legal_form ?? '—'}</td>
                  <td data-label={t('admin.incorporation.payment')}>
                    {row.payment_status === 'paid'
                      ? `${t('admin.incorporation.paid')}${row.price_cents !== null ? ` · ${(row.price_cents / 100).toFixed(2)} €` : ''}`
                      : t('admin.incorporation.unpaid')}
                  </td>
                  <td data-label={t('lawyer.table.status')}>{t(`incorporation.status.${row.status}`)}</td>
                  <td data-label={t('admin.incorporation.assignedTo')}>
                    <select
                      className="adm-select"
                      value={row.assigned_staff_id ?? ''}
                      onChange={(e) => handleAssign(row.id, e.target.value)}
                    >
                      <option value="">{t('admin.queue.unassigned')}</option>
                      {lawyers.map((l) => (
                        <option key={l.id} value={l.id}>{l.name}</option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <Link to="/admin/incorporation/$id" params={{ id: row.id }} className="adm-btn adm-btn--sm adm-btn--ghost">
                      {t('admin.incorporation.manage')}
                    </Link>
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
