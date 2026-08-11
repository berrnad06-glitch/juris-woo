import { createFileRoute, Outlet, useNavigate } from '@tanstack/react-router';
import { ClientAuthProvider, useClientAuth } from '../client/context/ClientAuthContext';
import { ClientProvider } from '../client/context/ClientContext';
import { ClientSidebar } from '../client/components/ClientSidebar';
import { ClientTopBar } from '../client/components/ClientTopBar';
import '../i18n';

export const Route = createFileRoute('/dashboard')({
  component: DashboardRoot,
});

function DashboardRoot() {
  return (
    <ClientAuthProvider>
      <ClientGate />
    </ClientAuthProvider>
  );
}

function ClientGate() {
  const { isAuthed } = useClientAuth();
  const navigate = useNavigate();

  if (!isAuthed) {
    void navigate({ to: '/login' });
    return null;
  }

  return (
    <ClientProvider>
      <div className="clt-shell">
        <ClientSidebar />
        <div className="clt-main">
          <ClientTopBar />
          <div className="clt-content">
            <Outlet />
          </div>
        </div>
      </div>
    </ClientProvider>
  );
}
