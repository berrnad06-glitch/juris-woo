import { createFileRoute, Outlet, useRouterState } from '@tanstack/react-router';
import { useState, useEffect } from 'react';
import { LawyerAuthProvider, useLawyerAuth } from '../lawyer/context/LawyerAuthContext';
import { LawyerProvider } from '../lawyer/context/LawyerContext';
import { LawyerLogin } from '../lawyer/components/LawyerLogin';
import { LawyerSidebar } from '../lawyer/components/LawyerSidebar';
import { LawyerTopBar } from '../lawyer/components/LawyerTopBar';

export const Route = createFileRoute('/lawyer')({
  component: LawyerRoot,
});

function LawyerRoot() {
  return (
    <LawyerAuthProvider>
      <LawyerGate />
    </LawyerAuthProvider>
  );
}

function LawyerGate() {
  const { isAuthed, isLoading } = useLawyerAuth();
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const pathname = useRouterState({ select: s => s.location.pathname });

  useEffect(() => {
    setIsMobileNavOpen(false);
  }, [pathname]);

  if (isLoading) return null;
  if (!isAuthed) return <LawyerLogin />;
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
