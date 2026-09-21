import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAdmin } from '../../../admin/context/AdminContext';
import { useAdminAuth } from '../../../shared/context/AuthContext';
import { markSectionViewed } from '../../../shared/lib/adminNotifications';
import { supabase } from '../../../lib/supabaseClient';
import { EmptyState } from '../../../shared/components/EmptyState';
import { PaginationControls } from '../../../shared/components/PaginationControls';
import { TableSkeleton } from '../../../shared/components/TableSkeleton';
import { PartnerMandateSigningModal } from '../../../shared/components/PartnerMandateSigningModal';
import { PartnerMandateLanguagePrompt } from '../../../shared/components/PartnerMandateLanguagePrompt';
import { DeleteItemModal } from '../../../shared/components/DeleteItemModal';
import { callCreatePartnerMandateRequest, type PartnerMandateLanguage } from '../../../shared/lib/partnerMandate';
import { fetchItemDeletionSummary, type ItemDeletionSummary } from '../../../shared/lib/adminItemDelete';
import { adminDeleteItem } from '../../../shared/lib/deletionRequests';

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
  status: 'in_progress' | 'submitted' | 'in_review' | 'delivered';
  assigned_staff_id: string | null;
  created_at: string;
  profiles: { name: string; email: string } | null;
}

const PAGE_SIZE = 20;

const STATUS_OPTIONS: Row['status'][] = ['in_progress', 'submitted', 'in_review', 'delivered'];

function initials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .map(part => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

// Phase 3, B6: admin list + assign. Assignment is now informational only
// (see fix round 5) — any admin can open and upload documents for any
// case regardless of this field, since `incorp_docs_admin_all` doesn't
// gate on assigned_staff_id. Kept because the lawyer portal still uses it
// to scope its own "my cases" view.
function AdminIncorporation() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { lawyers } = useAdmin();
  const { adminId } = useAdminAuth();
  // Notification bell: entering this section resets its unread count.
  useEffect(() => {
    if (adminId) void markSectionViewed(adminId, 'company_incorporation');
  }, [adminId]);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [assignError, setAssignError] = useState('');
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [assignmentSavedId, setAssignmentSavedId] = useState<string | null>(null);
  const [mandateSigningUrl, setMandateSigningUrl] = useState<string | null>(null);
  const [pendingMandateIncorpId, setPendingMandateIncorpId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<Row['status'] | 'all'>('all');
  const [paymentFilter, setPaymentFilter] = useState<Row['payment_status'] | 'all'>('all');
  const [assignmentFilter, setAssignmentFilter] = useState<'all' | 'assigned' | 'unassigned'>('all');
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [page, setPage] = useState(1);
  const [deleteTarget, setDeleteTarget] = useState<Row | null>(null);
  const [deleteSummary, setDeleteSummary] = useState<ItemDeletionSummary | null>(null);
  const [deleteSummaryLoading, setDeleteSummaryLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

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
    setAssignmentSavedId(null);
    setAssigningId(id);
    const { error } = await supabase
      .from('company_incorporation_requests')
      .update({ assigned_staff_id: staffId || null, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) {
      setAssignError(error.message);
      setAssigningId(null);
      return;
    }
    setRows(current => current.map(row => (row.id === id ? { ...row, assigned_staff_id: staffId || null } : row)));
    setAssigningId(null);
    setAssignmentSavedId(id);
    window.setTimeout(() => {
      setAssignmentSavedId(current => (current === id ? null : current));
    }, 1800);

    // Admin<->Partner Mandate: assigning a staff/lawyer to an incorporation
    // case prompts for which language to generate it in (a genuine
    // per-generation choice) before creating the 2-signer SignWell document
    // and opening JurisWoo's own (admin's) signing step — same trigger
    // point as the document-review "assign" action in admin/queue/$id.tsx.
    // Only fires on a real assignment, not on clearing it back to unassigned.
    if (staffId) {
      setPendingMandateIncorpId(id);
    }
  }

  async function handleMandateLanguageChosen(lang: PartnerMandateLanguage) {
    const id = pendingMandateIncorpId;
    setPendingMandateIncorpId(null);
    if (!id) return;
    const mandateResult = await callCreatePartnerMandateRequest('company_incorporation', id, lang);
    if (!mandateResult.ok) {
      setAssignError(mandateResult.message);
      return;
    }
    setMandateSigningUrl(mandateResult.signingUrl);
  }

  const filteredRows = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return rows
      .filter(row => {
        const matchesSearch = !term || [
          row.profiles?.name ?? '',
          row.profiles?.email ?? '',
          row.country,
          row.legal_form ?? '',
          row.plan ?? '',
        ].some(value => value.toLocaleLowerCase().includes(term));
        const matchesStatus = statusFilter === 'all' || row.status === statusFilter;
        const matchesPayment = paymentFilter === 'all' || row.payment_status === paymentFilter;
        const matchesAssignment = assignmentFilter === 'all'
          || (assignmentFilter === 'assigned' ? !!row.assigned_staff_id : !row.assigned_staff_id);
        return matchesSearch && matchesStatus && matchesPayment && matchesAssignment;
      })
      .sort((a, b) => {
        const delta = new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        return sort === 'newest' ? delta : -delta;
      });
  }, [assignmentFilter, paymentFilter, rows, search, sort, statusFilter]);

  useEffect(() => {
    setPage(1);
  }, [assignmentFilter, paymentFilter, search, sort, statusFilter]);

  const pageRows = filteredRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function openCase(id: string) {
    void navigate({ to: '/admin/incorporation/$id', params: { id } });
  }

  function openDeleteTarget(row: Row) {
    setDeleteTarget(row);
    setDeleteSummary(null);
    setDeleteError('');
    setDeleteSummaryLoading(true);
    void fetchItemDeletionSummary('incorporation', row.id, { status: row.status, paymentStatus: row.payment_status }).then(summary => {
      setDeleteSummaryLoading(false);
      setDeleteSummary(summary);
    });
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    const result = await adminDeleteItem('incorporation', deleteTarget.id);
    setDeleting(false);
    if (!result.ok) {
      setDeleteError(result.message);
      return;
    }
    setDeleteTarget(null);
    setDeleteSummary(null);
    setRows(prev => prev.filter(r => r.id !== deleteTarget.id));
  }

  return (
    <div className="adm-queue">
      <div className="adm-incorp-toolbar">
        <div className="adm-queue-search adm-incorp-search">
          <Search size={16} aria-hidden="true" />
          <input
            className="adm-input"
            type="search"
            value={search}
            placeholder={t('admin.incorporation.searchPlaceholder')}
            aria-label={t('admin.incorporation.searchLabel')}
            onChange={event => setSearch(event.target.value)}
          />
          {search && (
            <button
              type="button"
              className="adm-queue-search__clear"
              aria-label={t('admin.incorporation.clearSearch')}
              onClick={() => setSearch('')}
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>

        <select
          className="adm-select"
          value={statusFilter}
          aria-label={t('admin.incorporation.statusFilter')}
          onChange={event => setStatusFilter(event.target.value as Row['status'] | 'all')}
        >
          <option value="all">{t('admin.incorporation.allStatuses')}</option>
          {STATUS_OPTIONS.map(status => (
            <option key={status} value={status}>{t(`incorporation.status.${status}`)}</option>
          ))}
        </select>

        <select
          className="adm-select"
          value={paymentFilter}
          aria-label={t('admin.incorporation.paymentFilter')}
          onChange={event => setPaymentFilter(event.target.value as Row['payment_status'] | 'all')}
        >
          <option value="all">{t('admin.incorporation.allPayments')}</option>
          <option value="paid">{t('admin.incorporation.paid')}</option>
          <option value="unpaid">{t('admin.incorporation.unpaid')}</option>
        </select>

        <select
          className="adm-select"
          value={assignmentFilter}
          aria-label={t('admin.incorporation.assignmentFilter')}
          onChange={event => setAssignmentFilter(event.target.value as 'all' | 'assigned' | 'unassigned')}
        >
          <option value="all">{t('admin.incorporation.allAssignments')}</option>
          <option value="assigned">{t('admin.incorporation.assigned')}</option>
          <option value="unassigned">{t('admin.incorporation.unassignedOnly')}</option>
        </select>

        <select
          className="adm-select"
          value={sort}
          aria-label={t('admin.incorporation.sortLabel')}
          onChange={event => setSort(event.target.value as 'newest' | 'oldest')}
        >
          <option value="newest">{t('admin.incorporation.sortNewest')}</option>
          <option value="oldest">{t('admin.incorporation.sortOldest')}</option>
        </select>
      </div>

      {assignError && <div className="jw-auth-error" style={{ marginBottom: 12 }}>{assignError}</div>}

      {pendingMandateIncorpId && (
        <PartnerMandateLanguagePrompt
          onSelect={lang => void handleMandateLanguageChosen(lang)}
          onCancel={() => setPendingMandateIncorpId(null)}
        />
      )}

      {mandateSigningUrl && (
        <PartnerMandateSigningModal
          signingUrl={mandateSigningUrl}
          title="Sign the Partner Mandate — JurisWoo (Mandant)"
          onClose={() => setMandateSigningUrl(null)}
          onCompleted={() => setMandateSigningUrl(null)}
        />
      )}

      {!loading && rows.length === 0 ? (
        <EmptyState icon="🏢" title={t('admin.incorporation.emptyTitle')} />
      ) : !loading && filteredRows.length === 0 ? (
        <EmptyState
          icon="🔎"
          title={t('admin.incorporation.noResultsTitle')}
          body={t('admin.incorporation.noResultsBody')}
        />
      ) : (
        <div className="adm-table-wrap adm-table-wrap--panel adm-incorp-table-wrap">
          <table className="adm-table adm-table--cards adm-incorp-table">
            <thead>
              <tr>
                <th>{t('lawyer.table.client')}</th>
                <th>{t('admin.incorporation.country')}</th>
                <th>{t('admin.incorporation.legalForm')}</th>
                <th>{t('admin.incorporation.payment')}</th>
                <th>{t('lawyer.table.status')}</th>
                <th>{t('admin.incorporation.assignedTo')}</th>
                <th>{t('admin.incorporation.submitted')}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loading && rows.length === 0 && (
                <TableSkeleton columns={['stacked', 'text', 'text', 'badge', 'badge', 'text', 'text', 'button']} />
              )}
              {pageRows.map((row) => (
                <tr
                  key={row.id}
                  className={`adm-incorp-row adm-incorp-row--${row.status.replace('_', '-')}${row.payment_status === 'unpaid' ? ' adm-incorp-row--unpaid' : ''}`}
                  tabIndex={0}
                  aria-label={t('admin.incorporation.openCaseLabel', { client: row.profiles?.name ?? '—' })}
                  onClick={() => openCase(row.id)}
                  onKeyDown={event => {
                    if (event.key === 'Enter') openCase(row.id);
                  }}
                >
                  <td data-label={t('lawyer.table.client')}>
                    <div className="adm-review-client">
                      <span className="adm-review-client__avatar" aria-hidden="true">
                        {initials(row.profiles?.name ?? '?')}
                      </span>
                      <div className="adm-client-cell">
                        <span className="adm-client-name">{row.profiles?.name ?? '—'}</span>
                        <span className="adm-client-email">{row.profiles?.email ?? ''}</span>
                      </div>
                    </div>
                  </td>
                  <td data-label={t('admin.incorporation.country')}>
                    <span className="adm-data-chip adm-data-chip--neutral">{row.country}</span>
                  </td>
                  <td className="adm-review-document" data-label={t('admin.incorporation.legalForm')}>{row.legal_form ?? '—'}</td>
                  <td data-label={t('admin.incorporation.payment')}>
                    <div className="adm-incorp-payment">
                      <span className={`adm-payment-badge adm-payment-badge--${row.payment_status}`}>
                        {row.payment_status === 'paid' ? t('admin.incorporation.paid') : t('admin.incorporation.unpaid')}
                      </span>
                      {row.price_cents !== null && <span>{(row.price_cents / 100).toFixed(2)} €</span>}
                    </div>
                  </td>
                  <td data-label={t('lawyer.table.status')}>
                    <span className={`adm-incorp-status adm-incorp-status--${row.status.replace('_', '-')}`}>
                      {t(`incorporation.status.${row.status}`)}
                    </span>
                  </td>
                  <td data-label={t('admin.incorporation.assignedTo')}>
                    <div className="adm-incorp-assignment">
                      <select
                        className="adm-select"
                        value={row.assigned_staff_id ?? ''}
                        disabled={assigningId === row.id}
                        onClick={event => event.stopPropagation()}
                        onKeyDown={event => event.stopPropagation()}
                        onChange={event => void handleAssign(row.id, event.target.value)}
                      >
                        <option value="">{t('admin.queue.unassigned')}</option>
                        {lawyers.filter(l => l.status === 'active').map((lawyer) => (
                          <option key={lawyer.id} value={lawyer.id}>{lawyer.name}</option>
                        ))}
                      </select>
                      {assigningId === row.id && <span>{t('common.saving')}</span>}
                      {assignmentSavedId === row.id && <span className="adm-incorp-assignment__saved">{t('admin.incorporation.saved')}</span>}
                    </div>
                  </td>
                  <td className="adm-review-date" data-label={t('admin.incorporation.submitted')}>
                    {new Date(row.created_at).toLocaleDateString()}
                  </td>
                  <td className="adm-table__actions-cell">
                    <div className="adm-row-actions">
                      <Link
                        to="/admin/incorporation/$id"
                        params={{ id: row.id }}
                        className="adm-btn adm-btn--sm adm-btn--soft"
                        onClick={event => event.stopPropagation()}
                      >
                        {t('admin.incorporation.manage')}
                      </Link>
                      <button
                        type="button"
                        className="adm-btn adm-btn--sm adm-btn--danger-ghost"
                        onClick={event => {
                          event.stopPropagation();
                          openDeleteTarget(row);
                        }}
                      >
                        {t('admin.deleteItem.deleteAction')}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <PaginationControls
            page={page}
            pageSize={PAGE_SIZE}
            total={filteredRows.length}
            onPageChange={setPage}
          />
        </div>
      )}

      {deleteTarget && (
        <DeleteItemModal
          itemType="incorporation"
          itemKey={deleteTarget.id}
          itemLabel={`${deleteTarget.country}${deleteTarget.legal_form ? ` — ${deleteTarget.legal_form}` : ''} — ${deleteTarget.profiles?.name ?? '—'}`}
          summary={deleteSummary}
          summaryLoading={deleteSummaryLoading}
          deleting={deleting}
          deleteError={deleteError}
          onConfirm={() => void confirmDelete()}
          onCancel={() => {
            setDeleteTarget(null);
            setDeleteSummary(null);
          }}
        />
      )}
    </div>
  );
}
