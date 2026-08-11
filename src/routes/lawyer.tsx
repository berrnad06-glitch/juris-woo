import { createFileRoute, Outlet } from '@tanstack/react-router';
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
  const { isAuthed } = useLawyerAuth();
  if (!isAuthed) return <LawyerLogin />;
  return (
    <LawyerProvider>
      <div className="adm-shell">
        <LawyerSidebar />
        <div className="adm-main">
          <LawyerTopBar />
          <div className="adm-content">
            <Outlet />
          </div>
        </div>
      </div>
    </LawyerProvider>
  );
}
