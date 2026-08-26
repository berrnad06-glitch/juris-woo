import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { WizardSection } from '../../components/WizardSection';
import { useFadeUp } from '../../hooks/useFadeUp';
import { useClientAuth } from '../../shared/context/AuthContext';
import { useClient } from '../../client/context/ClientContext';
import { fetchPlans, type PlanRow } from '../../shared/lib/plans';
import { effectiveJurisdictions } from '../../shared/lib/entitlements';
import { JURISDICTIONS } from '../../constants/wizardOptions';

export const Route = createFileRoute('/dashboard/new')({
  component: NewDocument,
});

function NewDocument() {
  useFadeUp();
  const { user } = useClientAuth();
  const { documents, refetchDocuments } = useClient();
  // Real entitlements come from the `plans` row (Phase 11) — fetched here
  // rather than inside WizardSection, since this route already has both the
  // profile and (once loaded) the plan row needed to compute them.
  const [planRows, setPlanRows] = useState<PlanRow[] | null>(null);
  useEffect(() => {
    void fetchPlans().then(setPlanRows);
  }, []);

  if (!user) return null;

  const planRow = user.plan ? planRows?.find(p => p.id === user.plan) : null;
  // Until planRows has loaded, fall back to the full unfiltered lists rather
  // than an empty one — avoids a flash of "no options" on first render.
  const allowedLanguages = planRow?.allowed_languages ?? ['French', 'English', 'Arabic'];
  const allowedJurisdictions = planRow
    ? effectiveJurisdictions(user.selected_jurisdictions, user.jurisdiction_override, planRow.fixed_jurisdictions)
    : JURISDICTIONS;

  return (
    <div className="clt-wizard-wrap">
      <WizardSection
        auth={{
          mode: 'dashboard',
          plan: user.plan,
          docsUsedStandard: user.docs_used_standard,
          docsQuotaStandard: user.docs_quota_standard,
          docsUsedPremium: user.docs_used_premium,
          docsQuotaPremium: user.docs_quota_premium,
          clientId: user.id,
          clientName: user.name,
          clientEmail: user.email,
          hasSubmittedBefore: documents.length > 0,
          onSubmitted: refetchDocuments,
          allowedLanguages,
          allowedJurisdictions,
        }}
      />
    </div>
  );
}
