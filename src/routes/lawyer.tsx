import { createFileRoute, Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import { useState, useEffect } from 'react';
import { useAuth } from '../shared/context/AuthContext';
import { roleHomePath } from '../shared/types/auth';
import { LawyerProvider } from '../lawyer/context/LawyerContext';
import { LawyerSidebar } from '../lawyer/components/LawyerSidebar';
import { LawyerTopBar } from '../lawyer/components/LawyerTopBar';
import { LawyerSetPasswordScreen } from '../lawyer/components/LawyerSetPasswordScreen';

export const Route = createFileRoute('/lawyer')({
  component: LawyerRoot,
});

function LawyerRoot() {
  return <LawyerGate />;
}

function LawyerGate() {
  const { role, isAuthed, isLoading, mustChangePassword } = useAuth();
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

  // Phase 6: a lawyer signed in with a temp password (admin-lawyer-account's
  // 'create'/'provision' actions) can't reach any lawyer route — including
  // by typing a URL directly — until they've set a real password. This
  // substitutes for the entire subtree regardless of which /lawyer/* route
  // was requested, same gating level as the isAuthed/role checks above.
  if (mustChangePassword) {
    return <LawyerSetPasswordScreen />;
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
