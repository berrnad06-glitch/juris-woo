import { createFileRoute } from '@tanstack/react-router';
import { WizardSection } from '../../components/WizardSection';
import { useFadeUp } from '../../hooks/useFadeUp';
import { useClientAuth } from '../../client/context/ClientAuthContext';

export const Route = createFileRoute('/dashboard/new')({
  component: NewDocument,
});

function NewDocument() {
  useFadeUp();
  const { user } = useClientAuth();

  if (!user) return null;

  return (
    <div className="clt-wizard-wrap">
      <WizardSection
        auth={{
          mode: 'dashboard',
          plan: user.plan,
          docsUsed: user.docs_used_standard,
          docsQuota: user.docs_quota_standard,
        }}
      />
    </div>
  );
}
