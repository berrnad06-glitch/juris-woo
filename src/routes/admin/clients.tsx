import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { useAdmin } from '../../admin/context/AdminContext';
import { ConfirmModal } from '../../shared/components/ConfirmModal';
import { EmptyState } from '../../shared/components/EmptyState';
import type { Profile } from '../../shared/types/profile';
import { PLAN_KEYS, PLAN_NAMES } from '../dashboard/billing';

export const Route = createFileRoute('/admin/clients')({
  component: Clients,
});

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
  // Phase 7: soft-delete/deactivate via admin-client-account — real
  // hard-delete never existed and isn't added here, this replaces the
  // idea entirely.
  const { clients, clientsLoading, documents, updateClient, setClientStatus } = useAdmin();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Profile | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<Profile | null>(null);
  const [statusError, setStatusError] = useState('');

  const filtered = clients.filter(
    c =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.email.toLowerCase().includes(search.toLowerCase()) ||
      (c.company ?? '').toLowerCase().includes(search.toLowerCase()),
  );

  function docCount(clientId: string) {
    return documents.filter(d => d.client.id === clientId).length;
  }

  function openEdit(client: Profile) {
    setEditing(client);
    setForm(toForm(client));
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
  }

  async function confirmDeactivate() {
    if (!deactivateTarget) return;
    setStatusError('');
    const nextStatus = deactivateTarget.status === 'active' ? 'deactivated' : 'active';
    const result = await setClientStatus(deactivateTarget.id, nextStatus);
    if (!result.ok) setStatusError(result.message);
    setDeactivateTarget(null);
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

      {!clientsLoading && filtered.length === 0 ? (
        <EmptyState icon="👤" title="No clients found" body="Try adjusting your search." />
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Company</th>
                <th>Country</th>
                <th>Plan</th>
                <th>Docs used</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(client => (
                <tr key={client.id}>
                  <td>
                    <div className="adm-client-cell">
                      <span className="adm-client-name">{client.name}</span>
                      <span className="adm-client-email">{client.email}</span>
                    </div>
                  </td>
                  <td>{client.company ?? '—'}</td>
                  <td>{client.country ?? '—'}</td>
                  <td>
                    <span className="adm-badge-plan">{PLAN_NAMES[client.plan]}</span>
                  </td>
                  <td>
                    <div className="adm-quota-cell">
                      <span>{docCount(client.id)} total</span>
                      <span className="adm-muted">
                        {client.docs_used_standard}/{client.docs_quota_standard} std
                      </span>
                    </div>
                  </td>
                  <td>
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
              <label>Plan</label>
              <select
                className="adm-login-input"
                value={form.plan}
                onChange={e => setForm(f => (f ? { ...f, plan: e.target.value as Profile['plan'] } : f))}
              >
                {PLAN_KEYS.map(key => (
                  <option key={key} value={key}>
                    {PLAN_NAMES[key]}
                  </option>
                ))}
              </select>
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
