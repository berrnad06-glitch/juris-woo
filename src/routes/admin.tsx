import { createFileRoute, Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import { useState, useEffect } from 'react';
import { useAuth } from '../shared/context/AuthContext';
import { roleHomePath } from '../shared/types/auth';
import { AdminProvider } from '../admin/context/AdminContext';
import { Sidebar } from '../admin/components/Sidebar';
import { TopBar } from '../admin/components/TopBar';

export const Route = createFileRoute('/admin')({
  component: AdminRoot,
});

function AdminRoot() {
  return <AdminGate />;
}

function AdminGate() {
  const { role, isAuthed, isLoading } = useAuth();
  const navigate = useNavigate();
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const pathname = useRouterState({ select: s => s.location.pathname });

  // Close mobile nav on route change
  useEffect(() => {
    setIsMobileNavOpen(false);
  }, [pathname]);

  if (isLoading) return null;
  if (!isAuthed) {
    void navigate({ to: '/login' });
    return null;
  }
  if (role !== 'admin') {
    void navigate({ to: roleHomePath(role!) });
    return null;
  }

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
