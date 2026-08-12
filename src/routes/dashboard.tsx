import { createFileRoute, Outlet, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useAuth } from '../shared/context/AuthContext';
import { roleHomePath } from '../shared/types/auth';
import { ClientProvider } from '../client/context/ClientContext';
import { ClientSidebar } from '../client/components/ClientSidebar';
import { ClientTopBar } from '../client/components/ClientTopBar';
import '../i18n';

export const Route = createFileRoute('/dashboard')({
  component: DashboardRoot,
});

// AuthProvider lives at the app root (see src/routes/__root.tsx) so /login
// can share the same session state, and every portal route can redirect to
// or away from it based on the resolved role rather than the URL used.
function DashboardRoot() {
  return <ClientGate />;
}

function ClientGate() {
  const { role, isAuthed, isLoading } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (isLoading) return null;
  if (!isAuthed) {
    void navigate({ to: '/login' });
    return null;
  }
  if (role !== 'client') {
    void navigate({ to: roleHomePath(role!) });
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
