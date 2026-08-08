import { createFileRoute, Outlet } from '@tanstack/react-router';
import { AdminAuthProvider, useAdminAuth } from '../admin/context/AdminAuthContext';
import { AdminProvider } from '../admin/context/AdminContext';
import { AdminLogin } from '../admin/components/AdminLogin';
import { Sidebar } from '../admin/components/Sidebar';
import { TopBar } from '../admin/components/TopBar';

export const Route = createFileRoute('/admin')({
  component: AdminRoot,
});

function AdminRoot() {
  return (
    <AdminAuthProvider>
      <AdminGate />
    </AdminAuthProvider>
  );
}

function AdminGate() {
  const { isAuthed } = useAdminAuth();
  if (!isAuthed) return <AdminLogin />;
  return (
    <AdminProvider>
      <div className="adm-shell">
        <Sidebar />
        <div className="adm-main">
          <TopBar />
          <div className="adm-content">
            <Outlet />
          </div>
        </div>
      </div>
    </AdminProvider>
  );
}
