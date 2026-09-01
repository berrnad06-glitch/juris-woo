import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAdmin } from '../../admin/context/AdminContext';
import { supabase } from '../../lib/supabaseClient';
import { lawyerFromRow, type LawyerRow } from '../../shared/lib/dbRows';
import { ConfirmModal } from '../../shared/components/ConfirmModal';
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

function LawyersAdmin() {
  const { t } = useTranslation();
  const { addLawyer, provisionLawyer, updateLawyer, setLawyerStatus } = useAdmin();
  const [modal, setModal] = useState<'create' | 'edit' | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState<Lawyer | null>(null);
  const [statusError, setStatusError] = useState('');
  // Phase 6: the temp password is shown exactly once, in this piece of
  // state only — never written to localStorage, never persisted, cleared
  // the moment the reveal modal is dismissed.
  const [revealedPassword, setRevealedPassword] = useState<{ name: string; email: string; password: string } | null>(null);

  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<Lawyer[]>([]);
  const [total, setTotal] = useState(0);
  const [rowsLoading, setRowsLoading] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setRowsLoading(true);
    const from = (page - 1) * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    supabase
      .from('lawyers')
      .select('*', { count: 'exact' })
      .order('created_at')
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
  }, [page, reloadToken]);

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

  async function handleProvision(lawyer: Lawyer) {
    setStatusError('');
    const result = await provisionLawyer(lawyer.id);
    if (!result.ok) {
      setStatusError(result.message);
      return;
    }
    if ('tempPassword' in result) {
      setRevealedPassword({ name: lawyer.name, email: lawyer.email, password: result.tempPassword });
    }
    refetchCurrentPage();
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

  return (
    <div className="adm-clients">
      <div className="adm-section-header">
        <h2>{t('admin.lawyersPage.title')}</h2>
        <button className="adm-btn adm-btn--primary adm-btn--sm" onClick={openCreate}>
          {t('admin.lawyersPage.addLawyer')}
        </button>
      </div>

      {statusError && <p className="adm-login-error">{statusError}</p>}

      <div className="adm-table-wrap">
        <table className="adm-table adm-table--cards">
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
              <tr key={l.id}>
                <td data-label={t('admin.lawyersPage.table.lawyer')}>
                  <div className="adm-client-cell">
                    <span className="adm-client-name">{l.name}</span>
                    <span className="adm-client-email">{l.email}</span>
                  </div>
                </td>
                <td data-label={t('admin.lawyersPage.table.specialization')}>{l.specialization.join(', ')}</td>
                <td data-label={t('admin.lawyersPage.table.jurisdictions')}>{l.jurisdictions.join(', ')}</td>
                <td data-label={t('admin.lawyersPage.table.languages')}>{l.languages.join(', ')}</td>
                <td data-label={t('admin.lawyersPage.table.activeCases')}>{l.active_cases}</td>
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
                    <button className="adm-btn adm-btn--sm adm-btn--ghost" onClick={() => openEdit(l)}>
                      {t('common.edit')}
                    </button>
                    {!l.auth_user_id && (
                      <button className="adm-btn adm-btn--sm adm-btn--ghost" onClick={() => void handleProvision(l)}>
                        {t('admin.lawyersPage.provisionLogin')}
                      </button>
                    )}
                    <button
                      className="adm-btn adm-btn--sm adm-btn--ghost"
                      onClick={() => setDeactivateTarget(l)}
                    >
                      {l.status === 'active' ? t('admin.clients.deactivate') : t('admin.clients.reactivate')}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <PaginationControls page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
      </div>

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
                onClick={() => void navigator.clipboard.writeText(revealedPassword.password)}
              >
                {t('admin.lawyersPage.copy')}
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
    </div>
  );
}
