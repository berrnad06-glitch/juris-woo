// Phase 3 (client's numbering): Company Incorporation service.
// FORM_WORKFLOWS below is a direct, exact transcription of the
// `FORM_WORKFLOWS` object from `JurisWoo_Creation_Entreprise_FINAL_v2_corrige_1.html`
// (see AUDIT_12.md §2.1/§2.2) — not the mockup's dead `STEPS` object, which
// is never actually used there (overwritten every render). Step names and
// document lists are transcribed verbatim (including French wording) since
// the step-content dispatch in the wizard component matches against these
// exact strings.

import type { TFunction } from 'i18next';

export type IncorporationCountry = 'France' | 'Algérie';

export type LegalForm = 'SASU' | 'SAS' | 'EURL' | 'SARL' | 'EI' | 'SNC' | 'SPA' | 'AE';

// [name, providedBy, statusText] — same 3-tuple shape as the mockup's own
// `docs` arrays, kept as a tuple (not an object) so the transcription below
// reads as close to the source as possible.
export type IncorporationDocTuple = [name: string, providedBy: string, statusText: string];

export interface IncorporationWorkflow {
  label: string;
  steps: string[];
  docs: IncorporationDocTuple[];
}

export const FORM_WORKFLOWS: Record<IncorporationCountry, Partial<Record<LegalForm, IncorporationWorkflow>>> = {
  France: {
    SASU: {
      label: 'SASU',
      steps: ['Projet', 'Forme juridique', 'Dénomination & siège', 'Président', 'Capital & apports', 'Statuts', 'Annonce légale', 'Documents', 'Mandat JurisWoo', 'Formule', 'Paiement', 'Dépôt', 'Finalisation'],
      docs: [
        ['Pièce d’identité du président', 'Client', 'Obligatoire'],
        ['Justificatif du siège social', 'Client', 'Obligatoire'],
        ['Déclaration de non-condamnation + filiation', 'Client', 'Obligatoire'],
        ['Statuts SASU', 'JurisWoo', 'Préparation'],
        ['Attestation de dépôt des fonds', 'JurisWoo', 'Selon le cas'],
        ['Attestation de parution', 'JurisWoo', 'Obtention'],
        ['Mandat de formalités', 'Client', 'Si JurisWoo dépose'],
        ['Autorisation / qualification', 'Client', 'Si activité réglementée'],
        ['Déclaration des bénéficiaires effectifs', 'JurisWoo', 'Préparation'],
      ],
    },
    SAS: {
      label: 'SAS',
      steps: ['Projet', 'Forme juridique', 'Dénomination & siège', 'Associés & président', 'Capital & apports', 'Statuts', 'Annonce légale', 'Documents', 'Mandat JurisWoo', 'Formule', 'Paiement', 'Dépôt', 'Finalisation'],
      docs: [
        ['Pièces d’identité des dirigeants', 'Client', 'Obligatoire selon dossier'],
        ['Pièces d’identité des associés concernés', 'Client', 'Selon dossier'],
        ['Justificatif du siège social', 'Client', 'Obligatoire'],
        ['Déclarations de non-condamnation + filiations', 'Client', 'Pour dirigeants concernés'],
        ['Statuts SAS', 'JurisWoo', 'Préparation'],
        ['Attestation de dépôt des fonds', 'JurisWoo', 'Selon le cas'],
        ['Attestation de parution', 'JurisWoo', 'Obtention'],
        ['Mandat de formalités', 'Client', 'Si JurisWoo dépose'],
        ['Rapport du commissaire aux apports', 'JurisWoo', 'Si apports concernés'],
        ['Bénéficiaires effectifs', 'JurisWoo', 'Préparation'],
      ],
    },
    EURL: {
      label: 'EURL',
      steps: ['Projet', 'Forme juridique', 'Dénomination & siège', 'Gérant', 'Capital & apports', 'Statuts', 'Annonce légale', 'Documents', 'Mandat JurisWoo', 'Formule', 'Paiement', 'Dépôt', 'Finalisation'],
      docs: [
        ['Pièce d’identité du gérant', 'Client', 'Obligatoire'],
        ['Justificatif du siège social', 'Client', 'Obligatoire'],
        ['Déclaration de non-condamnation + filiation', 'Client', 'Obligatoire'],
        ['Statuts EURL', 'JurisWoo', 'Préparation'],
        ['Attestation de dépôt des fonds', 'JurisWoo', 'Selon le cas'],
        ['Attestation de parution', 'JurisWoo', 'Obtention'],
        ['Mandat de formalités', 'Client', 'Si JurisWoo dépose'],
        ['Rapport du commissaire aux apports', 'JurisWoo', 'Si nécessaire'],
        ['Bénéficiaires effectifs', 'JurisWoo', 'Préparation'],
        ['Autorisation / qualification', 'Client', 'Si activité réglementée'],
      ],
    },
    SARL: {
      label: 'SARL',
      steps: ['Projet', 'Forme juridique', 'Dénomination & siège', 'Associés & gérant(s)', 'Capital & apports', 'Statuts', 'Annonce légale', 'Documents', 'Mandat JurisWoo', 'Formule', 'Paiement', 'Dépôt', 'Finalisation'],
      docs: [
        ['Pièces d’identité des gérant(s)', 'Client', 'Obligatoire'],
        ['Pièces d’identité des associés concernés', 'Client', 'Selon dossier'],
        ['Justificatif du siège social', 'Client', 'Obligatoire'],
        ['Déclarations de non-condamnation + filiations', 'Client', 'Pour gérant(s)'],
        ['Statuts SARL', 'JurisWoo', 'Préparation'],
        ['Attestation de dépôt des fonds', 'JurisWoo', 'Selon le cas'],
        ['Attestation de parution', 'JurisWoo', 'Obtention'],
        ['Mandat de formalités', 'Client', 'Si JurisWoo dépose'],
        ['Rapport du commissaire aux apports', 'JurisWoo', 'Si nécessaire'],
        ['Bénéficiaires effectifs', 'JurisWoo', 'Préparation'],
        ['Autorisation / qualification', 'Client', 'Si activité réglementée'],
      ],
    },
    EI: {
      label: 'Entreprise individuelle',
      steps: ['Projet', 'Forme juridique', 'Identité & activité', 'Domiciliation', 'Activité réglementée', 'Documents', 'Mandat JurisWoo', 'Formule', 'Paiement', 'Guichet unique', 'Finalisation'],
      docs: [
        ['Pièce d’identité de l’entrepreneur', 'Client', 'Obligatoire'],
        ['Justificatif de domiciliation', 'Client', 'Obligatoire'],
        ['Déclaration de non-condamnation + filiation', 'Client', 'Obligatoire'],
        ['Justificatif du local / domiciliation', 'Client', 'Selon situation'],
        ['Autorisation / diplôme / qualification', 'Client', 'Si activité réglementée'],
        ['Mandat de formalités', 'Client', 'Si JurisWoo dépose'],
      ],
    },
  },
  Algérie: {
    EURL: {
      label: 'EURL',
      steps: ['Projet', 'Forme juridique', 'Dénomination', 'Siège & local', 'Associé unique & gérant', 'Capital', 'Statuts & notaire', 'Publication', 'Documents', 'Dossier CNRC', 'Formalités fiscales', 'Pack Algérie', 'Paiement', 'Finalisation'],
      docs: [
        ['Pièce d’identité du gérant', 'Client', 'À fournir'],
        ['Extrait d’acte de naissance du gérant', 'Client', 'À fournir'],
        ['Extrait de casier judiciaire du gérant', 'Client', 'À fournir'],
        ['Justificatif du local / contrat de location notarié', 'Client', 'À fournir'],
        ['Certificat / réservation de dénomination', 'JurisWoo', 'Obtention'],
        ['Statuts EURL', 'JurisWoo + notaire', 'Préparation'],
        ['Preuve de publication BOAL + quotidien', 'JurisWoo', 'Obtention'],
        ['Quittance droits de timbre', 'JurisWoo', 'Contrôle'],
        ['Reçu droits d’immatriculation RC', 'JurisWoo', 'Contrôle'],
        ['Déclaration du bénéficiaire effectif', 'JurisWoo', 'Préparation'],
        ['Agrément / autorisation', 'Client', 'Si activité réglementée'],
      ],
    },
    SARL: {
      label: 'SARL',
      steps: ['Projet', 'Forme juridique', 'Dénomination', 'Siège & local', 'Associés & gérant(s)', 'Capital', 'Statuts & notaire', 'Publication', 'Documents', 'Dossier CNRC', 'Formalités fiscales', 'Pack Algérie', 'Paiement', 'Finalisation'],
      docs: [
        ['Pièces d’identité des gérant(s)', 'Client', 'À fournir'],
        ['Pièces d’identité des associés concernés', 'Client', 'Selon dossier'],
        ['Extraits d’acte de naissance des gérant(s)', 'Client', 'À fournir'],
        ['Casier judiciaire des gérant(s)', 'Client', 'À fournir'],
        ['Justificatif du local / contrat de location notarié', 'Client', 'À fournir'],
        ['Certificat / réservation de dénomination', 'JurisWoo', 'Obtention'],
        ['Statuts SARL', 'JurisWoo + notaire', 'Préparation'],
        ['Preuve de publication BOAL + quotidien', 'JurisWoo', 'Obtention'],
        ['Quittance droits de timbre', 'JurisWoo', 'Contrôle'],
        ['Reçu droits d’immatriculation RC', 'JurisWoo', 'Contrôle'],
        ['Déclaration du bénéficiaire effectif', 'JurisWoo', 'Préparation'],
        ['Agrément / autorisation', 'Client', 'Si activité réglementée'],
      ],
    },
    SNC: {
      label: 'SNC',
      steps: ['Projet', 'Forme juridique', 'Dénomination', 'Siège & local', 'Associés & gérance', 'Capital', 'Statuts & notaire', 'Publication', 'Documents', 'Dossier CNRC', 'Formalités fiscales', 'Pack Algérie', 'Paiement', 'Finalisation'],
      docs: [
        ['Pièces d’identité de tous les associés', 'Client', 'À fournir'],
        ['Pièces des gérants', 'Client', 'Selon dossier'],
        ['Extraits d’acte de naissance des gérants', 'Client', 'À fournir'],
        ['Casier judiciaire des gérants', 'Client', 'À fournir'],
        ['Justificatif du local / contrat de location notarié', 'Client', 'À fournir'],
        ['Certificat / réservation de dénomination', 'JurisWoo', 'Obtention'],
        ['Statuts SNC', 'JurisWoo + notaire', 'Préparation'],
        ['Preuve de publication BOAL + quotidien', 'JurisWoo', 'Obtention'],
        ['Quittance droits de timbre', 'JurisWoo', 'Contrôle'],
        ['Reçu droits d’immatriculation RC', 'JurisWoo', 'Contrôle'],
        ['Déclaration du bénéficiaire effectif', 'JurisWoo', 'Préparation'],
        ['Agrément / autorisation', 'Client', 'Si activité réglementée'],
      ],
    },
    SPA: {
      label: 'SPA',
      steps: ['Projet', 'Forme juridique', 'Dénomination', 'Siège & local', 'Actionnaires', 'Capital', 'Organes de gestion', 'Statuts & notaire', 'Publication', 'Documents', 'Dossier CNRC', 'Formalités fiscales', 'Pack Algérie', 'Paiement', 'Finalisation'],
      docs: [
        ['Pièces d’identité des dirigeants concernés', 'Client', 'À fournir'],
        ['Pièces des actionnaires concernés', 'Client', 'Selon dossier'],
        ['Extraits d’acte de naissance des dirigeants', 'Client', 'À fournir'],
        ['Casier judiciaire des dirigeants concernés', 'Client', 'À fournir'],
        ['Justificatif du local / contrat de location notarié', 'Client', 'À fournir'],
        ['Certificat / réservation de dénomination', 'JurisWoo', 'Obtention'],
        ['Statuts SPA', 'JurisWoo + notaire', 'Préparation'],
        ['Documents de capital / souscription', 'JurisWoo + notaire', 'Selon montage'],
        ['Preuve de publication BOAL + quotidien', 'JurisWoo', 'Obtention'],
        ['Quittance droits de timbre', 'JurisWoo', 'Contrôle'],
        ['Reçu droits d’immatriculation RC', 'JurisWoo', 'Contrôle'],
        ['Déclaration du bénéficiaire effectif', 'JurisWoo', 'Préparation'],
        ['Agrément / autorisation', 'Client', 'Si activité réglementée'],
      ],
    },
    // New 5th Algeria form (loi n°22-23 du 18 décembre 2022) — simplified
    // individual regime, no share capital, no notarized statutes, no
    // beneficial-owner declaration (sole trader, no associate structure to
    // disclose). Registers with ANAE instead of CNRC.
    AE: {
      label: 'AE',
      steps: ['Projet', 'Forme juridique', 'Identité & activité', 'Domiciliation', 'Documents', 'Dossier ANAE', 'Paiement', 'Finalisation'],
      docs: [
        ['Pièce d’identité de l’entrepreneur', 'Client', 'À fournir'],
        ['Justificatif de domiciliation', 'Client', 'À fournir'],
        ['Déclaration d’activité ANAE', 'JurisWoo', 'Préparation'],
        ['Agrément / autorisation', 'Client', 'Si activité réglementée'],
      ],
    },
  },
};

// Same order the mockup's own `forms=[...]` arrays use per country (step 2
// legal-form picker) — France excludes EI's "already covered" siblings,
// Algeria has no SASU/SAS/EI equivalent at all.
export const LEGAL_FORMS_BY_COUNTRY: Record<IncorporationCountry, LegalForm[]> = {
  France: ['SASU', 'SAS', 'EURL', 'SARL', 'EI'],
  Algérie: ['EURL', 'SARL', 'SNC', 'SPA', 'AE'],
};

// Mirrors the mockup's own `desc` lookup in `choiceHtml()` — short
// one-liner per legal form shown on its picker card. Deliberately kept
// generic/non-numeric here since this map is shared between France and
// Algeria for EURL/SARL (same LegalForm code, different country-specific
// capital rules) — putting Algeria's corrected DA figures here would wrongly
// leak onto France's cards too. The real corrected figures (capital,
// associate/shareholder counts, board size) live in ALGERIA_LEGAL_FACTS
// below instead, which is only ever rendered for country === 'Algérie'.
export const LEGAL_FORM_DESCRIPTIONS: Record<LegalForm, string> = {
  SASU: 'Un associé unique, structure souple.',
  SAS: 'Plusieurs associés, fonctionnement flexible.',
  EURL: 'Entreprise unipersonnelle à responsabilité limitée.',
  SARL: 'Structure encadrée pour plusieurs associés.',
  EI: 'Entreprise individuelle.',
  SNC: 'Société de personnes avec au moins deux associés.',
  SPA: 'Société par actions.',
  AE: 'Auto-entrepreneur — régime simplifié, sans capital social.',
};

// ─── Algeria legal-fact corrections (client-confirmed final version) ────
// Capital minimums, associate/shareholder counts, and board size — Algeria
// only, never shown for France. AE has none of France's fiscal note (its
// turnover cap / IFU rate need separate verification against current
// ANAE/DGI rules, per the client's own caveat — deliberately not stated as
// fact anywhere in this app).
export const ALGERIA_LEGAL_FACTS: Partial<Record<LegalForm, string>> = {
  EURL: 'Associé unique. Capital minimum légal : 100 000 DA (référence Ministère du Commerce).',
  SARL: '2 à 50 associés. Aucun capital minimum légal — librement fixé dans les statuts. Un ou plusieurs gérants. Base légale : loi n°15-20.',
  SNC: 'Minimum 2 associés. Aucun capital minimum légal. Responsabilité solidaire et indéfinie de tous les associés.',
  SPA: 'Minimum 7 actionnaires. Capital minimum : 1 000 000 DA (sans appel public à l’épargne) ou 5 000 000 DA (avec appel public à l’épargne). Conseil d’administration : 3 à 12 membres.',
  AE: 'Aucun capital social. Régime régi par la loi n°22-23 du 18 décembre 2022. Le plafond de chiffre d’affaires et le taux de l’IFU doivent être vérifiés auprès de l’ANAE/DGI au moment de la demande.',
};

export function translateAlgeriaLegalFact(form: string, t: TFunction): string | null {
  const fallback = ALGERIA_LEGAL_FACTS[form as LegalForm];
  if (!fallback) return null;
  return t(`incorporation.notes.algeriaLegalFacts.${form}`, { defaultValue: fallback });
}

// IBS/TVA overview shown on every Algeria form's new "Formalités fiscales"
// step except AE (its turnover cap / IFU rate need separate verification,
// see ALGERIA_LEGAL_FACTS.AE above — no fiscal step exists for AE at all).
const FISCAL_RATES_FALLBACK =
  'IBS : 19 % (production de biens) / 23 % (BTPH, tourisme) / 26 % (autres activités). TVA : 19 % (taux normal) / 9 % (taux réduit) selon la nature de l’opération.';

export function translateFiscalRatesNote(t: TFunction): string {
  return t('incorporation.notes.fiscalRates', { defaultValue: FISCAL_RATES_FALLBACK });
}

export function getWorkflow(country: IncorporationCountry, legalForm: string | null | undefined): IncorporationWorkflow | null {
  if (!legalForm) return null;
  return FORM_WORKFLOWS[country]?.[legalForm as LegalForm] ?? null;
}

export function getSteps(country: IncorporationCountry, legalForm: string | null | undefined): string[] {
  return getWorkflow(country, legalForm)?.steps ?? [];
}

// ─── i18n for the transcribed FORM_WORKFLOWS content ───────────────────
// Step names, document names/status text, legal-form descriptions, and
// country names are all literal French strings transcribed from the
// source mockup — same class of bug as the wizard step labels and
// document catalog before it (never wired through t()). Rather than
// restructuring FORM_WORKFLOWS itself (which needs the exact French
// strings for step-content dispatch via classifyStep/docCategory), each
// helper below looks up a translation keyed by the literal French string,
// falling back to that string itself if no translation exists — same
// safe-fallback pattern as wizard.countries/wizard.clauses. Legal form
// CODES (SASU, SARL, EURL, etc.) are deliberately NOT translated here —
// they're official French/Algerian legal-entity-type designations, not
// descriptive text (no more translatable than "LLC" or "Inc").
export function translateCountryName(country: IncorporationCountry, t: TFunction): string {
  return t(`incorporation.countries.${country}`, { defaultValue: country });
}

export function translateStepName(name: string, t: TFunction): string {
  return t(`incorporation.stepNames.${name}`, { defaultValue: name });
}

export function translateDocName(name: string, t: TFunction): string {
  return t(`incorporation.docNames.${name}`, { defaultValue: name });
}

export function translateDocStatusText(text: string, t: TFunction): string {
  return t(`incorporation.docStatusText.${text}`, { defaultValue: text });
}

export function translateLegalFormDescription(form: string, t: TFunction): string {
  const fallback = LEGAL_FORM_DESCRIPTIONS[form as LegalForm] ?? '';
  return t(`incorporation.legalFormDescriptions.${form}`, { defaultValue: fallback });
}

// ─── Document checklist status categorization ──────────────────────────
// Exact transcription of the mockup's `docCategory()` — driven by
// providedBy + whether the raw status text contains "Préparation" or
// "Obtention" (substring match, not the raw text itself), NOT a clean
// enum on the data. See AUDIT_12.md §2.2. `.clt-status--incorp-*` (added
// in juriswoo.css) extends the existing status-pill family with these 4
// keys, plus a 5th ("uploaded") applied once the client has actually
// uploaded the file — same shape as the mockup's `doc-uploaded` state.

export type IncorporationDocStatusKey = 'client' | 'created' | 'obtained' | 'included';

export function docCategory(doc: IncorporationDocTuple): { key: IncorporationDocStatusKey; labelKey: string } {
  const providedBy = doc[1] || '';
  const statusText = doc[2] || '';
  if (providedBy === 'Client') return { key: 'client', labelKey: 'incorporation.docStatus.client' };
  if (statusText.includes('Préparation')) return { key: 'created', labelKey: 'incorporation.docStatus.created' };
  if (statusText.includes('Obtention')) return { key: 'obtained', labelKey: 'incorporation.docStatus.obtained' };
  return { key: 'included', labelKey: 'incorporation.docStatus.included' };
}

// ─── Step-content classification ───────────────────────────────────────
// Cleaner equivalent of the mockup's step-name if/else chain in render() —
// classifies a step by name into which generic content block it needs.
// Kept name-driven (not index-driven) for the same reason the mockup does
// it this way: several different per-form step arrays reuse the same step
// name (e.g. every "Documents" step across every form/country renders
// identically), so matching by name is what makes one shared component
// work across all 9 workflows without a step-by-step special case per form.

export type StepKind =
  | 'project'
  | 'legalForm'
  | 'companyName'
  | 'seatLocal'
  | 'directors'
  | 'capital'
  | 'statutes'
  | 'announcement'
  | 'documents'
  | 'domiciliation'
  | 'identityActivity'
  | 'registryOffice'
  | 'fiscalFormalities'
  | 'mandate'
  | 'formule'
  | 'payment'
  | 'finalization'
  | 'generic';

const DIRECTOR_STEP_NAMES = new Set([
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
  if (stepName === 'Forme juridique') return 'legalForm';
  if (stepName === 'Dénomination & siège' || stepName === 'Dénomination') return 'companyName';
  if (stepName === 'Siège & local') return 'seatLocal';
  if (DIRECTOR_STEP_NAMES.has(stepName)) return 'directors';
  if (stepName === 'Capital' || stepName === 'Capital & apports') return 'capital';
  if (stepName === 'Statuts' || stepName === 'Statuts & notaire') return 'statutes';
  if (stepName === 'Annonce légale' || stepName === 'Publication') return 'announcement';
  if (stepName === 'Documents') return 'documents';
  if (stepName === 'Domiciliation') return 'domiciliation';
  if (stepName === 'Identité & activité' || stepName === 'Activité réglementée') return 'identityActivity';
  if (stepName === 'Guichet unique' || stepName === 'Dossier CNRC' || stepName === 'Dossier ANAE' || stepName === 'Dépôt') return 'registryOffice';
  if (stepName === 'Formalités fiscales') return 'fiscalFormalities';
  if (stepName === 'Mandat JurisWoo') return 'mandate';
  if (stepName === 'Formule' || stepName === 'Pack Algérie') return 'formule';
  if (stepName === 'Paiement') return 'payment';
  if (stepName === 'Finalisation') return 'finalization';
  return 'generic';
}

// ─── Pricing ────────────────────────────────────────────────────────────
// France: 3 flat tiers, no per-form price variation (AUDIT_12 §2.3).
// Algeria: single flat pack, no tier choice. Stripe Price/Product ids
// supplied directly by the client (Slack) for this phase — real one-time
// Prices, not placeholders.
export type FrancePlanKey = '79' | '149' | '229';

export interface IncorporationPlanOption {
  key: string;
  priceCents: number;
  stripePriceId: string;
  stripeProductId: string;
}

// No tier is marked "featured" here — deliberate choice, flagged in the
// phase report: the mockup's own Formule step doesn't mark one either
// (unlike the app's real PricingSection, which always highlights one).
// Recommending "Accompagné" as featured would be inventing a business
// decision (which tier JurisWoo actually wants to upsell) that was never
// stated for this specific service — left unmarked rather than guessed.
// 2026-09-02 fix: the original 4 Price ids (see git history) were created
// as recurring/subscription prices in Stripe by mistake — Stripe rejects
// a recurring price under `mode: 'payment'` (confirmed live: "You
// specified `payment` mode but passed a recurring price"). Replaced with
// new one-time Prices at the same amounts.
export const FRANCE_PLANS: Record<FrancePlanKey, IncorporationPlanOption> = {
  '79': { key: '79', priceCents: 7900, stripePriceId: 'price_1UBCuYR9zg2xXfrLKB4SOhBe', stripeProductId: 'prod_VBa4CednTpTEjO' },
  '149': { key: '149', priceCents: 14900, stripePriceId: 'price_1UBCwCR9zg2xXfrLT8agHSYO', stripeProductId: 'prod_VBa6PkMC7CEC8w' },
  '229': { key: '229', priceCents: 22900, stripePriceId: 'price_1UBCxIR9zg2xXfrLUHjLcVks', stripeProductId: 'prod_VBa7lq7DVhGWOx' },
};

export const ALGERIA_PACK: IncorporationPlanOption = {
  key: 'algeria_pack',
  priceCents: 249000,
  stripePriceId: 'price_1UBCyLR9zg2xXfrL38FQsEH6',
  stripeProductId: 'prod_VBa8oHdWpLyG95',
};

export function planOptionFor(country: IncorporationCountry, plan: string | null | undefined): IncorporationPlanOption | null {
  if (country === 'Algérie') return ALGERIA_PACK;
  if (!plan) return null;
  return FRANCE_PLANS[plan as FrancePlanKey] ?? null;
}
