import { createFileRoute } from '@tanstack/react-router';
import { CreationEntreprise } from '../../client/components/creation/CreationEntreprise';

// Parcours « Créer mon entreprise » repris de la maquette du client.
// L'ancien assistant (CompanyIncorporationWizard) reste utilisé pour les
// dossiers déjà payés avec l'ancien parcours — voir CreationEntreprise.
export const Route = createFileRoute('/dashboard/company')({
  component: CreationEntreprise,
});
