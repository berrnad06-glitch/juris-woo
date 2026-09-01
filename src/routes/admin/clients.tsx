import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useAdmin } from '../../admin/context/AdminContext';
import { supabase } from '../../lib/supabaseClient';
import { profileFromRow, type ProfileRow } from '../../shared/lib/dbRows';
import { ConfirmModal } from '../../shared/components/ConfirmModal';
import { EmptyState } from '../../shared/components/EmptyState';
import { PaginationControls } from '../../shared/components/PaginationControls';
import { TableSkeleton } from '../../shared/components/TableSkeleton';
import type { Profile } from '../../shared/types/profile';
import { JURISDICTIONS } from '../../constants/wizardOptions';
import {
  callListInvoices,
  formatInvoiceAmount,
  formatInvoiceDate,
  invoiceStatusClass,
  type Invoice,
} from '../../shared/lib/invoices';

export const Route = createFileRoute('/admin/clients')({
  component: Clients,
});

const PAGE_SIZE = 20;

const PROFILE_COLUMNS =
  'id, name, email, company, country, plan, docs_used_standard, docs_used_premium, docs_quota_standard, docs_quota_premium, status, stripe_customer_id, stripe_subscription_id, subscription_status, current_period_end, selected_jurisdictions, jurisdiction_override';

type FormState = {
  name: string;
  email: string;
  company: string;
  country: string;
  plan: Profile['plan'];
  docs_quota_standard: string;
  docs_quota_premium: string;
  // Enterprise "custom scope" — null (disabled) uses the plan's normal
  // fixed/choosable jurisdictions; enabled sets an exact per-client list
  // that bypasses those entirely (profiles.jurisdiction_override).
  jurisdiction_override_enabled: boolean;
  jurisdiction_override_picks: string[];
};

function toForm(client: Profile): FormState {
  return {
    name: client.name,
    email: client.email,
    company: client.company ?? '',
    country: client.country ?? '',
    plan: client.plan,
    docs_quota_standard: String(client.docs_quota_standard),
    docs_quota_premium: String(client.docs_quota_premium),
    jurisdiction_override_enabled: client.jurisdiction_override !== null,
    jurisdiction_override_picks: client.jurisdiction_override ?? [],
  };
}

function Clients() {
  // Phase 7: soft-delete/deactivate via admin-client-account — real
  // hard-delete never existed and isn't added here, this replaces the
  // idea entirely.
  const { documents, updateClient, setClientStatus } = useAdmin();
  const [search, setSearch] = useState('');
  // Debounced separately from `search` so the query only re-fires ~300ms
  // after the user stops typing, instead of on every keystroke.
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<Profile[]>([]);
  const [total, setTotal] = useState(0);
  const [rowsLoading, setRowsLoading] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);
  const [editing, setEditing] = useState<Profile | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<Profile | null>(null);
  const [statusError, setStatusError] = useState('');
  // Read-only invoice visibility per client (this phase's item 7) — no
  // nav item/page, just a contained addition to the existing edit modal.
  // null = not fetched yet for this open modal; [] = fetched, none found.
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [invoicesLoading, setInvoicesLoading] = useState(false);
  const [invoicesError, setInvoicesError] = useState('');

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
        setRows(!error && data ? (data as ProfileRow[]).map(profileFromRow) : []);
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

  function openEdit(client: Profile) {
    setEditing(client);
    setForm(toForm(client));
    setInvoices(null);
    setInvoicesError('');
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
    const standard = Number(form.docs_quota_standard);
    const premium = Number(form.docs_quota_premium);
    if (!Number.isInteger(standard) || standard < 0 || !Number.isInteger(premium) || premium < 0) return;
    await updateClient(editing.id, {
      name: form.name.trim(),
      email: form.email.trim(),
      company: form.company.trim() || null,
      country: form.country.trim() || null,
      plan: form.plan,
      docs_quota_standard: standard,
      docs_quota_premium: premium,
      jurisdiction_override: form.jurisdiction_override_enabled ? form.jurisdiction_override_picks : null,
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
          placeholder="Search clients…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {statusError && <p className="adm-login-error">{statusError}</p>}

      {!rowsLoading && rows.length === 0 ? (
        <EmptyState icon="👤" title="No clients found" body="Try adjusting your search." />
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table adm-table--cards">
            <thead>
              <tr>
                <th>Name</th>
                <th>Company</th>
                <th>Country</th>
                <th>Docs used</th>
                <th>Subscription</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rowsLoading && rows.length === 0 && (
                <TableSkeleton columns={['stacked', 'text', 'text', 'stacked', 'text', 'badge', 'buttons']} />
              )}
              {rows.map(client => (
                <tr key={client.id}>
                  <td data-label="Name">
                    <div className="adm-client-cell">
                      <span className="adm-client-name">{client.name}</span>
                      <span className="adm-client-email">{client.email}</span>
                    </div>
                  </td>
                  <td data-label="Company">{client.company ?? '—'}</td>
                  <td data-label="Country">{client.country ?? '—'}</td>
                  <td data-label="Docs used">
                    <div className="adm-quota-cell">
                      <span>{docCount(client.id)} total</span>
                      <span className="adm-muted">
                        {client.docs_used_standard}/{client.docs_quota_standard} std ·{' '}
                        {client.docs_used_premium}/{client.docs_quota_premium} prem
                      </span>
                    </div>
                  </td>
                  <td data-label="Subscription">
                    <span className="adm-muted">{client.subscription_status ?? 'none'}</span>
                  </td>
                  <td data-label="Status">
                    <span className={`adm-badge adm-badge--${client.status === 'active' ? 'approved' : 'rejected'}`}>
                      {client.status === 'active' ? 'Active' : 'Deactivated'}
                    </span>
                  </td>
                  <td className="adm-table__actions-cell">
                    <div className="adm-row-actions">
                      <button className="adm-btn adm-btn--sm adm-btn--ghost" onClick={() => openEdit(client)}>
                        Edit
                      </button>
                      <button
                        className="adm-btn adm-btn--sm adm-btn--ghost"
                        onClick={() => setDeactivateTarget(client)}
                      >
                        {client.status === 'active' ? 'Deactivate' : 'Reactivate'}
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
            <h3 className="adm-modal__title">Edit client</h3>
            <div className="adm-login-field">
              <label>Name</label>
              <input
                className="adm-login-input"
                value={form.name}
                onChange={e => setForm(f => (f ? { ...f, name: e.target.value } : f))}
              />
            </div>
            <div className="adm-login-field">
              <label>Email</label>
              <input
                className="adm-login-input"
                type="email"
                value={form.email}
                onChange={e => setForm(f => (f ? { ...f, email: e.target.value } : f))}
              />
            </div>
            <div className="adm-login-field">
              <label>Company</label>
              <input
                className="adm-login-input"
                value={form.company}
                onChange={e => setForm(f => (f ? { ...f, company: e.target.value } : f))}
              />
            </div>
            <div className="adm-login-field">
              <label>Country</label>
              <input
                className="adm-login-input"
                value={form.country}
                onChange={e => setForm(f => (f ? { ...f, country: e.target.value } : f))}
              />
            </div>
            <div className="adm-login-field">
              <label>Standard docs quota / month</label>
              <input
                className="adm-login-input"
                type="number"
                min={0}
                value={form.docs_quota_standard}
                onChange={e => setForm(f => (f ? { ...f, docs_quota_standard: e.target.value } : f))}
              />
              <p className="adm-muted" style={{ marginTop: 4 }}>
                {editing.docs_used_standard} used this cycle already.
              </p>
            </div>
            <div className="adm-login-field">
              <label>Premium docs quota / month</label>
              <input
                className="adm-login-input"
                type="number"
                min={0}
                value={form.docs_quota_premium}
                onChange={e => setForm(f => (f ? { ...f, docs_quota_premium: e.target.value } : f))}
              />
              <p className="adm-muted" style={{ marginTop: 4 }}>
                {editing.docs_used_premium} used this cycle already.
              </p>
            </div>
            <div className="adm-login-field">
              <label>Subscription status</label>
              <p className="adm-muted">{editing.subscription_status ?? 'No Stripe subscription yet'}</p>
            </div>
            <div className="adm-login-field">
              <label>
                <input
                  type="checkbox"
                  checked={form.jurisdiction_override_enabled}
                  onChange={e =>
                    setForm(f => (f ? { ...f, jurisdiction_override_enabled: e.target.checked } : f))
                  }
                />{' '}
                Custom jurisdiction scope (overrides plan defaults)
              </label>
              {form.jurisdiction_override_enabled && (
                <div className="acct-jurisdiction-checks" style={{ marginTop: 8 }}>
                  {JURISDICTIONS.map(j => {
                    const checked = form.jurisdiction_override_picks.includes(j);
                    return (
                      <label key={j} className="acct-jurisdiction-check">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setForm(f =>
                              f
                                ? {
                                    ...f,
                                    jurisdiction_override_picks: checked
                                      ? f.jurisdiction_override_picks.filter(x => x !== j)
                                      : [...f.jurisdiction_override_picks, j],
                                  }
                                : f,
                            )
                          }
                        />
                        <span>{j}</span>
                      </label>
                    );
                  })}
                </div>
              )}
              <p className="adm-muted" style={{ marginTop: 4 }}>
                When enabled, this client's wizard jurisdiction list is exactly this set — the
                Enterprise "custom scope" mechanism, ignoring their plan's fixed/choosable
                jurisdictions entirely.
              </p>
            </div>
            <div className="adm-login-field">
              <label>Invoices</label>
              {invoices === null ? (
                <button
                  className="adm-btn adm-btn--sm adm-btn--ghost"
                  disabled={invoicesLoading}
                  onClick={() => void handleViewInvoices(editing.id)}
                >
                  {invoicesLoading ? 'Loading…' : 'View invoices'}
                </button>
              ) : invoicesError ? (
                <p className="adm-login-error">{invoicesError}</p>
              ) : invoices.length === 0 ? (
                <p className="adm-muted">No invoices yet.</p>
              ) : (
                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th>Invoice</th>
                        <th>Date</th>
                        <th>Plan</th>
                        <th>Amount</th>
                        <th>Status</th>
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
              <button className="adm-btn adm-btn--ghost" onClick={() => setEditing(null)}>Cancel</button>
              <button
                className="adm-btn adm-btn--primary"
                disabled={!form.name.trim() || !form.email.trim()}
                onClick={handleSave}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {deactivateTarget && (
        <ConfirmModal
          title={deactivateTarget.status === 'active' ? 'Deactivate this client?' : 'Reactivate this client?'}
          body={
            deactivateTarget.status === 'active'
              ? "They will no longer be able to sign in at all — this bans their account at the auth layer, not just a status flag. Their documents and history are kept exactly as they are, still visible to lawyers/admin."
              : 'They will be able to sign in again.'
          }
          confirmLabel={deactivateTarget.status === 'active' ? 'Deactivate' : 'Reactivate'}
          danger={deactivateTarget.status === 'active'}
          onConfirm={() => void confirmDeactivate()}
          onCancel={() => setDeactivateTarget(null)}
        />
      )}
    </div>
  );
}
