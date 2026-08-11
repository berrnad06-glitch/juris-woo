import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { useAdmin } from '../../admin/context/AdminContext';
import { EmptyState } from '../../shared/components/EmptyState';

export const Route = createFileRoute('/admin/clients')({
  component: Clients,
});

function Clients() {
  const { clients, documents } = useAdmin();
  const [search, setSearch] = useState('');

  const filtered = clients.filter(
    c =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.email.toLowerCase().includes(search.toLowerCase()) ||
      (c.company ?? '').toLowerCase().includes(search.toLowerCase()),
  );

  function docCount(clientId: string) {
    return documents.filter(d => d.client.id === clientId).length;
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

      {filtered.length === 0 ? (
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
                <th>Last activity</th>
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
                  <td>{client.country}</td>
                  <td>
                    <span className="adm-badge-plan">{client.plan}</span>
                  </td>
                  <td>
                    <div className="adm-quota-cell">
                      <span>{docCount(client.id)} total</span>
                      <span className="adm-muted">
                        {client.docs_used_standard}/{client.docs_quota_standard} std
                      </span>
                    </div>
                  </td>
                  <td>{new Date(client.last_activity).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
