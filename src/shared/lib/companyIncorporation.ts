// Phase 3 (client's numbering): Company Incorporation service.
//
// Full-fidelity pass: FORM_WORKFLOWS below is a literal transcription of
// the client's two source files —
//   Algeria: JurisWoo_Creation_Entreprises_Algerie_FINAL_2026.html `forms`
//   France:  "preview (6).html" `forms`
// — content only (conditions/questions/steps/docs/law/fiscal/sources), not
// their visual styling. Source content is translated for display; wizardSteps
// retain the operational navigation used by the component's step dispatch.

import type { TFunction } from 'i18next';

export type IncorporationCountry = 'France' | 'Algérie' | 'Turquie';

// LtdSti/AS: Turkey's two standard company types (Ltd. Şti. — Limited
// Şirket / A.Ş. — Anonim Şirket), per the client's source file
// (juriswoo_creation_entreprise_international.html). 'Autre' is that same
// source's third legal-form radio option ("Autre forme à déterminer").
// Internal codes only — see legalFormDisplayName for the actual
// "Ltd. Şti."/"A.Ş."/"Autre forme à déterminer" labels.
export type LegalForm = 'SASU' | 'SAS' | 'EURL' | 'SARL' | 'EI' | 'SNC' | 'SPA' | 'AE' | 'Micro' | 'LtdSti' | 'AS' | 'Autre';

// One checklist document. `status` (required/conditional) is the France
// source's own 2nd tuple field — Algeria's source has no such field, so it
// stays undefined there. `sourceKey` is Algeria's source's 3rd tuple field
// (a key into `sourceFor()`, i.e. ALGERIA_SOURCE_FOR below) — France's
// source has no such field, so it stays undefined there.
export interface IncorporationDoc {
  name: string;
  description: string;
  status?: 'required' | 'conditional';
  sourceKey?: string;
}

export interface IncorporationWorkflow {
  label: string;
  // Algeria only — the source's own `law` field (legal-citation text).
  law?: string;
  // Algeria only — the source's own `conditions[]` ("Conditions juridiques").
  conditions?: string[];
  // France only — the source's own `questions[]` ("Points à vérifier").
  questions?: string[];
  // Literal source steps, displayed as the constitution/dossier reference.
  steps: string[];
  // Operational navigation keeps data collection, uploads and checkout reachable.
  wizardSteps: string[];
  docs: IncorporationDoc[];
  // Algeria only — source fiscal text, with the requested TLS/TAP note
  // appended for forms whose source paragraph does not already include it.
  fiscal?: string;
}

export const FORM_WORKFLOWS: Record<IncorporationCountry, Partial<Record<LegalForm, IncorporationWorkflow>>> = {
  France: {
    // Literal transcription of forms.SAS from the France source file.
    SAS: {
      wizardSteps: ["Résidence","Associés","Forme juridique","Société","Siège social","Dirigeant","Capital & apports","Fiscalité","Pièces obligatoires","Formule","Génération","Paiement","Suivi du dossier"],
      label: 'SAS',
      questions: ['Un ou plusieurs associés', 'Président désigné', 'Siège social en France', 'Capital social défini'],
      steps: [
        "Choisir la dénomination et vérifier sa disponibilité",
        "Rédiger et signer les statuts",
        "Définir le capital et effectuer les apports",
        "Publier l'avis de constitution dans un support d'annonces légales",
        "Préparer les informations et justificatifs des dirigeants/associés",
        "Déclarer la création via le Guichet unique"
      ],

      // Flagged, not changed: the mockup lists "Attestation de dépôt du
      // capital" and "Déclaration des bénéficiaires effectifs" as required,
      // but they stay 'conditional' here (same as every other France legal
      // form's docs[] below) — getStepErrors's 'documents' case (see the
      // wizard component) blocks step progression on every 'required' doc,
      // and neither of these has a real trigger condition modeled in this
      // data (status is the only structured field). Capital isn't
      // necessarily deposited yet when this checklist is first shown, and
      // the UBO step is now a real data-collection step of its own (see
      // 'beneficialOwners' above) rather than only a document — making
      // either 'required' would block every dossier on an upload the
      // client may not yet be able to produce. Left as a product decision
      // for the client to confirm rather than silently flipped.
      docs: [
        {
          "name": "Statuts de la société datés et signés",
          "status": "required",
          "description": "Statuts constitutifs"
        },
        {
          "name": "Justificatif de domiciliation du siège social",
          "status": "required",
          "description": "Adresse clairement identifiable"
        },
        {
          "name": "Attestation de parution de l'avis de constitution",
          "status": "required",
          "description": "Support d'annonces légales"
        },
        {
          "name": "Pièce d'identité du président / représentant",
          "status": "required",
          "description": "Dirigeant"
        },
        {
          "name": "Justificatif de domicile personnel du dirigeant",
          "status": "required",
          "description": "Adresse personnelle du dirigeant, distincte du siège social"
        },
        {
          "name": "Déclaration de non-condamnation et attestation de filiation",
          "status": "required",
          "description": "Dirigeant concerné"
        },
        {
          "name": "Justificatif de dépôt des fonds",
          "status": "conditional",
          "description": "À fournir lorsque des apports en numéraire sont concernés"
        },
        {
          "name": "Déclaration des bénéficiaires effectifs",
          "status": "conditional",
          "description": "Selon les informations déclarées"
        },
        {
          "name": "Mandat",
          "status": "conditional",
          "description": "Uniquement si un mandataire réalise la formalité"
        },
        {
          "name": "Autorisation, diplôme ou titre professionnel",
          "status": "conditional",
          "description": "Uniquement si l'activité est réglementée"
        }
      ],
    },
    // Literal transcription of forms.SASU.
    SASU: {
      wizardSteps: ["Résidence","Associés","Forme juridique","Société","Siège social","Dirigeant","Capital & apports","Fiscalité","Pièces obligatoires","Formule","Génération","Paiement","Suivi du dossier"],
      label: 'SASU',
      questions: ['Un associé unique', 'Président désigné', 'Siège social en France', 'Capital social défini'],
      steps: [
        "Choisir la dénomination",
        "Rédiger et signer les statuts",
        "Définir le capital et effectuer les apports",
        "Publier l'avis de constitution",
        "Préparer les justificatifs",
        "Déclarer la création via le Guichet unique"
      ],

      docs: [
        {
          "name": "Statuts de la société datés et signés",
          "status": "required",
          "description": "Statuts constitutifs"
        },
        {
          "name": "Justificatif de domiciliation du siège social",
          "status": "required",
          "description": "Adresse clairement identifiable"
        },
        {
          "name": "Attestation de parution de l'avis de constitution",
          "status": "required",
          "description": "Support d'annonces légales"
        },
        {
          "name": "Pièce d'identité du président",
          "status": "required",
          "description": "Dirigeant"
        },
        {
          "name": "Justificatif de domicile personnel du dirigeant",
          "status": "required",
          "description": "Adresse personnelle du dirigeant, distincte du siège social"
        },
        {
          "name": "Déclaration de non-condamnation et attestation de filiation",
          "status": "required",
          "description": "Dirigeant concerné"
        },
        {
          "name": "Justificatif de dépôt des fonds",
          "status": "conditional",
          "description": "Selon la nature des apports"
        },
        {
          "name": "Déclaration des bénéficiaires effectifs",
          "status": "conditional",
          "description": "Selon les informations déclarées"
        },
        {
          "name": "Mandat",
          "status": "conditional",
          "description": "Si un mandataire intervient"
        },
        {
          "name": "Autorisation, diplôme ou titre professionnel",
          "status": "conditional",
          "description": "Si activité réglementée"
        }
      ],
    },
    // Literal transcription of forms.SARL (France).
    SARL: {
      wizardSteps: ["Résidence","Associés","Forme juridique","Société","Siège social","Dirigeant","Capital & apports","Fiscalité","Pièces obligatoires","Formule","Génération","Paiement","Suivi du dossier"],
      label: 'SARL',
      questions: ['2 à 100 associés', 'Un ou plusieurs gérants', 'Siège social en France', 'Capital social défini'],
      steps: [
        'Choisir la dénomination',
        'Rédiger et signer les statuts',
        'Définir le capital et effectuer les apports',
        "Publier l'avis de constitution",
        'Préparer les justificatifs des dirigeants',
        'Déclarer la création via le Guichet unique',
      ],
      docs: [
        {
          "name": "Statuts de la société datés et signés",
          "status": "required",
          "description": "Statuts constitutifs"
        },
        {
          "name": "Justificatif de domiciliation du siège social",
          "status": "required",
          "description": "Adresse clairement identifiable"
        },
        {
          "name": "Attestation de parution de l'avis de constitution",
          "status": "required",
          "description": "Support d'annonces légales"
        },
        {
          "name": "Pièce d'identité du ou des gérants",
          "status": "required",
          "description": "Dirigeant(s)"
        },
        {
          "name": "Justificatif de domicile personnel du dirigeant",
          "status": "required",
          "description": "Adresse personnelle du dirigeant, distincte du siège social"
        },
        {
          "name": "Déclaration de non-condamnation et attestation de filiation",
          "status": "required",
          "description": "Gérant(s) concerné(s)"
        },
        {
          "name": "Justificatif de dépôt des fonds",
          "status": "conditional",
          "description": "Selon la nature des apports"
        },
        {
          "name": "Déclaration des bénéficiaires effectifs",
          "status": "conditional",
          "description": "Selon les informations déclarées"
        },
        {
          "name": "Mandat",
          "status": "conditional",
          "description": "Si un mandataire intervient"
        },
        {
          "name": "Autorisation, diplôme ou titre professionnel",
          "status": "conditional",
          "description": "Si activité réglementée"
        }
      ],
    },
    // Literal transcription of forms.EURL (France).
    EURL: {
      wizardSteps: ["Résidence","Associés","Forme juridique","Société","Siège social","Dirigeant","Capital & apports","Fiscalité","Pièces obligatoires","Formule","Génération","Paiement","Suivi du dossier"],
      label: 'EURL',
      questions: ['Un associé unique', 'Gérant désigné', 'Siège social en France', 'Capital social défini'],
      steps: [
        'Choisir la dénomination',
        'Rédiger et signer les statuts',
        'Définir le capital et effectuer les apports',
        "Publier l'avis de constitution",
        'Préparer les justificatifs',
        'Déclarer la création via le Guichet unique',
      ],
      docs: [
        {
          "name": "Statuts de la société datés et signés",
          "status": "required",
          "description": "Statuts constitutifs"
        },
        {
          "name": "Justificatif de domiciliation du siège social",
          "status": "required",
          "description": "Adresse clairement identifiable"
        },
        {
          "name": "Attestation de parution de l'avis de constitution",
          "status": "required",
          "description": "Support d'annonces légales"
        },
        {
          "name": "Pièce d'identité du gérant",
          "status": "required",
          "description": "Dirigeant"
        },
        {
          "name": "Justificatif de domicile personnel du dirigeant",
          "status": "required",
          "description": "Adresse personnelle du dirigeant, distincte du siège social"
        },
        {
          "name": "Déclaration de non-condamnation et attestation de filiation",
          "status": "required",
          "description": "Gérant concerné"
        },
        {
          "name": "Justificatif de dépôt des fonds",
          "status": "conditional",
          "description": "Les apports en numéraire suivent les règles applicables"
        },
        {
          "name": "Déclaration des bénéficiaires effectifs",
          "status": "conditional",
          "description": "Selon les informations déclarées"
        },
        {
          "name": "Mandat",
          "status": "conditional",
          "description": "Si un mandataire intervient"
        },
        {
          "name": "Autorisation, diplôme ou titre professionnel",
          "status": "conditional",
          "description": "Si activité réglementée"
        }
      ],
    },
    // Literal transcription of forms.EI.
    EI: {
      wizardSteps: ["Projet","Résidence","Forme juridique","Identité & activité","Domiciliation","Activité réglementée","Fiscalité & activité","Documents","Mandat JurisWoo","Formule","Paiement","Guichet unique","Finalisation"],
      label: 'Entreprise individuelle',
      questions: ['Activité définie', "Adresse de l'entreprise", 'Entrepreneur identifié', 'Régime fiscal/social à déterminer'],
      steps: [
        "Définir l'activité",
        "Vérifier les conditions d'accès à l'activité",
        "Définir l'adresse de l'entreprise",
        'Préparer les justificatifs',
        'Déclarer la création via le Guichet unique',
      ],
      docs: [
        { name: "Justificatif de domiciliation de l'entreprise", status: 'required', description: 'Adresse clairement identifiable' },
        { name: "Pièce d'identité de l'entrepreneur", status: 'required', description: 'Entrepreneur' },
        { name: 'Déclaration de non-condamnation et attestation de filiation', status: 'required', description: 'Datée et signée' },
        { name: 'Autorisation, diplôme ou titre professionnel', status: 'conditional', description: 'Si activité réglementée' },
        { name: 'Copie du contrat CAPE', status: 'conditional', description: "Uniquement si l'entrepreneur bénéficie d'un CAPE" },
        { name: "Déclaration notariée d'insaisissabilité", status: 'conditional', description: 'Si elle a été établie' },
        { name: 'Mandat', status: 'conditional', description: 'Si un mandataire intervient' },
      ],
    },
    // Literal transcription of forms.MICRO.
    Micro: {
      wizardSteps: ["Projet","Résidence","Forme juridique","Identité & activité","Éligibilité micro-entreprise","Domiciliation","Activité réglementée","Fiscalité & activité","Documents","Mandat JurisWoo","Formule","Paiement","Guichet unique","Finalisation"],
      label: 'Micro-entreprise',
      questions: ['Activité définie', "Adresse de l'entreprise", 'Entrepreneur identifié', 'Éligibilité au régime vérifiée'],
      steps: [
        "Définir l'activité",
        "Vérifier l'éligibilité au régime micro",
        "Définir l'adresse",
        'Préparer les justificatifs',
        'Déclarer la création via le Guichet unique',
      ],
      docs: [
        { name: "Justificatif de domiciliation de l'entreprise", status: 'required', description: 'Adresse clairement identifiable' },
        { name: "Pièce d'identité de l'entrepreneur", status: 'required', description: 'Entrepreneur' },
        { name: 'Déclaration de non-condamnation et attestation de filiation', status: 'required', description: 'Datée et signée' },
        { name: 'Autorisation, diplôme ou titre professionnel', status: 'conditional', description: 'Si activité réglementée' },
        { name: 'Copie du contrat CAPE', status: 'conditional', description: 'Uniquement si un CAPE a été conclu' },
        { name: 'Mandat', status: 'conditional', description: 'Si un mandataire intervient' },
      ],
    },
  },
  Algérie: {
    // Literal transcription of forms.SARL (Algeria).
    SARL: {
      wizardSteps: ["Projet","Forme juridique","Dénomination","Siège & local","Associés & gérant(s)","Capital","Statuts & notaire","Publication","Documents","Mandat JurisWoo","Dossier CNRC","Formalités fiscales","Pack Algérie","Paiement","Finalisation"],
      label: 'SARL',
      law: "La loi n°15-20 a modifié le régime de la SARL. Pour cette version, JurisWoo retient 2 à 50 associés et un capital librement fixé dans les statuts, sous réserve de la version applicable du Code de commerce.",
      conditions: [
        'Minimum 2 associés.',
        'Maximum 50 associés ; au-delà, transformation en société par actions dans le délai légal.',
        'Capital social : montant fixé dans les statuts ; ne pas afficher 650 € ni 100 000 DA comme minimum légal dans ce parcours.',
        'Un ou plusieurs gérants, associés ou non.',
        'Responsabilité des associés limitée à leurs apports.',
        'Acte constitutif authentique et formalités de publicité/immatriculation.',
      ],
      steps: [
        'Choisir et vérifier la dénomination',
        'Définir associés, répartition des parts, capital et gérance',
        'Préparer et signer les statuts avec le notaire',
        'Réaliser les formalités de constitution et de publicité',
        "Déposer le dossier d'immatriculation au CNRC",
        'Effectuer les formalités fiscales et déclaratives post-création',
        "Déclarer le bénéficiaire effectif lorsque l'obligation s'applique",
      ],
      docs: [
        { name: "Pièce d'identité des associés/gérant(s)", description: 'À confirmer selon la composition du dossier', sourceKey: 'identity' },
        { name: 'Statuts de la société', description: 'Acte constitutif à établir dans la forme requise', sourceKey: 'statuts' },
        { name: 'Justificatif du siège/local', description: 'Document correspondant au local déclaré', sourceKey: 'siege' },
        { name: "Preuve de publication de l'avis légal / BOAL", description: 'Selon les formalités applicables', sourceKey: 'boal' },
        { name: "Formulaire d'immatriculation personne morale", description: 'Formulaire CNRC officiel', sourceKey: 'cnrc' },
        { name: "Justificatifs de paiement des droits d'immatriculation", description: 'Selon le dossier CNRC', sourceKey: 'fees' },
        { name: 'Autorisation ou agrément', description: "Uniquement si l'activité est réglementée", sourceKey: 'permit' },
        { name: 'Déclaration du bénéficiaire effectif', description: 'Obligation à prendre en compte pour les personnes morales concernées', sourceKey: 'benef' },
      ],
      fiscal: "IBS : 19 % production de biens ; 23 % BTPH, tourisme et thermal (hors agences de voyages) ; 26 % autres activités. TVA : 19 % normal / 9 % réduit selon l'opération. La TAP a été supprimée ; la TLS a un champ d'application spécifique.",
    },
    // Literal transcription of forms.EURL (Algeria).
    EURL: {
      wizardSteps: ["Projet","Forme juridique","Dénomination","Siège & local","Associé unique & gérant","Capital","Statuts & notaire","Publication","Documents","Mandat JurisWoo","Dossier CNRC","Formalités fiscales","Pack Algérie","Paiement","Finalisation"],
      label: 'EURL',
      law: "Le Ministère du Commerce indique un associé unique et un capital minimum de 100 000 DA sur sa page de choix de forme juridique. JurisWoo doit conserver cette référence officielle dans son parcours, tout en affichant la date de vérification.",
      conditions: [
        "Un associé unique.",
        "Capital social minimum indiqué par le Ministère du Commerce : 100 000 DA.",
        "Gérant : l'associé unique ou un tiers selon les statuts.",
        "Patrimoine personnel distinct de celui de l'entreprise, responsabilité à concurrence des apports.",
        "Siège/local à justifier pour l'immatriculation.",
        "Formalités d'immatriculation et de publicité."
      ],
      steps: [
        'Choisir et vérifier la dénomination',
        "Définir l'associé unique, le capital et la gérance",
        'Établir les statuts avec le notaire',
        'Réaliser publicité et formalités de constitution',
        'Déposer le dossier au CNRC',
        'Effectuer les formalités fiscales post-création',
        "Déclarer le bénéficiaire effectif lorsque l'obligation s'applique",
      ],
      docs: [
        { name: "Pièce d'identité de l'associé unique/gérant", description: 'À confirmer selon le dossier', sourceKey: 'identity' },
        { name: "Statuts de l'EURL", description: 'Acte constitutif', sourceKey: 'statuts' },
        { name: 'Justificatif du siège/local', description: 'Document correspondant au local déclaré', sourceKey: 'siege' },
        { name: "Preuve de publication de l'avis légal / BOAL", description: 'Selon les formalités applicables', sourceKey: 'boal' },
        { name: "Formulaire d'immatriculation personne morale", description: 'Formulaire CNRC officiel', sourceKey: 'cnrc' },
        { name: 'Justificatifs de paiement des droits', description: 'Selon le dossier CNRC', sourceKey: 'fees' },
        { name: 'Autorisation ou agrément', description: 'Si activité réglementée', sourceKey: 'permit' },
        { name: 'Déclaration du bénéficiaire effectif', description: 'À intégrer au parcours de conformité', sourceKey: 'benef' },
      ],
      fiscal: "IBS/TVA selon l'activité et le régime fiscal applicable. Les taux IBS de référence DGI sont 19 %, 23 % et 26 % selon l'activité ; TVA 19 % ou 9 % selon l'opération. La TAP a été supprimée ; la TLS a un champ d'application spécifique.",
    },
    // Literal transcription of forms.SPA.
    SPA: {
      wizardSteps: ["Projet","Forme juridique","Dénomination","Siège & local","Actionnaires","Capital","Organes de gestion","Statuts & notaire","Publication","Documents","Mandat JurisWoo","Dossier CNRC","Formalités fiscales","Pack Algérie","Paiement","Finalisation"],
      label: 'SPA',
      law: "Le Ministère du Commerce indique au minimum 7 actionnaires et un capital de 1 000 000 DA hors appel public à l'épargne, ou 5 000 000 DA en cas d'appel public à l'épargne.",
      conditions: [
        "Minimum 7 actionnaires, sauf régime particulier prévu par la loi.",
        "Capital minimum : 1 000 000 DA sans appel public à l'épargne.",
        "Capital minimum : 5 000 000 DA en cas d'appel public à l'épargne.",
        "Conseil d'administration : 3 à 12 administrateurs, ou structure directoire/conseil de surveillance prévue par le Code.",
        "Responsabilité des actionnaires limitée aux apports.",
        "Gouvernance et obligations plus lourdes qu'une SARL/EURL."
      ],
      steps: [
        'Choisir et vérifier la dénomination',
        'Réunir les actionnaires et définir le capital',
        'Établir les statuts et organiser la gouvernance',
        'Effectuer les formalités de constitution/publicité',
        'Immatriculer la société au CNRC',
        'Mettre en place les organes sociaux et obligations comptables',
        "Déclarer le bénéficiaire effectif lorsque l'obligation s'applique",
      ],
      docs: [
        { name: "Pièces d'identité des actionnaires/dirigeants", description: 'À adapter à la structure retenue', sourceKey: 'identity' },
        { name: 'Statuts de la SPA', description: 'Acte constitutif', sourceKey: 'statuts' },
        { name: 'Justificatif du siège/local', description: 'Document correspondant au siège', sourceKey: 'siege' },
        { name: "Procès-verbal de l'assemblée constitutive", description: 'Selon le mode de constitution', sourceKey: 'pv' },
        { name: 'Documents relatifs aux organes de gouvernance', description: 'CA ou directoire/conseil de surveillance', sourceKey: 'governance' },
        { name: "Formulaire d'immatriculation personne morale", description: 'CNRC', sourceKey: 'cnrc' },
        { name: 'Preuve de publication et droits', description: 'Selon le dossier', sourceKey: 'fees' },
        { name: 'Déclaration du bénéficiaire effectif', description: 'À intégrer au dossier', sourceKey: 'benef' },
      ],
      fiscal: "IBS : 19 %, 23 % ou 26 % selon l'activité. TVA : 19 % ou 9 % selon l'opération. Obligations comptables et de gouvernance plus lourdes. La TAP a été supprimée ; la TLS a un champ d'application spécifique.",
    },
    // Literal transcription of forms.SNC.
    SNC: {
      wizardSteps: ["Projet","Forme juridique","Dénomination","Siège & local","Associés & gérance","Capital","Statuts & notaire","Publication","Documents","Mandat JurisWoo","Dossier CNRC","Formalités fiscales","Pack Algérie","Paiement","Finalisation"],
      label: 'SNC',
      law: "Le Ministère du Commerce indique au minimum 2 associés, sans minimum légal de capital social, et une responsabilité indéfinie et solidaire des associés.",
      conditions: [
        'Minimum 2 associés.',
        'Pas de minimum légal de capital social indiqué par le Ministère du Commerce.',
        'Tous les associés répondent indéfiniment et solidairement des dettes.',
        'Les associés ont la qualité de commerçant après immatriculation.',
        'Gérance par un ou plusieurs gérants selon les statuts.',
        'Forme généralement adaptée à une structure fondée sur la confiance entre associés.',
      ],
      steps: [
        'Choisir et vérifier la dénomination',
        'Définir les associés, apports et gérance',
        'Établir les statuts',
        'Réaliser les formalités de publicité',
        'Immatriculer la société au CNRC',
        'Effectuer les formalités fiscales post-création',
        'Déclarer le bénéficiaire effectif si applicable',
      ],
      docs: [
        { name: "Pièces d'identité des associés/gérant(s)", description: 'À adapter au dossier', sourceKey: 'identity' },
        { name: 'Statuts de la SNC', description: 'Acte constitutif', sourceKey: 'statuts' },
        { name: 'Justificatif du siège/local', description: 'Document correspondant au siège', sourceKey: 'siege' },
        { name: 'Preuve de publication légale / BOAL', description: 'Selon les formalités', sourceKey: 'boal' },
        { name: "Formulaire d'immatriculation personne morale", description: 'CNRC', sourceKey: 'cnrc' },
        { name: 'Justificatifs de paiement des droits', description: 'Selon le dossier', sourceKey: 'fees' },
        { name: 'Déclaration du bénéficiaire effectif', description: 'À vérifier selon le dossier', sourceKey: 'benef' },
      ],
      fiscal: "Le régime fiscal dépend de l'activité et de la situation fiscale. Ne pas déduire le taux d'imposition de la seule forme SNC. La TAP a été supprimée ; la TLS a un champ d'application spécifique.",
    },
    // Literal transcription of forms.AE (Algeria's auto-entrepreneur/ANAE
    // form). `badge` in the source is "ANAE"; kept as key 'AE' here since
    // LegalForm already uses that code.
    AE: {
      wizardSteps: ["Projet","Forme juridique","Identité & activité","Domiciliation","Documents","Mandat JurisWoo","Dossier ANAE","Formalités fiscales","Paiement","Finalisation"],
      label: 'AE',
      law: "Le statut de l'auto-entrepreneur est régi par la loi n°22-23 du 18 décembre 2022. Les seuils, activités éligibles et obligations doivent être récupérés depuis les sources ANAE et les textes à jour avant affichage contractuel.",
      conditions: [
        "Activité individuelle éligible au statut d'auto-entrepreneur.",
        "Pas de capital social à constituer.",
        "Dispense d'inscription au registre du commerce dans les conditions prévues par la loi.",
        "Le régime fiscal applicable doit être vérifié selon l'activité et la réglementation en vigueur.",
        "Le parcours JurisWoo doit vérifier l'activité avant de confirmer l'éligibilité.",
        "Ne pas afficher un plafond de 32 000 € ou un taux IFU de 0,5 % comme règle universelle sans validation de la version réglementaire applicable."
      ],
      steps: [
        "Vérifier l'activité dans la nomenclature ANAE",
        "Créer/déposer la demande ANAE",
        "Fournir les justificatifs demandés",
        "Obtenir l'inscription au registre national",
        "Effectuer les obligations fiscales et déclaratives applicables"
      ],
      docs: [
        {
          "name": "Pièce d'identité",
          "description": "Selon les exigences ANAE",
          "sourceKey": "identity"
        },
        {
          "name": "Informations sur l'activité",
          "description": "Activité et code correspondant",
          "sourceKey": "activity"
        },
        {
          "name": "Justificatifs spécifiques à l'activité",
          "description": "Uniquement lorsqu'ils sont exigés",
          "sourceKey": "permit"
        },
        {
          "name": "Justificatif d'adresse",
          "description": "Selon le dossier ANAE",
          "sourceKey": "siege"
        }
      ],
      fiscal: "Ne pas présenter un taux ou un plafond comme universel sans validation ANAE/DGI à la date de la demande. La TAP a été supprimée ; la TLS a un champ d'application spécifique.",
    },
  },
  // Turkey (2026-09-11): built from the client's own source file
  // (juriswoo_creation_entreprise_international.html), which explicitly
  // marks its fiscalité/documents/formalités content as "indicative" —
  // same provisional situation Algeria was in before a corrected "final"
  // version arrived. Pricing is deferred entirely (see Formule/Paiement
  // steps in CompanyIncorporationWizard.tsx) — no Stripe product/price
  // exists for Turkey yet. `docs`/`steps` below are this session's own
  // reasonable placeholder content pending that correction, not a
  // verified-final transcription — flagged as such in the phase report.
  // Fix (2026-09-29): "Mandat JurisWoo" — the real client-signing Mandate
  // step (SignWell, kind 'mandate' in classifyStep) — was entirely absent
  // from Turkey's wizardSteps. "Mandat / procuration" (kept, unchanged) is
  // a different, pre-existing thing: a Yes/No/TBD business question about
  // wanting a local representative (kind 'localRepresentative'), not the
  // signable document. Inserted right after "Documents des associés",
  // mirroring France's own Documents -> Mandat JurisWoo adjacency exactly
  // — same step component/logic, no new content (the Mandate template
  // itself already names France/Algérie/Turquie, see
  // create-signwell-request/index.ts). The audit for this fix also found
  // the same step missing from every Algeria legal form below — fixed
  // there too, right after each form's own "Documents" step.
  Turquie: {
    LtdSti: {
      wizardSteps: ["Projet","Forme juridique","Dénomination","Siège & adresse","Associé(s) & dirigeant(s)","Capital","Résidence & nationalité","Activité","Investissement étranger","Documents des associés","Mandat JurisWoo","Mandat / procuration","Vérification du dossier","Formalités","Formule","Paiement","Finalisation"],
      label: 'Ltd. Şti.',
      // Indicative — no source `conditions[]`/`law` yet for Turkey.
      steps: [
        "Choisir et vérifier la dénomination",
        "Définir les associés, le capital et la gérance",
        "Réunir les documents des associés (identité, résidence, traductions/légalisation si nécessaire)",
        "Déposer le dossier auprès du registre de commerce turc (Ticaret Sicili)",
        "Effectuer les formalités fiscales et d'enregistrement post-création",
      ],
      docs: [
        { name: "Pièce d'identité / passeport", status: 'required', description: 'Associé(s) et dirigeant(s)' },
        { name: 'Justificatif de résidence', status: 'required', description: 'Associé(s) et dirigeant(s)' },
        { name: 'Documents de la personne morale (si applicable)', status: 'conditional', description: 'Si un associé est une personne morale' },
      ],
    },
    AS: {
      wizardSteps: ["Projet","Forme juridique","Dénomination","Siège & adresse","Associé(s) & dirigeant(s)","Capital","Résidence & nationalité","Activité","Investissement étranger","Documents des associés","Mandat JurisWoo","Mandat / procuration","Vérification du dossier","Formalités","Formule","Paiement","Finalisation"],
      label: 'A.Ş.',
      steps: [
        "Choisir et vérifier la dénomination",
        "Réunir les actionnaires et définir le capital",
        "Réunir les documents des associés (identité, résidence, traductions/légalisation si nécessaire)",
        "Déposer le dossier auprès du registre de commerce turc (Ticaret Sicili)",
        "Effectuer les formalités fiscales et d'enregistrement post-création",
      ],
      docs: [
        { name: "Pièce d'identité / passeport", status: 'required', description: 'Actionnaire(s) et dirigeant(s)' },
        { name: 'Justificatif de résidence', status: 'required', description: 'Actionnaire(s) et dirigeant(s)' },
        { name: 'Documents de la personne morale (si applicable)', status: 'conditional', description: 'Si un actionnaire est une personne morale' },
      ],
    },
    // The source file's legal-form radio list includes a third catch-all
    // option ("Autre forme à déterminer") alongside Ltd. Şti./A.Ş. — kept
    // as a real, selectable third option (not dropped) for literal
    // fidelity; reuses Ltd. Şti.'s steps/docs since the source gives this
    // catch-all no content of its own.
    Autre: {
      wizardSteps: ["Projet","Forme juridique","Dénomination","Siège & adresse","Associé(s) & dirigeant(s)","Capital","Résidence & nationalité","Activité","Investissement étranger","Documents des associés","Mandat JurisWoo","Mandat / procuration","Vérification du dossier","Formalités","Formule","Paiement","Finalisation"],
      label: 'Autre forme à déterminer',
      steps: [
        "Choisir et vérifier la dénomination",
        "Définir les associés, le capital et la gérance",
        "Réunir les documents des associés (identité, résidence, traductions/légalisation si nécessaire)",
        "Déposer le dossier auprès du registre de commerce turc (Ticaret Sicili)",
        "Effectuer les formalités fiscales et d'enregistrement post-création",
      ],
      docs: [
        { name: "Pièce d'identité / passeport", status: 'required', description: 'Associé(s) et dirigeant(s)' },
        { name: 'Justificatif de résidence', status: 'required', description: 'Associé(s) et dirigeant(s)' },
        { name: 'Documents de la personne morale (si applicable)', status: 'conditional', description: 'Si un associé est une personne morale' },
      ],
    },
  },
};

export const LEGAL_FORMS_BY_COUNTRY: Record<IncorporationCountry, LegalForm[]> = {
  France: ['SASU', 'SAS', 'EURL', 'SARL', 'EI', 'Micro'],
  Algérie: ['EURL', 'SARL', 'SNC', 'SPA', 'AE'],
  Turquie: ['LtdSti', 'AS', 'Autre'],
};

// Client, 2026-12-10: the France picker is presented as blocks rather than
// a flat list of six cards — "creat your SAS/SASU for resident and not
// resident and another bloque for creat your SARL/EURL ... (in
// construction)". SAS/SASU ships now; SARL/EURL is shown so the offer is
// visible but cannot be started, because the generator has no statuts
// model for those two forms yet (only the prototype's 17-article text,
// which is not filing-grade — see
// supabase/functions/generate-incorporation-documents/statuts.ts).
//
// `inConstruction` is the single switch: remove it once the client sends
// the SARL/EURL models and the generator carries them. Nothing else needs
// to change — the forms stay in LEGAL_FORMS_BY_COUNTRY throughout, so
// incorporation_cases rows already created for them keep rendering.
export type FormFamilyKey = 'sas' | 'sarl' | 'individual';

export interface FormFamily {
  key: FormFamilyKey;
  forms: LegalForm[];
  /** i18n key for the block's heading, e.g. "Créez votre SAS / SASU". */
  titleKey: string;
  descKey: string;
  inConstruction?: boolean;
}

export const FRANCE_FORM_FAMILIES: FormFamily[] = [
  {
    key: 'sas',
    forms: ['SASU', 'SAS'],
    titleKey: 'incorporation.family.sas.title',
    descKey: 'incorporation.family.sas.desc',
  },
  {
    key: 'sarl',
    forms: ['EURL', 'SARL'],
    titleKey: 'incorporation.family.sarl.title',
    descKey: 'incorporation.family.sarl.desc',
    inConstruction: true,
  },
  {
    key: 'individual',
    forms: ['EI', 'Micro'],
    titleKey: 'incorporation.family.individual.title',
    descKey: 'incorporation.family.individual.desc',
  },
];

/** The families offered for a country; only France is grouped today. */
export function formFamiliesFor(country: IncorporationCountry): FormFamily[] {
  if (country !== 'France') {
    return [
      {
        key: 'sas',
        forms: LEGAL_FORMS_BY_COUNTRY[country],
        titleKey: 'incorporation.legalForm.title',
        descKey: 'incorporation.legalForm.subtitle',
      },
    ];
  }
  return FRANCE_FORM_FAMILIES;
}

/** True when the form is visible but not yet open for new dossiers. */
export function isFormInConstruction(
  country: IncorporationCountry,
  form: string | null | undefined,
): boolean {
  if (!form) return false;
  return formFamiliesFor(country).some(
    (family) => family.inConstruction === true && (family.forms as string[]).includes(form),
  );
}

// Short one-liner per legal form shown on its picker card. Deliberately
// generic/non-numeric — this map is shared between France and Algeria for
// EURL/SARL (same LegalForm code, different country-specific capital
// rules); Algeria's real corrected figures live in `law`/`conditions`
// above instead, only ever rendered for country === 'Algérie'.
export const LEGAL_FORM_DESCRIPTIONS: Record<LegalForm, string> = {
  SASU: 'Un associé unique, structure souple.',
  SAS: 'Plusieurs associés, fonctionnement flexible.',
  EURL: 'Entreprise unipersonnelle à responsabilité limitée.',
  SARL: 'Structure encadrée pour plusieurs associés.',
  EI: 'Entreprise individuelle.',
  SNC: 'Société de personnes avec au moins deux associés.',
  SPA: 'Société par actions.',
  AE: 'Auto-entrepreneur — régime simplifié, sans capital social.',
  Micro: 'Entreprise individuelle sous régime micro-entrepreneur.',
  // Literal source option text is "Ltd. Şti. — Limited Şirket" / "A.Ş. —
  // Anonim Şirket" — reconstructed here as name (legalFormDisplayName) +
  // description, since the picker card renders those as two lines rather
  // than one combined string.
  LtdSti: 'Limited Şirket',
  AS: 'Anonim Şirket',
  Autre: '',
};

// ─── Algeria official sources (literal transcription of `SOURCES` and
// `sourceFor()` from the Algeria source file) ────────────────────────────
export const ALGERIA_SOURCES = {
  commerce: 'https://www.commerce.gov.dz/fr/choix-de-la-forme-juridique-de-votre-entreprise',
  code: 'https://www.commerce.gov.dz/media/reglementation/source/concurrence/code-commerce/fr/llivre5ccfr.pdf',
  cnrc: 'https://sidjilcom.cnrc.dz/',
  docs: 'https://sidjilcom.cnrc.dz/en/web/sidjilcom/documents?files=form',
  dgiIBS: 'https://www.mfdgi.gov.dz/fr/professionnels/services-pro/regime-reel/ibs',
  dgiTVA: 'https://www.mfdgi.gov.dz/fr/professionnels/services-pro/regime-reel/la-taxe-sur-la-valeur-ajoutee',
  dgiTLS: 'https://mfdgi.gov.dz/fr/professionnels/services-pro/regime-reel/tls',
  // Not in the source's own SOURCES object — it's inlined directly in
  // `sourceFor()`'s map for the 'activity' key ("https://anae.dz/").
  anae: 'https://anae.dz/',
} as const;

type AlgeriaSourceKey = keyof typeof ALGERIA_SOURCES;

// Literal transcription of the source's `sourceFor(type)` map.
const ALGERIA_SOURCE_FOR: Record<string, AlgeriaSourceKey> = {
  cnrc: 'docs',
  benef: 'docs',
  statuts: 'commerce',
  identity: 'commerce',
  siege: 'docs',
  boal: 'docs',
  pv: 'commerce',
  governance: 'commerce',
  fees: 'docs',
  permit: 'commerce',
  activity: 'anae',
};

// `sourceFor()` in the source file defaults to SOURCES.docs for any
// unmapped type — same fallback here.
export function sourceForDoc(sourceKey: string | undefined): string {
  if (!sourceKey) return ALGERIA_SOURCES.docs;
  return ALGERIA_SOURCES[ALGERIA_SOURCE_FOR[sourceKey] ?? 'docs'];
}

// The source file's own "Sources officielles" reference section — same 7
// links, same order, every form's panel.
export const ALGERIA_OFFICIAL_SOURCES: { labelKey: string; fallbackLabel: string; url: string }[] = [
  { labelKey: 'incorporation.sources.commerce', fallbackLabel: 'Ministère du Commerce — choix de la forme juridique', url: ALGERIA_SOURCES.commerce },
  { labelKey: 'incorporation.sources.code', fallbackLabel: 'Code de commerce — Ministère du Commerce', url: ALGERIA_SOURCES.code },
  { labelKey: 'incorporation.sources.cnrc', fallbackLabel: 'CNRC / Sidjilcom', url: ALGERIA_SOURCES.cnrc },
  { labelKey: 'incorporation.sources.docs', fallbackLabel: 'Documents et formulaires CNRC', url: ALGERIA_SOURCES.docs },
  { labelKey: 'incorporation.sources.dgiIBS', fallbackLabel: 'DGI — IBS', url: ALGERIA_SOURCES.dgiIBS },
  { labelKey: 'incorporation.sources.dgiTVA', fallbackLabel: 'DGI — TVA', url: ALGERIA_SOURCES.dgiTVA },
  { labelKey: 'incorporation.sources.dgiTLS', fallbackLabel: 'DGI — TLS', url: ALGERIA_SOURCES.dgiTLS },
];

export function translateAlgeriaLaw(form: string, t: TFunction): string | null {
  const workflow = FORM_WORKFLOWS.Algérie[form as LegalForm];
  if (!workflow?.law) return null;
  return translateIncorporationText(workflow.law, t);
}

export function translateAlgeriaConditions(form: string, t: TFunction): string[] {
  const workflow = FORM_WORKFLOWS.Algérie[form as LegalForm];
  if (!workflow?.conditions) return [];
  return workflow.conditions.map((text) => translateIncorporationText(text, t));
}

export function translateFranceQuestions(form: string, t: TFunction): string[] {
  const workflow = FORM_WORKFLOWS.France[form as LegalForm];
  if (!workflow?.questions) return [];
  return workflow.questions.map((text) => translateIncorporationText(text, t));
}

export function translateAlgeriaFiscal(form: string, t: TFunction): string | null {
  const workflow = FORM_WORKFLOWS.Algérie[form as LegalForm];
  if (!workflow?.fiscal) return null;
  return translateIncorporationText(workflow.fiscal, t);
}

// ─── Upload constraints (Guichet Unique's real requirements, per both
// source files: "Seuls les PDF sont acceptés... taille maximale... 10 Mo") ─
export const MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const ALLOWED_UPLOAD_MIME_TYPE = 'application/pdf';

export function validateUploadFile(file: File, t: TFunction): string | null {
  if (file.type !== ALLOWED_UPLOAD_MIME_TYPE) {
    return t('incorporation.errors.uploadNotPdf');
  }
  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    return t('incorporation.errors.uploadTooLarge');
  }
  return null;
}

// France-only disclaimer shown near the document checklist (literal
// transcription of the France source's `.official` box text).
const GUICHET_UNIQUE_DISCLAIMER_FALLBACK =
  'Le Guichet Unique détermine les pièces exigées en fonction des informations déclarées. Cette liste est une aide à la préparation de votre dossier, non une garantie d’exhaustivité.';

export function translateGuichetUniqueDisclaimer(t: TFunction): string {
  return t('incorporation.notes.guichetUniqueDisclaimer', { defaultValue: GUICHET_UNIQUE_DISCLAIMER_FALLBACK });
}

// Micro-entreprise's own eligibility caveat — deliberately no turnover
// ceiling figure stated (thresholds vary by activity and are revised
// periodically), same reasoning as Algeria's AE form above.
const MICRO_ELIGIBILITY_FALLBACK =
  'Le régime micro-entrepreneur est soumis à des plafonds de chiffre d’affaires qui varient selon l’activité et sont révisés périodiquement — à vérifier auprès des seuils officiels en vigueur avant de valider ce choix.';

export function translateMicroEligibilityNote(t: TFunction): string {
  return t('incorporation.notes.microEligibility', { defaultValue: MICRO_ELIGIBILITY_FALLBACK });
}

export function getWorkflow(country: IncorporationCountry, legalForm: string | null | undefined): IncorporationWorkflow | null {
  if (!legalForm) return null;
  return FORM_WORKFLOWS[country]?.[legalForm as LegalForm] ?? null;
}

const LEGAL_FORM_DISPLAY_NAMES: Partial<Record<LegalForm, string>> = {
  Micro: 'Micro-entreprise',
  LtdSti: 'Ltd. Şti.',
  AS: 'A.Ş.',
  Autre: 'Autre forme à déterminer',
};

export function legalFormDisplayName(form: string | null | undefined): string {
  if (!form) return '—';
  return LEGAL_FORM_DISPLAY_NAMES[form as LegalForm] ?? form;
}

export function getSteps(country: IncorporationCountry, legalForm: string | null | undefined): string[] {
  return getWorkflow(country, legalForm)?.wizardSteps ?? [];
}

// ─── i18n for the transcribed FORM_WORKFLOWS content ───────────────────
// Step names, document names/descriptions, legal-form descriptions, and
// country names are all literal French strings transcribed from the
// source files — looked up by exact string, falling back to that string
// itself if no translation exists yet. Legal form CODES (SASU, SARL,
// EURL, etc.) are deliberately NOT translated — official designations,
// no more translatable than "LLC" or "Inc".
export function translateCountryName(country: IncorporationCountry, t: TFunction): string {
  return t(`incorporation.countries.${country}`, { defaultValue: country });
}

export function translateStepName(name: string, t: TFunction): string {
  return t(`incorporation.stepNames.${name}`, { defaultValue: name });
}

export function translateDocName(name: string, t: TFunction): string {
  return translateIncorporationText(name, t);
}

export function translateDocDescription(text: string, t: TFunction): string {
  return translateIncorporationText(text, t);
}

// The exact French source strings identify translations without changing item
// order, document IDs, source mappings or the operational navigation sequence.
export function translateIncorporationText(text: string, t: TFunction): string {
  // Colons in fiscal/legal sentences are text, not i18next namespace separators.
  return t(`incorporation.legalContent.${text}`, { defaultValue: text, nsSeparator: false });
}

export function translateLegalFormDescription(form: string, t: TFunction): string {
  const fallback = LEGAL_FORM_DESCRIPTIONS[form as LegalForm] ?? '';
  return t(`incorporation.legalFormDescriptions.${form}`, { defaultValue: fallback });
}

// ─── Mandate role/capacity (Mandat JurisWoo step) ──────────────────────
// Canonical keys stored in `answers['role']` — single-select matching the
// confirmed reference document (Mandat_de_formalités_de_création_
// d_entreprise.pdf) exactly. 'other' pairs with a free-text `roleOther`
// answer, same canonical-key/display-label split as the rest of this file
// (see translateIncorporationText above).
export const MANDATE_ROLE_KEYS = [
  'founder_partner',
  'president',
  'manager',
  'legal_representative',
  'sole_trader',
  'other',
] as const;

export type MandateRoleKey = (typeof MANDATE_ROLE_KEYS)[number];

const MANDATE_ROLE_LABELS_FR: Record<MandateRoleKey, string> = {
  founder_partner: 'Associé(e) / Fondateur(trice)',
  president: 'Président(e)',
  manager: 'Gérant(e)',
  legal_representative: 'Représentant(e) légal(e)',
  sole_trader: 'Entrepreneur individuel',
  other: 'Autre',
};

export function translateMandateRole(key: string, t: TFunction): string {
  const fallback = MANDATE_ROLE_LABELS_FR[key as MandateRoleKey] ?? key;
  return t(`incorporation.mandateRoles.${key}`, { defaultValue: fallback });
}

// ─── Shared yes/no-style options (Turkey's Résidence & nationalité /
// Investissement étranger / Mandat-procuration steps) ───────────────────
// Same canonical-key/display-label split as MANDATE_ROLE_KEYS above —
// 'unknown'/'tbd' are only ever offered by fields whose source wording
// includes "Je ne sais pas" / "À déterminer".
export const YES_NO_OPTION_KEYS = ['yes', 'no'] as const;
// Order matches the source file's own literal listing for this field
// ("Je ne sais pas / Oui / Non") — unknown first, not last.
export const YES_NO_UNKNOWN_OPTION_KEYS = ['unknown', 'yes', 'no'] as const;
export const YES_NO_TBD_OPTION_KEYS = ['yes', 'no', 'tbd'] as const;
export type CommonOptionKey = 'yes' | 'no' | 'unknown' | 'tbd';

const COMMON_OPTION_LABELS_FR: Record<CommonOptionKey, string> = {
  yes: 'Oui',
  no: 'Non',
  unknown: 'Je ne sais pas',
  tbd: 'À déterminer',
};

export function translateCommonOption(key: string, t: TFunction): string {
  const fallback = COMMON_OPTION_LABELS_FR[key as CommonOptionKey] ?? key;
  return t(`incorporation.commonOptions.${key}`, { defaultValue: fallback });
}

// ─── Fiscalité & activité (France, tax/VAT regime) ─────────────────────
// Same canonical-key/display-label split as MANDATE_ROLE_KEYS/
// YES_NO_*_OPTION_KEYS above — this step doesn't decide the applicable
// regime (that's a real tax analysis), it only records what the client
// declared, same spirit as isRegulatedSector elsewhere in this file.
export const TAX_REGIME_KEYS = ['is', 'ir_option', 'tbd'] as const;
export type TaxRegimeKey = (typeof TAX_REGIME_KEYS)[number];

const TAX_REGIME_LABELS_FR: Record<TaxRegimeKey, string> = {
  is: 'IS',
  ir_option: 'IR — option si applicable',
  tbd: 'À déterminer',
};

export function translateTaxRegime(key: string, t: TFunction): string {
  const fallback = TAX_REGIME_LABELS_FR[key as TaxRegimeKey] ?? key;
  return t(`incorporation.taxRegimes.${key}`, { defaultValue: fallback });
}

export const VAT_REGIME_KEYS = ['exemption', 'simplified_real', 'standard_real', 'tbd'] as const;
export type VatRegimeKey = (typeof VAT_REGIME_KEYS)[number];

const VAT_REGIME_LABELS_FR: Record<VatRegimeKey, string> = {
  exemption: 'Franchise en base — si applicable',
  simplified_real: 'Réel simplifié — si applicable',
  standard_real: 'Réel normal — si applicable',
  tbd: 'À déterminer',
};

export function translateVatRegime(key: string, t: TFunction): string {
  const fallback = VAT_REGIME_LABELS_FR[key as VatRegimeKey] ?? key;
  return t(`incorporation.vatRegimes.${key}`, { defaultValue: fallback });
}

// ─── Capital & apports (France, capital-deposit status) ────────────────
// Mockup's own distinction between "capital prévu", "dépôt effectué" and
// "attestation de dépôt reçue" — same canonical-key/label split as above.
export const CAPITAL_DEPOSIT_STATUS_KEYS = ['planned', 'deposited', 'certificate_received'] as const;
export type CapitalDepositStatusKey = (typeof CAPITAL_DEPOSIT_STATUS_KEYS)[number];

const CAPITAL_DEPOSIT_STATUS_LABELS_FR: Record<CapitalDepositStatusKey, string> = {
  planned: 'Capital prévu',
  deposited: 'Dépôt effectué',
  certificate_received: 'Attestation de dépôt reçue',
};

export function translateCapitalDepositStatus(key: string, t: TFunction): string {
  const fallback = CAPITAL_DEPOSIT_STATUS_LABELS_FR[key as CapitalDepositStatusKey] ?? key;
  return t(`incorporation.capitalDepositStatuses.${key}`, { defaultValue: fallback });
}

// ─── Step-content classification ───────────────────────────────────────
// Classifies a step by name into which generic content block it needs.
// Kept name-driven (not index-driven) since several different per-form
// step arrays reuse the same step name (e.g. every "Documents" step
// across every form/country renders identically).

export type StepKind =
  | 'project'
  // France only — standalone step asking only isResidentOfCreationCountry
  // (pulled out of 'legalForm' per the client's mockup, which asks
  // residency first, on its own, before anything else — it's the single
  // most consequential question for which France tier applies).
  | 'residency'
  // France only — "Combien serez-vous d'associés ?", asked between
  // Résidence and Forme juridique. The client's own reference prototype
  // (JurisWoo-espace-client final.html) asks this before the legal form
  // so the form list can be narrowed to two cards instead of four: alone
  // → SASU/EURL, several → SAS/SARL. Narrowing the choice is the point —
  // the client's complaint was that four unexplained forms was too much.
  | 'partnerCount'
  | 'legalForm'
  | 'companyName'
  | 'seatLocal'
  | 'directors'
  | 'capital'
  // France only — SAS/SASU/SARL/EURL's dedicated beneficial-owners step
  // (mockup step 7). Not offered to EI/Micro: those are sole-trader forms
  // where the entrepreneur is already the only person identified anywhere
  // in the dossier, so a separate UBO identification step would just repeat
  // the 'identityActivity' step's own answers.
  | 'beneficialOwners'
  // France only — tax regime, VAT regime, corporate purpose (for tax
  // purposes) and forecast revenue (mockup step 8). Offered to every
  // France legal form, including EI/Micro, since the tax/VAT regime
  // question is independent of having associates or share capital.
  | 'taxActivity'
  | 'statutes'
  | 'announcement'
  // France only — the single "Génération" step that replaces the separate
  // Statuts / Annonce légale / Mandat JurisWoo steps. Those three were
  // three screens for one idea: here is the paperwork we wrote for you,
  // read it and sign it. 'statutes' and 'announcement' are kept as kinds
  // because Algeria still routes "Statuts & notaire" and "Publication"
  // through them.
  | 'generation'
  // France only — the single "Suivi du dossier" step that replaces Dépôt
  // + Finalisation: one timeline the client reads, rather than two
  // screens that each describe part of the same wait.
  | 'tracking'
  | 'documents'
  | 'domiciliation'
  | 'identityActivity'
  | 'registryOffice'
  | 'fiscalFormalities'
  | 'microEligibility'
  | 'mandate'
  | 'formule'
  | 'payment'
  | 'finalization'
  // Turkey-only kinds (2026-09-11) — see the Turquie FORM_WORKFLOWS entry
  // and its "indicative" note above.
  | 'residenceNationality'
  | 'businessActivity'
  | 'foreignInvestment'
  | 'localRepresentative'
  // Turkey-only kinds added during the fidelity-fix pass (2026-09-12) —
  // "Dénomination"/"Capital"/"Finalisation" are shared step NAMES with
  // Algeria (and Finalisation with every country), so those three can't
  // be repointed here without changing Algeria/France's own rendering —
  // see resolveStepKind in CompanyIncorporationWizard.tsx, which
  // overrides classifyStep's result to these kinds only when
  // country === 'Turquie'. "Vérification du dossier"/"Associé(s) &
  // dirigeant(s)" are Turkey-exclusive strings, so those ARE classified
  // here directly, same as every other kind.
  | 'turkeyCompanyName'
  | 'turkeyCapital'
  | 'turkeyPartnersOfficers'
  | 'turkeyGenericStep'
  | 'turkeyReview'
  | 'turkeyFinalization'
  | 'generic';

const DIRECTOR_STEP_NAMES = new Set([
  // France's simplified flow names this step "Dirigeant" for every form —
  // the associates themselves are now captured on "Capital & apports",
  // next to the apport each one makes, instead of on this step.
  'Dirigeant',
  'Président',
  'Gérant',
  'Associé unique & gérant',
  'Associés & président',
  'Associés & gérant(s)',
  'Associés & gérance',
  'Actionnaires',
  'Organes de gestion',
]);

export function classifyStep(stepName: string): StepKind {
  if (stepName === 'Projet') return 'project';
  if (stepName === 'Résidence') return 'residency';
  if (stepName === 'Associés') return 'partnerCount';
  if (stepName === 'Forme juridique') return 'legalForm';
  if (stepName === 'Dénomination & siège' || stepName === 'Dénomination' || stepName === 'Société') return 'companyName';
  if (stepName === 'Siège & local' || stepName === 'Siège & adresse' || stepName === 'Siège social') return 'seatLocal';
  if (DIRECTOR_STEP_NAMES.has(stepName)) return 'directors';
  if (stepName === 'Capital' || stepName === 'Capital & apports') return 'capital';
  if (stepName === 'Bénéficiaires effectifs') return 'beneficialOwners';
  if (stepName === 'Fiscalité & activité' || stepName === 'Fiscalité') return 'taxActivity';
  if (stepName === 'Génération') return 'generation';
  if (stepName === 'Suivi du dossier') return 'tracking';
  if (stepName === 'Statuts' || stepName === 'Statuts & notaire') return 'statutes';
  if (stepName === 'Annonce légale' || stepName === 'Publication') return 'announcement';
  if (stepName === 'Documents' || stepName === 'Documents des associés' || stepName === 'Pièces obligatoires') return 'documents';
  if (stepName === 'Domiciliation') return 'domiciliation';
  if (stepName === 'Identité & activité' || stepName === 'Activité réglementée') return 'identityActivity';
  if (stepName === 'Guichet unique' || stepName === 'Dossier CNRC' || stepName === 'Dossier ANAE' || stepName === 'Dépôt') return 'registryOffice';
  if (stepName === 'Formalités fiscales') return 'fiscalFormalities';
  if (stepName === 'Éligibilité micro-entreprise') return 'microEligibility';
  if (stepName === 'Mandat JurisWoo') return 'mandate';
  if (stepName === 'Formule' || stepName === 'Pack Algérie') return 'formule';
  if (stepName === 'Paiement') return 'payment';
  if (stepName === 'Finalisation') return 'finalization';
  if (stepName === 'Résidence & nationalité') return 'residenceNationality';
  if (stepName === 'Activité') return 'businessActivity';
  if (stepName === 'Investissement étranger') return 'foreignInvestment';
  if (stepName === 'Mandat / procuration') return 'localRepresentative';
  if (stepName === 'Associé(s) & dirigeant(s)') return 'turkeyPartnersOfficers';
  // "Vérification du dossier" gets its own real review/checklist kind —
  // "Formalités" keeps the generic 2-field fallback, unchanged (2026-09-12
  // fix: the two were previously conflated under 'turkeyGenericStep').
  if (stepName === 'Vérification du dossier') return 'turkeyReview';
  if (stepName === 'Formalités') return 'turkeyGenericStep';
  return 'generic';
}

// Turkey's "Dénomination"/"Capital"/"Finalisation" steps share their NAME
// with Algeria (Finalisation with every country) but need genuinely
// different field content per the client-confirmed source file
// (juriswoo_creation_entreprise_international.html) — this overrides
// classifyStep's result for those three step names, but only when
// country is Turquie, so Algeria/France's own rendering is untouched.
export function resolveStepKind(stepName: string, country: IncorporationCountry): StepKind {
  const base = classifyStep(stepName);
  if (country !== 'Turquie') return base;
  if (stepName === 'Dénomination') return 'turkeyCompanyName';
  if (stepName === 'Capital') return 'turkeyCapital';
  if (stepName === 'Finalisation') return 'turkeyFinalization';
  return base;
}

// ─── Pricing ────────────────────────────────────────────────────────────
// France: residency + legal form (+ a "Complex dossier" override) determine
// a single applicable tier — the client no longer picks freely among the
// four. Algeria: single flat pack, no tier choice. Stripe Price/Product ids
// supplied directly by the client — real one-time Prices, not placeholders.
export type FrancePlanKey = '790' | '990' | '1290' | '1690';

export interface IncorporationPlanOption {
  key: string;
  priceCents: number;
  stripePriceId: string;
  stripeProductId: string;
}

// The "Complex dossier" tier's checkout mechanism (direct payment vs. a
// "request a quote" flow) is still pending client confirmation — this key
// is exported so the wizard and the create-incorporation-checkout edge
// function can each isolate their Complex-tier branch behind it, so that
// swapping the Complex tier's action later doesn't touch the France
// pricing/tier logic itself.
export const COMPLEX_FRANCE_PLAN_KEY: FrancePlanKey = '1690';

// No tier is marked "featured" — the wizard's own Formule step doesn't
// mark one either. Recommending one tier as featured would be inventing a
// business decision never stated for this specific service.
export const FRANCE_PLANS: Record<FrancePlanKey, IncorporationPlanOption> = {
  '790': { key: '790', priceCents: 79000, stripePriceId: 'price_1UIrOp3p35nLtrvwXClFk12F', stripeProductId: 'prod_VJUNxbeKXy6eG6' },
  '990': { key: '990', priceCents: 99000, stripePriceId: 'price_1UIrQa3p35nLtrvwvTDh1Zjy', stripeProductId: 'prod_VJUPdYRjTtmMR5' },
  '1290': { key: '1290', priceCents: 129000, stripePriceId: 'price_1UIrS83p35nLtrvw6GqPPDTn', stripeProductId: 'prod_VJURZbpE0VNoIK' },
  '1690': { key: COMPLEX_FRANCE_PLAN_KEY, priceCents: 169000, stripePriceId: 'price_1UIrTk3p35nLtrvw8AqoiBWh', stripeProductId: 'prod_VJUSaypQsfLXc0' },
};

// Display order + i18n key pair for each France tier — shared by the
// wizard's Formule step and the public pricing page so both read the same
// name/description copy and can never drift apart.
export const FRANCE_TIER_DISPLAY: { plan: FrancePlanKey; nameKey: string; descKey: string }[] = [
  { plan: '790', nameKey: 'residentSasuEurl', descKey: 'residentSasuEurlDesc' },
  { plan: '990', nameKey: 'residentSasSarl', descKey: 'residentSasSarlDesc' },
  { plan: '1290', nameKey: 'nonResident', descKey: 'nonResidentDesc' },
  { plan: '1690', nameKey: 'complex', descKey: 'complexDesc' },
];

// The fee is taken in two instalments (client, 2026-12-11): half to open
// the dossier, half once it is delivered. One function owns the
// arithmetic so the wizard, the checkout function and the webhook can
// never disagree about what is owed — the balance is derived by
// subtraction rather than halved a second time, so an odd number of cents
// lands on the deposit instead of vanishing.
export const DEPOSIT_PERCENT = 50;

export interface PaymentSplit {
  depositCents: number;
  balanceCents: number;
}

export function splitPaymentCents(totalCents: number): PaymentSplit {
  const safeTotal = Math.max(0, Math.round(totalCents));
  const depositCents = Math.ceil((safeTotal * DEPOSIT_PERCENT) / 100);
  return { depositCents, balanceCents: safeTotal - depositCents };
}

export type PaymentPhase = 'deposit' | 'balance';

/** What this phase costs, for a dossier whose full price is totalCents. */
export function amountForPhase(totalCents: number, phase: PaymentPhase): number {
  const split = splitPaymentCents(totalCents);
  return phase === 'deposit' ? split.depositCents : split.balanceCents;
}

export const ALGERIA_PACK: IncorporationPlanOption = {
  key: 'algeria_pack',
  priceCents: 249000,
  stripePriceId: 'price_1UAXu23p35nLtrvwlZvQNrrM',
  stripeProductId: 'prod_VAthXJPewhMPV2',
};

export function planOptionFor(country: IncorporationCountry, plan: string | null | undefined): IncorporationPlanOption | null {
  if (country === 'Algérie') return ALGERIA_PACK;
  if (!plan) return null;
  return FRANCE_PLANS[plan as FrancePlanKey] ?? null;
}

// Determines the single France tier applicable to this dossier from what
// the wizard has already collected:
//  - residency ('yes'/'no' from the reused isResidentOfCreationCountry
//    field, asked on France's own "Forme juridique" step) is the primary
//    split;
//  - within residents, SASU/EURL (single-owner forms) price lower than
//    SAS/SARL (multi-party forms) — matches the four real Stripe tiers
//    the client created;
//  - a regulated activity (isRegulatedSector === 'yes', same field Turkey
//    already asks) always overrides to the Complex-dossier tier, since a
//    regulated activity is exactly the case that already requires an
//    extra "Autorisation, diplôme ou titre professionnel" document for
//    every France legal form (see FORM_WORKFLOWS.France[*].docs above) —
//    i.e. it's already the signal this codebase treats as "more involved
//    than the standard dossier".
//  - EI/Micro (sole-trader forms) aren't named in the client's 4 tiers;
//    as single-owner structures they're closest to SASU/EURL, so they're
//    priced on that branch pending explicit client confirmation.
export function determineFrancePlan(
  isResident: 'yes' | 'no' | '' | null | undefined,
  legalForm: string | null | undefined,
  isRegulatedActivity: 'yes' | 'no' | 'unknown' | '' | null | undefined,
): FrancePlanKey | null {
  if (isRegulatedActivity === 'yes') return COMPLEX_FRANCE_PLAN_KEY;
  if (isResident === 'no') return '1290';
  if (isResident !== 'yes') return null;
  if (legalForm === 'SAS' || legalForm === 'SARL') return '990';
  if (legalForm === 'SASU' || legalForm === 'EURL' || legalForm === 'EI' || legalForm === 'Micro') return '790';
  return null;
}

// Which of the two "resident" tiers applies, based on legal form alone —
// used by the Formule step's 3-card display (Resident / Non-resident /
// Complex, mirroring the client's mockup) to pick a single Resident
// card's price/label regardless of whether residency has been answered
// yet. Same SAS/SARL-vs-SASU/EURL/EI/Micro split as determineFrancePlan
// above, just without the residency/regulated-activity gating.
export function franceResidentTierKey(legalForm: string | null | undefined): '790' | '990' {
  return legalForm === 'SAS' || legalForm === 'SARL' ? '990' : '790';
}
