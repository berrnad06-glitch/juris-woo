import { createFileRoute, Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import { useState, useEffect } from 'react';
import { useAuth } from '../shared/context/AuthContext';
import { roleHomePath } from '../shared/types/auth';
import { LawyerProvider } from '../lawyer/context/LawyerContext';
import { LawyerSidebar } from '../lawyer/components/LawyerSidebar';
import { LawyerTopBar } from '../lawyer/components/LawyerTopBar';

export const Route = createFileRoute('/lawyer')({
  component: LawyerRoot,
});

function LawyerRoot() {
  return <LawyerGate />;
}

function LawyerGate() {
  const { role, isAuthed, isLoading } = useAuth();
  const navigate = useNavigate();
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const pathname = useRouterState({ select: s => s.location.pathname });

  useEffect(() => {
    setIsMobileNavOpen(false);
  }, [pathname]);

  if (isLoading) return null;
  if (!isAuthed) {
    void navigate({ to: '/login' });
    return null;
  }
  if (role !== 'lawyer') {
    void navigate({ to: roleHomePath(role!) });
    return null;
  }

  return (
    <LawyerProvider>
      <div className="adm-shell">
        <LawyerSidebar isOpen={isMobileNavOpen} onClose={() => setIsMobileNavOpen(false)} />
        <div className="adm-main">
          <LawyerTopBar onMenuClick={() => setIsMobileNavOpen(o => !o)} />
          <div className="adm-content">
            <Outlet />
          </div>
        </div>
      </div>
    </LawyerProvider>
  );
}
