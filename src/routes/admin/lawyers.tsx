import { createFileRoute } from '@tanstack/react-router';
import { Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAdmin } from '../../admin/context/AdminContext';
import { supabase } from '../../lib/supabaseClient';
import { lawyerFromRow, type LawyerRow } from '../../shared/lib/dbRows';
import { ConfirmModal } from '../../shared/components/ConfirmModal';
import { DeleteAccountModal } from '../../shared/components/DeleteAccountModal';
import { EmptyState } from '../../shared/components/EmptyState';
import { fetchAccountDeletionSummary, type AccountDeletionSummary } from '../../shared/lib/adminDeleteAccount';
import { PaginationControls } from '../../shared/components/PaginationControls';
import { TableSkeleton } from '../../shared/components/TableSkeleton';
import type { Lawyer } from '../../shared/types/document';

export const Route = createFileRoute('/admin/lawyers')({
  component: LawyersAdmin,
});

const PAGE_SIZE = 20;

type FormState = {
  name: string;
  email: string;
  specialization: string;
  jurisdictions: string;
  languages: string;
};

const EMPTY_FORM: FormState = { name: '', email: '', specialization: '', jurisdictions: '', languages: '' };

function toList(v: string) {
  return v.split(',').map(s => s.trim()).filter(Boolean);
}

function initials(name: string) {
  return name
    .split(' ')
    .map(p => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function CompactTags({ values, moreLabel }: { values: string[]; moreLabel: (count: number) => string }) {
  if (values.length === 0) return <span className="adm-muted">—</span>;
  const visible = values.slice(0, 2);
  return (
    <div className="adm-lawyer-tags" title={values.join(', ')}>
      {visible.map(value => <span key={value} className="adm-lawyer-tag">{value}</span>)}
      {values.length > visible.length && (
        <span className="adm-lawyer-tag adm-lawyer-tag--more">{moreLabel(values.length - visible.length)}</span>
      )}
    </div>
  );
}

function LawyersAdmin() {
  const { t } = useTranslation();
  const { addLawyer, updateLawyer, setLawyerStatus, deleteAccount } = useAdmin();
  const [modal, setModal] = useState<'create' | 'edit' | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState<Lawyer | null>(null);
  const [statusError, setStatusError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Lawyer | null>(null);
  const [deleteSummary, setDeleteSummary] = useState<AccountDeletionSummary | null>(null);
  const [deleteSummaryLoading, setDeleteSummaryLoading] = useState(false);
  const [deleteSummaryError, setDeleteSummaryError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [passwordCopied, setPasswordCopied] = useState(false);
  // Phase 6: the temp password is shown exactly once, in this piece of
  // state only — never written to localStorage, never persisted, cleared
  // the moment the reveal modal is dismissed.
  const [revealedPassword, setRevealedPassword] = useState<{ name: string; email: string; password: string } | null>(null);

  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<Lawyer[]>([]);
  const [total, setTotal] = useState(0);
  const [rowsLoading, setRowsLoading] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<Lawyer['status'] | 'all'>('all');
  const [accountFilter, setAccountFilter] = useState<'all' | 'provisioned' | 'unprovisioned'>('all');
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [accountFilter, debouncedSearch, sort, statusFilter]);

  useEffect(() => {
    let cancelled = false;
    setRowsLoading(true);
    const from = (page - 1) * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    let query = supabase
      .from('lawyers')
      .select('*', { count: 'exact' });
    if (debouncedSearch.trim()) {
      const term = debouncedSearch.trim().replace(/[%,]/g, '');
      query = query.or(`name.ilike.%${term}%,email.ilike.%${term}%`);
    }
    if (statusFilter !== 'all') query = query.eq('status', statusFilter);
    if (accountFilter === 'provisioned') query = query.not('auth_user_id', 'is', null);
    if (accountFilter === 'unprovisioned') query = query.is('auth_user_id', null);
    query
      .order('created_at', { ascending: sort === 'oldest' })
      .range(from, to)
      .then(({ data, error, count }) => {
        if (cancelled) return;
        setRows(!error && data ? (data as LawyerRow[]).map(lawyerFromRow) : []);
        setTotal(count ?? 0);
        setRowsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [accountFilter, debouncedSearch, page, reloadToken, sort, statusFilter]);

  function refetchCurrentPage() {
    setReloadToken(t => t + 1);
  }

  function openCreate() {
    setForm(EMPTY_FORM);
    setFormError('');
    setEditingId(null);
    setModal('create');
  }

  function openEdit(lawyer: Lawyer) {
    setForm({
      name: lawyer.name,
      email: lawyer.email,
      specialization: lawyer.specialization.join(', '),
      jurisdictions: lawyer.jurisdictions.join(', '),
      languages: lawyer.languages.join(', '),
    });
    setFormError('');
    setEditingId(lawyer.id);
    setModal('edit');
  }

  const editingLawyer = editingId ? rows.find(l => l.id === editingId) : null;
  // Known gap (Phase 6, explicitly deferred): changing a lawyer's email
  // once they have a real account would need to update auth.users and
  // lawyers.email together, which this phase doesn't build. Editing is
  // safe only while auth_user_id is still null (no real account yet).
  const emailLocked = modal === 'edit' && !!editingLawyer?.auth_user_id;

  async function handleSave() {
    const payload = {
      name: form.name.trim(),
      email: form.email.trim(),
      specialization: toList(form.specialization),
      jurisdictions: toList(form.jurisdictions),
      languages: toList(form.languages),
    };
    if (!payload.name || !payload.email) return;

    setSaving(true);
    setFormError('');

    if (modal === 'create') {
      const result = await addLawyer(payload);
      setSaving(false);
      if (!result.ok) {
        setFormError(result.message);
        return;
      }
      setModal(null);
      setEditingId(null);
      if ('tempPassword' in result) {
        setPasswordCopied(false);
        setRevealedPassword({ name: payload.name, email: payload.email, password: result.tempPassword });
      }
      refetchCurrentPage();
    } else if (editingId) {
      await updateLawyer(editingId, { ...payload, avatar_initials: initials(payload.name || '??') });
      setSaving(false);
      setModal(null);
      setEditingId(null);
      refetchCurrentPage();
    }
  }

  async function confirmDeactivate() {
    if (!deactivateTarget) return;
    setStatusError('');
    const nextStatus = deactivateTarget.status === 'active' ? 'inactive' : 'active';
    const result = await setLawyerStatus(deactivateTarget.id, nextStatus);
    if (!result.ok) setStatusError(result.message);
    setDeactivateTarget(null);
    refetchCurrentPage();
  }

  function openDeleteTarget(lawyer: Lawyer) {
    setDeleteTarget(lawyer);
    setDeleteSummary(null);
    setDeleteSummaryError('');
    setDeleteError('');
    setDeleteSummaryLoading(true);
    void fetchAccountDeletionSummary('lawyer', lawyer.id).then(result => {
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
    const result = await deleteAccount('lawyer', deleteTarget.id);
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
      <div className="adm-section-header adm-section-header--actions-only">
        <button className="adm-btn adm-btn--primary adm-btn--sm" onClick={openCreate}>
          {t('admin.lawyersPage.addLawyer')}
        </button>
      </div>

      <div className="adm-lawyers-toolbar">
        <div className="adm-queue-search adm-lawyers-search">
          <Search size={16} aria-hidden="true" />
          <input
            className="adm-input"
            type="search"
            value={search}
            placeholder={t('admin.lawyersPage.searchPlaceholder')}
            aria-label={t('admin.lawyersPage.searchLabel')}
            onChange={event => setSearch(event.target.value)}
          />
          {search && (
            <button
              type="button"
              className="adm-queue-search__clear"
              aria-label={t('admin.lawyersPage.clearSearch')}
              onClick={() => setSearch('')}
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>

        <select
          className="adm-select"
          value={statusFilter}
          aria-label={t('admin.lawyersPage.statusFilter')}
          onChange={event => setStatusFilter(event.target.value as Lawyer['status'] | 'all')}
        >
          <option value="all">{t('admin.lawyersPage.allStatuses')}</option>
          <option value="active">{t('admin.lawyersPage.active')}</option>
          <option value="inactive">{t('admin.lawyersPage.inactive')}</option>
        </select>

        <select
          className="adm-select"
          value={accountFilter}
          aria-label={t('admin.lawyersPage.accountFilter')}
          onChange={event => setAccountFilter(event.target.value as 'all' | 'provisioned' | 'unprovisioned')}
        >
          <option value="all">{t('admin.lawyersPage.allAccounts')}</option>
          <option value="provisioned">{t('admin.lawyersPage.provisioned')}</option>
          <option value="unprovisioned">{t('admin.lawyersPage.noLoginYet')}</option>
        </select>

        <select
          className="adm-select"
          value={sort}
          aria-label={t('admin.lawyersPage.sortLabel')}
          onChange={event => setSort(event.target.value as 'newest' | 'oldest')}
        >
          <option value="newest">{t('admin.lawyersPage.sortNewest')}</option>
          <option value="oldest">{t('admin.lawyersPage.sortOldest')}</option>
        </select>
      </div>

      {statusError && <p className="adm-login-error">{statusError}</p>}

      {!rowsLoading && rows.length === 0 ? (
        <EmptyState
          icon="⚖️"
          title={t('admin.lawyersPage.emptyTitle')}
          body={t('admin.lawyersPage.emptyBody')}
        />
      ) : (
      <div className="adm-table-wrap adm-table-wrap--panel adm-lawyers-table-wrap">
        <table className="adm-table adm-table--cards adm-lawyers-table">
          <thead>
            <tr>
              <th>{t('admin.lawyersPage.table.lawyer')}</th>
              <th>{t('admin.lawyersPage.table.specialization')}</th>
              <th>{t('admin.lawyersPage.table.jurisdictions')}</th>
              <th>{t('admin.lawyersPage.table.languages')}</th>
              <th>{t('admin.lawyersPage.table.activeCases')}</th>
              <th>{t('admin.lawyersPage.table.account')}</th>
              <th>{t('admin.lawyersPage.table.status')}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rowsLoading && rows.length === 0 && (
              <TableSkeleton columns={['stacked', 'text', 'text', 'text', 'text', 'badge', 'badge', 'buttons']} />
            )}
            {rows.map(l => (
              <tr
                key={l.id}
                className={`adm-lawyer-row adm-lawyer-row--${l.status}`}
                tabIndex={0}
                aria-label={t('admin.lawyersPage.editLawyerLabel', { lawyer: l.name })}
                onClick={() => openEdit(l)}
                onKeyDown={event => {
                  if (event.key === 'Enter') openEdit(l);
                }}
              >
                <td data-label={t('admin.lawyersPage.table.lawyer')}>
                  <div className="adm-review-client">
                    <span className="adm-lawyer-table-avatar" aria-hidden="true">{l.avatar_initials || initials(l.name)}</span>
                    <div className="adm-client-cell">
                      <span className="adm-client-name">{l.name}</span>
                      <span className="adm-client-email">{l.email}</span>
                    </div>
                  </div>
                </td>
                <td data-label={t('admin.lawyersPage.table.specialization')}>
                  <CompactTags values={l.specialization} moreLabel={count => t('admin.lawyersPage.moreTags', { count })} />
                </td>
                <td data-label={t('admin.lawyersPage.table.jurisdictions')}>
                  <CompactTags values={l.jurisdictions} moreLabel={count => t('admin.lawyersPage.moreTags', { count })} />
                </td>
                <td data-label={t('admin.lawyersPage.table.languages')}>
                  <CompactTags values={l.languages} moreLabel={count => t('admin.lawyersPage.moreTags', { count })} />
                </td>
                <td data-label={t('admin.lawyersPage.table.activeCases')}>
                  <span className={`adm-workload adm-workload--${l.active_cases >= 8 ? 'high' : l.active_cases >= 4 ? 'medium' : 'low'}`}>
                    <strong>{l.active_cases}</strong>
                    <span>{t('admin.lawyersPage.casesShort')}</span>
                  </span>
                </td>
                <td data-label={t('admin.lawyersPage.table.account')}>
                  <span className={`adm-badge adm-badge--${l.auth_user_id ? 'approved' : 'pending'}`}>
                    {l.auth_user_id ? t('admin.lawyersPage.provisioned') : t('admin.lawyersPage.noLoginYet')}
                  </span>
                </td>
                <td data-label={t('admin.lawyersPage.table.status')}>
                  <span className={`adm-badge adm-badge--${l.status === 'active' ? 'approved' : 'rejected'}`}>
                    {l.status === 'active' ? t('admin.lawyersPage.active') : t('admin.lawyersPage.inactive')}
                  </span>
                </td>
                <td className="adm-table__actions-cell">
                  <div className="adm-row-actions">
                    <button
                      className="adm-btn adm-btn--sm adm-btn--soft"
                      onClick={event => {
                        event.stopPropagation();
                        openEdit(l);
                      }}
                    >
                      {t('common.edit')}
                    </button>
                    <button
                      className={`adm-btn adm-btn--sm ${l.status === 'active' ? 'adm-btn--danger-ghost' : 'adm-btn--ghost'}`}
                      onClick={event => {
                        event.stopPropagation();
                        setDeactivateTarget(l);
                      }}
                    >
                      {l.status === 'active' ? t('admin.clients.deactivate') : t('admin.clients.reactivate')}
                    </button>
                    <button
                      className="adm-btn adm-btn--sm adm-btn--danger-ghost"
                      onClick={event => {
                        event.stopPropagation();
                        openDeleteTarget(l);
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

      {(modal === 'create' || modal === 'edit') && (
        <div className="adm-modal-overlay" onClick={() => setModal(null)}>
          <div className="adm-modal" onClick={e => e.stopPropagation()}>
            <h3 className="adm-modal__title">{modal === 'create' ? t('admin.lawyersPage.addLawyerModalTitle') : t('admin.lawyersPage.editLawyerModalTitle')}</h3>
            <div className="adm-login-field">
              <label>{t('admin.lawyersPage.fields.name')}</label>
              <input
                className="adm-login-input"
                value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="adm-login-field">
              <label>{t('admin.lawyersPage.fields.email')}{emailLocked ? t('admin.lawyersPage.fields.emailLockedSuffix') : ''}</label>
              <input
                className="adm-login-input"
                type="email"
                value={form.email}
                readOnly={emailLocked}
                title={emailLocked ? t('admin.lawyersPage.fields.emailLockedTitle') : undefined}
                onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
              />
            </div>
            <div className="adm-login-field">
              <label>{t('admin.lawyersPage.fields.specializations')}</label>
              <input
                className="adm-login-input"
                value={form.specialization}
                onChange={e => setForm(f => ({ ...f, specialization: e.target.value }))}
              />
            </div>
            <div className="adm-login-field">
              <label>{t('admin.lawyersPage.fields.jurisdictions')}</label>
              <input
                className="adm-login-input"
                value={form.jurisdictions}
                onChange={e => setForm(f => ({ ...f, jurisdictions: e.target.value }))}
              />
            </div>
            <div className="adm-login-field">
              <label>{t('admin.lawyersPage.fields.languages')}</label>
              <input
                className="adm-login-input"
                value={form.languages}
                onChange={e => setForm(f => ({ ...f, languages: e.target.value }))}
              />
            </div>
            {formError && <p className="adm-login-error">{formError}</p>}
            <div className="adm-modal__actions">
              <button className="adm-btn adm-btn--ghost" onClick={() => setModal(null)}>{t('common.cancel')}</button>
              <button
                className="adm-btn adm-btn--primary"
                disabled={!form.name.trim() || !form.email.trim() || saving}
                onClick={() => void handleSave()}
              >
                {saving ? t('common.saving') : t('common.save')}
              </button>
            </div>
          </div>
        </div>
      )}

      {revealedPassword && (
        <div className="adm-modal-overlay" onClick={() => setRevealedPassword(null)}>
          <div className="adm-modal" onClick={e => e.stopPropagation()}>
            <h3 className="adm-modal__title">{t('admin.lawyersPage.tempPasswordTitle', { name: revealedPassword.name })}</h3>
            <p className="adm-modal__body">
              {t('admin.lawyersPage.shareInstructions', { email: revealedPassword.email })}
            </p>
            <div className="adm-login-field">
              <input
                className="adm-login-input"
                readOnly
                value={revealedPassword.password}
                onFocus={e => e.currentTarget.select()}
              />
            </div>
            <div className="adm-modal__actions">
              <button
                className="adm-btn adm-btn--ghost"
                onClick={() => {
                  void navigator.clipboard.writeText(revealedPassword.password);
                  setPasswordCopied(true);
                }}
              >
                {passwordCopied ? t('admin.lawyersPage.copied') : t('admin.lawyersPage.copy')}
              </button>
              <button className="adm-btn adm-btn--primary" onClick={() => setRevealedPassword(null)}>
                {t('admin.lawyersPage.doneSaved')}
              </button>
            </div>
          </div>
        </div>
      )}

      {deactivateTarget && (
        <ConfirmModal
          title={deactivateTarget.status === 'active' ? t('admin.lawyersPage.deactivateConfirmTitle') : t('admin.lawyersPage.reactivateConfirmTitle')}
          body={
            deactivateTarget.status === 'active'
              ? t('admin.lawyersPage.deactivateConfirmBody')
              : t('admin.lawyersPage.reactivateConfirmBody')
          }
          confirmLabel={deactivateTarget.status === 'active' ? t('admin.clients.deactivate') : t('admin.clients.reactivate')}
          danger={deactivateTarget.status === 'active'}
          onConfirm={() => void confirmDeactivate()}
          onCancel={() => setDeactivateTarget(null)}
        />
      )}

      {deleteTarget && (
        <DeleteAccountModal
          accountType="lawyer"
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
