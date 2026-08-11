import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { useAdmin } from '../../admin/context/AdminContext';
import { ConfirmModal } from '../../shared/components/ConfirmModal';
import type { Lawyer } from '../../shared/types/document';

export const Route = createFileRoute('/admin/lawyers')({
  component: LawyersAdmin,
});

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
  const { lawyers, addLawyer, updateLawyer, setLawyerStatus } = useAdmin();
  const [modal, setModal] = useState<'create' | 'edit' | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [deactivateTarget, setDeactivateTarget] = useState<Lawyer | null>(null);

  function openCreate() {
    setForm(EMPTY_FORM);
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
    setEditingId(lawyer.id);
    setModal('edit');
  }

  function handleSave() {
    const payload = {
      name: form.name.trim(),
      email: form.email.trim(),
      specialization: toList(form.specialization),
      jurisdictions: toList(form.jurisdictions),
      languages: toList(form.languages),
      avatar_initials: initials(form.name.trim() || '??'),
    };
    if (!payload.name || !payload.email) return;

    if (modal === 'create') {
      // TODO: real credential creation once auth is real — no password field
      // yet, this pass keeps auth as a local-state stub everywhere.
      addLawyer({ ...payload, status: 'active', created_by: 'admin_system' });
    } else if (editingId) {
      updateLawyer(editingId, payload);
    }
    setModal(null);
    setEditingId(null);
  }

  function confirmDeactivate() {
    if (!deactivateTarget) return;
    const nextStatus = deactivateTarget.status === 'active' ? 'inactive' : 'active';
    setLawyerStatus(deactivateTarget.id, nextStatus);
    setDeactivateTarget(null);
  }

  return (
    <div className="adm-clients">
      <div className="adm-section-header">
        <h2>Lawyers</h2>
        <button className="adm-btn adm-btn--primary adm-btn--sm" onClick={openCreate}>
          + Add lawyer
        </button>
      </div>

      <div className="adm-table-wrap">
        <table className="adm-table adm-table--cards">
          <thead>
            <tr>
              <th>Lawyer</th>
              <th>Specialization</th>
              <th>Jurisdictions</th>
              <th>Languages</th>
              <th>Active cases</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {lawyers.map(l => (
              <tr key={l.id}>
                <td data-label="Lawyer">
                  <div className="adm-client-cell">
                    <span className="adm-client-name">{l.name}</span>
                    <span className="adm-client-email">{l.email}</span>
                  </div>
                </td>
                <td data-label="Specialization">{l.specialization.join(', ')}</td>
                <td data-label="Jurisdictions">{l.jurisdictions.join(', ')}</td>
                <td data-label="Languages">{l.languages.join(', ')}</td>
                <td data-label="Active cases">{l.active_cases}</td>
                <td data-label="Status">
                  <span className={`adm-badge adm-badge--${l.status === 'active' ? 'approved' : 'rejected'}`}>
                    {l.status === 'active' ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="adm-table__actions-cell">
                  <div className="adm-row-actions">
                    <button className="adm-btn adm-btn--sm adm-btn--ghost" onClick={() => openEdit(l)}>
                      Edit
                    </button>
                    <button
                      className="adm-btn adm-btn--sm adm-btn--ghost"
                      onClick={() => setDeactivateTarget(l)}
                    >
                      {l.status === 'active' ? 'Deactivate' : 'Reactivate'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {(modal === 'create' || modal === 'edit') && (
        <div className="adm-modal-overlay" onClick={() => setModal(null)}>
          <div className="adm-modal" onClick={e => e.stopPropagation()}>
            <h3 className="adm-modal__title">{modal === 'create' ? 'Add lawyer' : 'Edit lawyer'}</h3>
            <div className="adm-login-field">
              <label>Name</label>
              <input
                className="adm-login-input"
                value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="adm-login-field">
              <label>Email</label>
              <input
                className="adm-login-input"
                type="email"
                value={form.email}
                onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
              />
            </div>
            <div className="adm-login-field">
              <label>Specializations (comma-separated)</label>
              <input
                className="adm-login-input"
                value={form.specialization}
                onChange={e => setForm(f => ({ ...f, specialization: e.target.value }))}
              />
            </div>
            <div className="adm-login-field">
              <label>Jurisdictions (comma-separated)</label>
              <input
                className="adm-login-input"
                value={form.jurisdictions}
                onChange={e => setForm(f => ({ ...f, jurisdictions: e.target.value }))}
              />
            </div>
            <div className="adm-login-field">
              <label>Languages (comma-separated)</label>
              <input
                className="adm-login-input"
                value={form.languages}
                onChange={e => setForm(f => ({ ...f, languages: e.target.value }))}
              />
            </div>
            <div className="adm-modal__actions">
              <button className="adm-btn adm-btn--ghost" onClick={() => setModal(null)}>Cancel</button>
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
          title={deactivateTarget.status === 'active' ? 'Deactivate this lawyer?' : 'Reactivate this lawyer?'}
          body={
            deactivateTarget.status === 'active'
              ? 'They will no longer be able to sign in to the reviewer portal. Existing assignment history is kept.'
              : 'They will be able to sign in to the reviewer portal again.'
          }
          confirmLabel={deactivateTarget.status === 'active' ? 'Deactivate' : 'Reactivate'}
          danger={deactivateTarget.status === 'active'}
          onConfirm={confirmDeactivate}
          onCancel={() => setDeactivateTarget(null)}
        />
      )}
    </div>
  );
}
