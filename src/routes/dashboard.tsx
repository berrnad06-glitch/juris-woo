import { createFileRoute, Outlet, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useClientAuth } from '../client/context/ClientAuthContext';
import { ClientProvider } from '../client/context/ClientContext';
import { ClientSidebar } from '../client/components/ClientSidebar';
import { ClientTopBar } from '../client/components/ClientTopBar';
import '../i18n';

export const Route = createFileRoute('/dashboard')({
  component: DashboardRoot,
});

// ClientAuthProvider now lives at the app root (see src/routes/__root.tsx) so
// /login can share the same session state instead of the dashboard always
// being authed regardless of how it was reached.
function DashboardRoot() {
  return <ClientGate />;
}

function ClientGate() {
  const { isAuthed, isLoading } = useClientAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (isLoading) return null;
  if (!isAuthed) {
    void navigate({ to: '/login' });
    return null;
  }

  return (
    <ClientProvider>
      <div className="clt-shell">
        <ClientSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
        <div className="clt-main">
          <ClientTopBar onMenuClick={() => setSidebarOpen(v => !v)} />
          <div className="clt-content">
            <Outlet />
          </div>
        </div>
      </div>
    </ClientProvider>
  );
}
