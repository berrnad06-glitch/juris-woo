import { createFileRoute } from '@tanstack/react-router';
import { CompanyIncorporationWizard } from '../../client/components/CompanyIncorporationWizard';

export const Route = createFileRoute('/dashboard/company')({
  component: CompanyIncorporationWizard,
});
