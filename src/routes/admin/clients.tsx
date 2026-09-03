import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAdmin } from '../../admin/context/AdminContext';
import { supabase } from '../../lib/supabaseClient';
import { profileFromRow, type ProfileRow } from '../../shared/lib/dbRows';
import { ConfirmModal } from '../../shared/components/ConfirmModal';
import { EmptyState } from '../../shared/components/EmptyState';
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
  company: string;
  country: string;
  plan: Profile['plan'];
};

function toForm(client: Profile): FormState {
  return {
    name: client.name,
    email: client.email,
    company: client.company ?? '',
    country: client.country ?? '',
    plan: client.plan,
  };
}

function Clients() {
  const { t } = useTranslation();
  // Phase 7: soft-delete/deactivate via admin-client-account — real
  // hard-delete never existed and isn't added here, this replaces the
  // idea entirely.
  const { documents, updateClient, setClientStatus } = useAdmin();
  const [search, setSearch] = useState('');
  // Debounced separately from `search` so the query only re-fires ~300ms
  // after the user stops typing, instead of on every keystroke.
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<ClientRow[]>([]);
  const [total, setTotal] = useState(0);
  const [rowsLoading, setRowsLoading] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);
  const [editing, setEditing] = useState<ClientRow | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<Profile | null>(null);
  const [statusError, setStatusError] = useState('');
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
  }, [debouncedSearch]);

  useEffect(() => {
    let cancelled = false;
    setRowsLoading(true);
    const from = (page - 1) * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    let query = supabase.from('profiles').select(PROFILE_COLUMNS, { count: 'exact' });
    if (debouncedSearch.trim()) {
      const term = debouncedSearch.trim().replace(/[%,]/g, '');
      query = query.or(`name.ilike.%${term}%,email.ilike.%${term}%,company.ilike.%${term}%`);
    }
    query
      .order('created_at', { ascending: false })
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
  }, [page, debouncedSearch, reloadToken]);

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
      company: form.company.trim() || null,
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

  return (
    <div className="adm-clients">
      <div className="adm-search-bar">
        <input
          className="adm-input"
          type="search"
          placeholder={t('admin.clients.searchPlaceholder')}
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {statusError && <p className="adm-login-error">{statusError}</p>}

      {!rowsLoading && rows.length === 0 ? (
        <EmptyState icon="👤" title={t('admin.clients.emptyTitle')} body={t('admin.clients.emptyBody')} />
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table adm-table--cards">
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
                <tr key={client.id}>
                  <td data-label={t('admin.clients.table.name')}>
                    <div className="adm-client-cell">
                      <span className="adm-client-name">{client.name}</span>
                      <span className="adm-client-email">{client.email}</span>
                    </div>
                  </td>
                  <td data-label={t('admin.clients.table.company')}>
                    {client.companyProfileName ? (
                      <button
                        type="button"
                        className="jw-btn-text"
                        style={{ fontSize: 'inherit' }}
                        onClick={() => openProfileView(client.id, client.companyProfileName!)}
                      >
                        {client.companyProfileName}
                      </button>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td data-label={t('admin.clients.table.country')}>{client.country ?? '—'}</td>
                  <td data-label={t('admin.clients.table.docsUsed')}>
                    <div className="adm-quota-cell">
                      <span>{docCount(client.id)} {t('admin.clients.docsTotal')}</span>
                      <span className="adm-muted">
                        {client.docs_used_standard}/{client.docs_quota_standard} {t('admin.clients.stdAbbr')} ·{' '}
                        {client.docs_used_premium}/{client.docs_quota_premium} {t('admin.clients.premAbbr')}
                      </span>
                    </div>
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
                      <button className="adm-btn adm-btn--sm adm-btn--ghost" onClick={() => openEdit(client)}>
                        {t('common.edit')}
                      </button>
                      <button
                        className="adm-btn adm-btn--sm adm-btn--ghost"
                        onClick={() => setDeactivateTarget(client)}
                      >
                        {client.status === 'active' ? t('admin.clients.deactivate') : t('admin.clients.reactivate')}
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
            <div className="adm-login-field">
              <label>{t('admin.clients.fields.company')}</label>
              <input
                className="adm-login-input"
                value={form.company}
                onChange={e => setForm(f => (f ? { ...f, company: e.target.value } : f))}
              />
            </div>
            {/* Fix round: this used to show nothing at all — the modal never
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
    </div>
  );
}
