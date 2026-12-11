// The "Pièces obligatoires" reference list, ported from the client's own
// espace-client model (index.html, sent 2026-12-11) — its `pieces(c, ctx)`
// function and `pBadge` taxonomy, read with no dossier context (`ctx`
// falsy), which is exactly the standalone reference case: every piece that
// could be asked for, each carrying how it is obtained.
//
// Document names and descriptions are kept in French and are NOT run
// through i18n. That matches how the incorporation checklists in
// companyIncorporation.ts already work: they are a literal transcription of
// a French legal source, and translating them would invent legal wording
// nobody has approved. Only the surrounding chrome (page title, category
// labels, badge labels) is translated.

export type DocSource =
  // Produced by the platform from the client's answers.
  | 'generated'
  // JurisWoo obtains it and files it in the dossier.
  | 'byJurisWoo'
  // The client uploads it.
  | 'toProvide'
  // The client uploads it, or asks JurisWoo to handle it.
  | 'uploadOrJurisWoo'
  // Only applies depending on the registered-office type.
  | 'dependsOnOffice'
  // Can be supplied later in the process.
  | 'later'
  // Optional.
  | 'optional';

export interface RequiredDoc {
  name: string;
  description: string;
  source: DocSource;
}

// The model's four categories, keyed exactly as it keys them.
export type ResidenceCategory = 'res' | 'res-hue' | 'nr-ue' | 'nr-hue';

export const RESIDENCE_CATEGORIES: ResidenceCategory[] = ['res', 'res-hue', 'nr-ue', 'nr-hue'];

/**
 * Faithful port of the model's `pieces(c)` with no dossier context.
 *
 * The model branches on two things only: whether the category is
 * non-resident (`c` starts with "nr") and whether it is specifically
 * non-resident outside the EU (`nr-hue`). Everything else is constant for
 * the reference view, because without a dossier the model shows every
 * office-dependent piece instead of filtering by the office actually chosen.
 */
export function requiredDocsFor(category: ResidenceCategory): RequiredDoc[] {
  const nonResident = category.startsWith('nr');
  const outsideEu = category === 'nr-hue';
  const docs: RequiredDoc[] = [];
  const add = (name: string, description: string, source: DocSource) =>
    docs.push({ name, description, source });

  // --- produced by the platform -------------------------------------
  add('Statuts de la société', 'Rédigés automatiquement, à signer par tous les associés', 'generated');
  add(
    'Déclaration de non-condamnation et de filiation',
    'Pour chaque dirigeant (art. A.123-51 C. com.)',
    'generated',
  );
  add('Liste des souscripteurs', 'Montant souscrit et versé par chaque associé', 'generated');
  add('Mandat JurisWoo', 'Signé électroniquement par le client et contresigné par JurisWoo', 'generated');
  add('Texte de l’annonce légale', 'Avis de constitution prêt à publier', 'generated');
  add(
    'Récapitulatif des bénéficiaires effectifs',
    'Personnes détenant plus de 25 % du capital ou des droits de vote',
    'generated',
  );
  // The model only offers this one to residents.
  if (!nonResident) {
    add(
      'Attestation de domiciliation au domicile du dirigeant',
      'Si le siège est fixé chez le dirigeant',
      'generated',
    );
  }

  // --- supplied by the client ---------------------------------------
  add(
    outsideEu ? 'Passeport en cours de validité' : 'Pièce d’identité en cours de validité',
    outsideEu
      ? 'Du dirigeant et de chaque associé personne physique'
      : 'CNI ou passeport du dirigeant et des associés',
    'toProvide',
  );
  if (category === 'res-hue') {
    add(
      'Titre de séjour en cours de validité',
      'Permettant l’exercice d’une activité commerciale ou la direction d’une société',
      'toProvide',
    );
  }
  add(
    nonResident
      ? 'Justificatif de domicile à l’étranger (moins de 3 mois)'
      : 'Justificatif de domicile (moins de 3 mois)',
    nonResident
      ? 'Facture, attestation ou contrat'
      : 'Facture d’énergie, quittance de loyer, avis d’imposition',
    'toProvide',
  );
  if (nonResident) {
    add(
      'Traductions assermentées',
      'Déposez vos traductions, ou demandez à JurisWoo de les faire réaliser',
      'uploadOrJurisWoo',
    );
  }
  add(
    'Contrat de domiciliation',
    'Déposez votre contrat, ou demandez à JurisWoo une domiciliation en France',
    'uploadOrJurisWoo',
  );
  add(
    'Bail commercial ou titre de propriété',
    'Justifiant l’occupation du local du siège',
    'dependsOnOffice',
  );
  add(
    'Attestation de dépôt des fonds',
    'Délivrée par la banque ou le notaire ; peut être déposée après le versement du capital',
    'later',
  );
  add(
    'Attestation de parution de l’annonce légale',
    'Obtenue et versée au dossier par JurisWoo',
    'byJurisWoo',
  );
  if (outsideEu) {
    add(
      'Justificatif de l’origine des fonds',
      'Facultatif — souvent demandé par la banque lors du dépôt du capital',
      'optional',
    );
  }
  add(
    'Diplôme, carte ou autorisation',
    'Facultatif — uniquement si l’activité est réglementée',
    'optional',
  );

  return docs;
}

/**
 * The model's own category formula, kept here so the wizard's "Pieces
 * obligatoires" step and the standalone reference page can never disagree:
 *
 *   cat = residence==='FR' ? (nat==='autre' ? 'res-hue' : 'res')
 *                          : (nat==='autre' ? 'nr-hue' : 'nr-ue')
 *
 * Only "autre" (non-EU) nationality changes the answer; French and EU/EEA/
 * Swiss nationals land in the same list.
 */
export function residenceCategoryOf(
  residentOfFrance: string | null | undefined,
  nationality: string | null | undefined,
): ResidenceCategory {
  const resident = (residentOfFrance ?? '').trim() === 'yes';
  const outsideEu = (nationality ?? '').trim() === 'autre';
  if (resident) return outsideEu ? 'res-hue' : 'res';
  return outsideEu ? 'nr-hue' : 'nr-ue';
}
