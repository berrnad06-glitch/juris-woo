import { createFileRoute } from '@tanstack/react-router';
import { Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAdmin } from '../../admin/context/AdminContext';
import { supabase } from '../../lib/supabaseClient';
import { profileFromRow, type ProfileRow } from '../../shared/lib/dbRows';
import { ConfirmModal } from '../../shared/components/ConfirmModal';
import { DeleteAccountModal } from '../../shared/components/DeleteAccountModal';
import { EmptyState } from '../../shared/components/EmptyState';
import { fetchAccountDeletionSummary, type AccountDeletionSummary } from '../../shared/lib/adminDeleteAccount';
import { PaginationControls } from '../../shared/components/PaginationControls';
import { TableSkeleton } from '../../shared/components/TableSkeleton';
import type { Profile } from '../../shared/types/profile';
import {
  callListInvoices,
  formatInvoiceAmount,
  formatInvoiceDate,
  invoiceStatusClass,
  type Invoice,
} from '../../shared/lib/invoices';
import { fetchCompanyProfile, type CompanyProfile } from '../../shared/lib/companyProfile';

export const Route = createFileRoute('/admin/clients')({
  component: Clients,
});

const PAGE_SIZE = 20;

// Phase 25: `client_company_profiles(company_name)` is a separate,
// structured "My Company" record (its own standalone page) — distinct
// from the legacy free-text `company` field below, which stays as-is in
// the database (never dropped) but is no longer displayed here (fix
// round: the two columns showed the same concept from two sources — this
// one, the real one, wins; see companyProfileName below).
// Embedded via the reverse 1:1 FK (client_company_profiles.client_id ->
// profiles.id), same embed pattern used elsewhere in this file
// (documents!client_id, etc.). monitoring_subscriptions(status) embedded
// the same way — this column used to show the legacy `subscription_status`
// field (the pre-pivot plan/subscription system), which is stale now that
// Legal Monitoring is the real active subscription product.
const PROFILE_COLUMNS =
  'id, name, email, company, country, plan, docs_used_standard, docs_used_premium, docs_quota_standard, docs_quota_premium, status, stripe_customer_id, stripe_subscription_id, subscription_status, current_period_end, selected_jurisdictions, jurisdiction_override, client_company_profiles(company_name), monitoring_subscriptions(status)';

// Local extension for the embedded relations above — kept out of the
// shared Profile/ProfileRow types since these are standalone additions,
// not core profile fields.
type ProfileRowWithExtras = ProfileRow & {
  client_company_profiles: { company_name: string | null } | null;
  monitoring_subscriptions: { status: string } | null;
};
type ClientRow = Profile & { companyProfileName: string | null; monitoringStatus: string | null };

type FormState = {
  name: string;
  email: string;
  country: string;
  plan: Profile['plan'];
};

function toForm(client: Profile): FormState {
  return {
    name: client.name,
    email: client.email,
    country: client.country ?? '',
    plan: client.plan,
  };
}

function initials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .map(part => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function Clients() {
  const { t } = useTranslation();
  // Phase 7: soft-delete/deactivate via admin-client-account — real
  // hard-delete never existed and isn't added here, this replaces the
  // idea entirely.
  const { documents, updateClient, setClientStatus, deleteAccount } = useAdmin();
  const [search, setSearch] = useState('');
  // Debounced separately from `search` so the query only re-fires ~300ms
  // after the user stops typing, instead of on every keystroke.
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<Profile['status'] | 'all'>('all');
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<ClientRow[]>([]);
  const [total, setTotal] = useState(0);
  const [rowsLoading, setRowsLoading] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);
  const [editing, setEditing] = useState<ClientRow | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<Profile | null>(null);
  const [statusError, setStatusError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Profile | null>(null);
  const [deleteSummary, setDeleteSummary] = useState<AccountDeletionSummary | null>(null);
  const [deleteSummaryLoading, setDeleteSummaryLoading] = useState(false);
  const [deleteSummaryError, setDeleteSummaryError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  // Read-only invoice visibility per client (this phase's item 7) — no
  // nav item/page, just a contained addition to the existing edit modal.
  // null = not fetched yet for this open modal; [] = fetched, none found.
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [invoicesLoading, setInvoicesLoading] = useState(false);
  const [invoicesError, setInvoicesError] = useState('');
  // Fix round: the edit modal never actually fetched client_company_profiles
  // (only the table's already-loaded companyProfileName existed) — this is
  // the full row, fetched fresh per opened modal so every field is
  // available for the "view full profile" detail view below, not just the
  // name shown in the list.
  const [editingCompanyProfile, setEditingCompanyProfile] = useState<CompanyProfile | null>(null);
  const [editingCompanyProfileLoading, setEditingCompanyProfileLoading] = useState(false);
  // Full-profile detail viewer — opened either from the table's Company
  // cell or from the edit modal, both routing through the same
  // openProfileView() so there's one fetch/render path.
  const [viewingProfileOpen, setViewingProfileOpen] = useState(false);
  const [viewingProfile, setViewingProfile] = useState<CompanyProfile | null>(null);
  const [viewingProfileName, setViewingProfileName] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  // Reset to page 1 whenever the search term actually changes the query,
  // not on every keystroke — this fires once the debounce above settles.
  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, sort, statusFilter]);

  useEffect(() => {
    let cancelled = false;
    setRowsLoading(true);
    const from = (page - 1) * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    // `profiles.role` (denormalized from auth.users, see the migration
    // comment) filters out the small number of legacy admin/lawyer
    // accounts that have a stray profiles row from before handle_new_user
    // was gated to client-only inserts — this list is clients only.
    let query = supabase.from('profiles').select(PROFILE_COLUMNS, { count: 'exact' }).eq('role', 'client');
    if (debouncedSearch.trim()) {
      const term = debouncedSearch.trim().replace(/[%,]/g, '');
      query = query.or(`name.ilike.%${term}%,email.ilike.%${term}%,company.ilike.%${term}%`);
    }
    if (statusFilter !== 'all') query = query.eq('status', statusFilter);
    query
      .order('created_at', { ascending: sort === 'oldest' })
      .range(from, to)
      .then(({ data, error, count }) => {
        if (cancelled) return;
        setRows(
          !error && data
            ? (data as unknown as ProfileRowWithExtras[]).map(row => ({
                ...profileFromRow(row),
                companyProfileName: row.client_company_profiles?.company_name ?? null,
                monitoringStatus: row.monitoring_subscriptions?.status ?? null,
              }))
            : [],
        );
        setTotal(count ?? 0);
        setRowsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page, debouncedSearch, reloadToken, sort, statusFilter]);

  function refetchCurrentPage() {
    setReloadToken(t => t + 1);
  }

  function docCount(clientId: string) {
    return documents.filter(d => d.client.id === clientId).length;
  }

  function openEdit(client: ClientRow) {
    setEditing(client);
    setForm(toForm(client));
    setInvoices(null);
    setInvoicesError('');
    setEditingCompanyProfile(null);
    setEditingCompanyProfileLoading(true);
    void fetchCompanyProfile(client.id).then(profile => {
      setEditingCompanyProfile(profile);
      setEditingCompanyProfileLoading(false);
    });
  }

  function openProfileView(clientId: string, name: string) {
    setViewingProfileOpen(true);
    setViewingProfileName(name);
    setViewingProfile(null);
    void fetchCompanyProfile(clientId).then(setViewingProfile);
  }

  async function handleViewInvoices(clientId: string) {
    setInvoicesLoading(true);
    setInvoicesError('');
    const result = await callListInvoices(clientId);
    setInvoicesLoading(false);
    if (!result.ok) {
      setInvoicesError(result.message);
      return;
    }
    setInvoices(result.invoices);
  }

  async function handleSave() {
    if (!editing || !form) return;
    if (!form.name.trim() || !form.email.trim()) return;
    await updateClient(editing.id, {
      name: form.name.trim(),
      email: form.email.trim(),
      country: form.country.trim() || null,
      plan: form.plan,
    });
    setEditing(null);
    setForm(null);
    refetchCurrentPage();
  }

  async function confirmDeactivate() {
    if (!deactivateTarget) return;
    setStatusError('');
    const nextStatus = deactivateTarget.status === 'active' ? 'deactivated' : 'active';
    const result = await setClientStatus(deactivateTarget.id, nextStatus);
    if (!result.ok) setStatusError(result.message);
    setDeactivateTarget(null);
    refetchCurrentPage();
  }

  function openDeleteTarget(client: Profile) {
    setDeleteTarget(client);
    setDeleteSummary(null);
    setDeleteSummaryError('');
    setDeleteError('');
    setDeleteSummaryLoading(true);
    void fetchAccountDeletionSummary('client', client.id).then(result => {
      setDeleteSummaryLoading(false);
      if (!result.ok) {
        setDeleteSummaryError(result.message);
        return;
      }
      setDeleteSummary(result);
    });
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    const result = await deleteAccount('client', deleteTarget.id);
    setDeleting(false);
    if (!result.ok) {
      setDeleteError(result.message);
      return;
    }
    setDeleteTarget(null);
    setDeleteSummary(null);
    refetchCurrentPage();
  }

  return (
    <div className="adm-clients">
      <div className="adm-clients-toolbar">
        <div className="adm-queue-search adm-clients-search">
          <Search size={16} aria-hidden="true" />
          <input
            className="adm-input"
            type="search"
            placeholder={t('admin.clients.searchPlaceholder')}
            aria-label={t('admin.clients.searchLabel')}
            value={search}
            onChange={event => setSearch(event.target.value)}
          />
          {search && (
            <button
              type="button"
              className="adm-queue-search__clear"
              aria-label={t('admin.clients.clearSearch')}
              onClick={() => setSearch('')}
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>

        <select
          className="adm-select"
          value={statusFilter}
          aria-label={t('admin.clients.statusFilter')}
          onChange={event => setStatusFilter(event.target.value as Profile['status'] | 'all')}
        >
          <option value="all">{t('admin.clients.allStatuses')}</option>
          <option value="active">{t('admin.clients.active')}</option>
          <option value="deactivated">{t('admin.clients.deactivated')}</option>
        </select>

        <select
          className="adm-select"
          value={sort}
          aria-label={t('admin.clients.sortLabel')}
          onChange={event => setSort(event.target.value as 'newest' | 'oldest')}
        >
          <option value="newest">{t('admin.clients.sortNewest')}</option>
          <option value="oldest">{t('admin.clients.sortOldest')}</option>
        </select>
      </div>

      {statusError && <p className="adm-login-error">{statusError}</p>}

      {!rowsLoading && rows.length === 0 ? (
        <EmptyState icon="👤" title={t('admin.clients.emptyTitle')} body={t('admin.clients.emptyBody')} />
      ) : (
        <div className="adm-table-wrap adm-table-wrap--panel adm-clients-table-wrap">
          <table className="adm-table adm-table--cards adm-clients-table">
            <thead>
              <tr>
                <th>{t('admin.clients.table.name')}</th>
                <th>{t('admin.clients.table.company')}</th>
                <th>{t('admin.clients.table.country')}</th>
                <th>{t('admin.clients.table.docsUsed')}</th>
                <th>{t('admin.clients.table.subscription')}</th>
                <th>{t('admin.clients.table.status')}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rowsLoading && rows.length === 0 && (
                <TableSkeleton columns={['stacked', 'text', 'text', 'stacked', 'text', 'badge', 'buttons']} />
              )}
              {rows.map(client => (
                <tr
                  key={client.id}
                  className={`adm-client-row adm-client-row--${client.status}`}
                  tabIndex={0}
                  aria-label={t('admin.clients.editClientLabel', { client: client.name })}
                  onClick={() => openEdit(client)}
                  onKeyDown={event => {
                    if (event.key === 'Enter') openEdit(client);
                  }}
                >
                  <td data-label={t('admin.clients.table.name')}>
                    <div className="adm-review-client">
                      <span className="adm-review-client__avatar" aria-hidden="true">{initials(client.name)}</span>
                      <div className="adm-client-cell">
                        <span className="adm-client-name">{client.name}</span>
                        <span className="adm-client-email">{client.email}</span>
                      </div>
                    </div>
                  </td>
                  <td data-label={t('admin.clients.table.company')}>
                    {client.companyProfileName ? (
                      <button
                        type="button"
                        className="adm-company-link"
                        onClick={event => {
                          event.stopPropagation();
                          openProfileView(client.id, client.companyProfileName!);
                        }}
                      >
                        {client.companyProfileName}
                      </button>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td data-label={t('admin.clients.table.country')}>
                    {client.country ? <span className="adm-data-chip adm-data-chip--neutral">{client.country}</span> : '—'}
                  </td>
                  <td data-label={t('admin.clients.table.docsUsed')}>
                    <strong>{docCount(client.id)} {t('admin.clients.docsTotal')}</strong>
                  </td>
                  <td data-label={t('admin.clients.table.subscription')}>
                    {client.monitoringStatus ? (
                      <span className={`adm-badge adm-badge--${client.monitoringStatus === 'active' ? 'approved' : client.monitoringStatus === 'trialing' ? 'pending-review' : 'rejected'}`}>
                        {t(`dashboard.monitoring.status.${client.monitoringStatus}`)}
                      </span>
                    ) : (
                      <span className="adm-muted">—</span>
                    )}
                  </td>
                  <td data-label={t('admin.clients.table.status')}>
                    <span className={`adm-badge adm-badge--${client.status === 'active' ? 'approved' : 'rejected'}`}>
                      {client.status === 'active' ? t('admin.clients.active') : t('admin.clients.deactivated')}
                    </span>
                  </td>
                  <td className="adm-table__actions-cell">
                    <div className="adm-row-actions">
                      <button
                        className="adm-btn adm-btn--sm adm-btn--soft"
                        onClick={event => {
                          event.stopPropagation();
                          openEdit(client);
                        }}
                      >
                        {t('common.edit')}
                      </button>
                      <button
                        className={`adm-btn adm-btn--sm ${client.status === 'active' ? 'adm-btn--danger-ghost' : 'adm-btn--ghost'}`}
                        onClick={event => {
                          event.stopPropagation();
                          setDeactivateTarget(client);
                        }}
                      >
                        {client.status === 'active' ? t('admin.clients.deactivate') : t('admin.clients.reactivate')}
                      </button>
                      <button
                        className="adm-btn adm-btn--sm adm-btn--danger-ghost"
                        onClick={event => {
                          event.stopPropagation();
                          openDeleteTarget(client);
                        }}
                      >
                        {t('admin.deleteAccount.deleteAction')}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <PaginationControls page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
        </div>
      )}

      {editing && form && (
        <div className="adm-modal-overlay" onClick={() => setEditing(null)}>
          <div className="adm-modal" onClick={e => e.stopPropagation()}>
            <h3 className="adm-modal__title">{t('admin.clients.modalTitle')}</h3>
            <div className="adm-login-field">
              <label>{t('admin.clients.fields.name')}</label>
              <input
                className="adm-login-input"
                value={form.name}
                onChange={e => setForm(f => (f ? { ...f, name: e.target.value } : f))}
              />
            </div>
            <div className="adm-login-field">
              <label>{t('admin.clients.fields.email')}</label>
              <input
                className="adm-login-input"
                type="email"
                value={form.email}
                onChange={e => setForm(f => (f ? { ...f, email: e.target.value } : f))}
              />
            </div>
            {/* Fix round: the legacy `profiles.company` free-text input that
                used to live here is gone — "Company profile" below (the
                real client_company_profiles data) is now the single source
                of truth in this modal too, matching the Account page and
                the Clients list table. The column itself is untouched in
                the database. This used to show nothing at all — the modal never
                fetched client_company_profiles, so a client's real saved
                company (e.g. John Martin's "NovaTech Solutions") never
                appeared anywhere here. */}
            <div className="adm-login-field">
              <label>{t('admin.clients.fields.companyProfile')}</label>
              {editingCompanyProfileLoading ? (
                <p className="adm-muted" style={{ margin: 0 }}>{t('common.loading')}</p>
              ) : editingCompanyProfile?.company_name ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span>
                    {editingCompanyProfile.company_name}
                    {editingCompanyProfile.activity ? ` — ${editingCompanyProfile.activity}` : ''}
                  </span>
                  <button
                    type="button"
                    className="adm-btn adm-btn--sm adm-btn--ghost"
                    onClick={() => openProfileView(editing.id, editingCompanyProfile.company_name!)}
                  >
                    {t('admin.clients.viewProfile')}
                  </button>
                </div>
              ) : (
                <p className="adm-muted" style={{ margin: 0 }}>{t('admin.clients.noCompanyProfile')}</p>
              )}
            </div>
            <div className="adm-login-field">
              <label>{t('admin.clients.fields.country')}</label>
              <input
                className="adm-login-input"
                value={form.country}
                onChange={e => setForm(f => (f ? { ...f, country: e.target.value } : f))}
              />
            </div>
            <div className="adm-login-field">
              <label>{t('admin.clients.invoicesLabel')}</label>
              {invoices === null ? (
                <button
                  className="adm-btn adm-btn--sm adm-btn--ghost"
                  disabled={invoicesLoading}
                  onClick={() => void handleViewInvoices(editing.id)}
                >
                  {invoicesLoading ? t('common.loading') : t('admin.clients.viewInvoices')}
                </button>
              ) : invoicesError ? (
                <p className="adm-login-error">{invoicesError}</p>
              ) : invoices.length === 0 ? (
                <p className="adm-muted">{t('admin.clients.noInvoicesYet')}</p>
              ) : (
                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th>{t('admin.clients.invoiceTable.invoice')}</th>
                        <th>{t('admin.clients.invoiceTable.date')}</th>
                        <th>{t('admin.clients.invoiceTable.plan')}</th>
                        <th>{t('admin.clients.invoiceTable.amount')}</th>
                        <th>{t('admin.clients.invoiceTable.status')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invoices.map(inv => (
                        <tr key={inv.id}>
                          <td><code style={{ fontSize: 12 }}>{inv.number ?? inv.id}</code></td>
                          <td>{formatInvoiceDate(inv.created)}</td>
                          <td>{inv.planLabel ?? '—'}</td>
                          <td>{formatInvoiceAmount(inv.amountPaid, inv.currency)}</td>
                          <td>
                            <span className={`clt-status ${invoiceStatusClass(inv.status)}`}>
                              {inv.status.charAt(0).toUpperCase() + inv.status.slice(1)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <div className="adm-modal__actions">
              <button className="adm-btn adm-btn--ghost" onClick={() => setEditing(null)}>{t('common.cancel')}</button>
              <button
                className="adm-btn adm-btn--primary"
                disabled={!form.name.trim() || !form.email.trim()}
                onClick={handleSave}
              >
                {t('common.save')}
              </button>
            </div>
          </div>
        </div>
      )}

      {viewingProfileOpen && (
        <div className="adm-modal-overlay" onClick={() => setViewingProfileOpen(false)}>
          <div className="adm-modal" onClick={e => e.stopPropagation()}>
            <h3 className="adm-modal__title">{viewingProfileName}</h3>
            {viewingProfile ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="adm-meta-block">
                  <label>{t('dashboard.myCompany.fields.legalForm')}</label>
                  <span>{viewingProfile.legal_form ?? '—'}</span>
                </div>
                <div className="adm-meta-block">
                  <label>{t('dashboard.myCompany.fields.registrationNumber')}</label>
                  <span>{viewingProfile.registration_number ?? '—'}</span>
                </div>
                <div className="adm-meta-block">
                  <label>{t('dashboard.myCompany.fields.country')}</label>
                  <span>{viewingProfile.country ?? '—'}</span>
                </div>
                <div className="adm-meta-block">
                  <label>{t('dashboard.myCompany.fields.directorName')}</label>
                  <span>{viewingProfile.director_name ?? '—'}</span>
                </div>
                <div className="adm-meta-block">
                  <label>{t('dashboard.myCompany.fields.activity')}</label>
                  <span>{viewingProfile.activity ?? '—'}</span>
                </div>
                <div className="adm-meta-block">
                  <label>{t('dashboard.myCompany.fields.address')}</label>
                  <span>{viewingProfile.address ?? '—'}</span>
                </div>
                <div className="adm-meta-block">
                  <label>{t('dashboard.myCompany.fields.description')}</label>
                  <span>{viewingProfile.description ?? '—'}</span>
                </div>
              </div>
            ) : (
              <p className="adm-muted">{t('common.loading')}</p>
            )}
            <div className="adm-modal__actions">
              <button className="adm-btn adm-btn--ghost" onClick={() => setViewingProfileOpen(false)}>
                {t('common.cancel')}
              </button>
            </div>
          </div>
        </div>
      )}

      {deactivateTarget && (
        <ConfirmModal
          title={deactivateTarget.status === 'active' ? t('admin.clients.deactivateConfirmTitle') : t('admin.clients.reactivateConfirmTitle')}
          body={
            deactivateTarget.status === 'active'
              ? t('admin.clients.deactivateConfirmBody')
              : t('admin.clients.reactivateConfirmBody')
          }
          confirmLabel={deactivateTarget.status === 'active' ? t('admin.clients.deactivate') : t('admin.clients.reactivate')}
          danger={deactivateTarget.status === 'active'}
          onConfirm={() => void confirmDeactivate()}
          onCancel={() => setDeactivateTarget(null)}
        />
      )}

      {deleteTarget && (
        <DeleteAccountModal
          accountType="client"
          accountEmail={deleteTarget.email}
          summary={deleteSummary}
          summaryLoading={deleteSummaryLoading}
          summaryError={deleteSummaryError}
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
