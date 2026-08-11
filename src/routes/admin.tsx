import { createFileRoute, Outlet, useRouterState } from '@tanstack/react-router';
import { useState, useEffect } from 'react';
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
  const { isAuthed, isLoading } = useAdminAuth();
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const pathname = useRouterState({ select: s => s.location.pathname });

  // Close mobile nav on route change
  useEffect(() => {
    setIsMobileNavOpen(false);
  }, [pathname]);

  if (isLoading) return null;
  if (!isAuthed) return <AdminLogin />;
  return (
    <AdminProvider>
      <div className="adm-shell">
        <Sidebar isOpen={isMobileNavOpen} onClose={() => setIsMobileNavOpen(false)} />
        <div className="adm-main">
          <TopBar onMenuClick={() => setIsMobileNavOpen(o => !o)} />
          <div className="adm-content">
            <Outlet />
          </div>
        </div>
      </div>
    </AdminProvider>
  );
}
