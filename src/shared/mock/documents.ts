// TODO: replace with GET /api/document-requests
// Single source of truth for document data across admin, lawyer, and client
// portals — previously this was three disconnected mock arrays with mismatched
// status vocabularies (see AUDIT.md §3). Do not fork a second copy.

import type { JurisDocument } from '../types/document';

// Dates below are computed relative to "now" (not hardcoded absolute dates)
// so demo/analytics widgets that look at recency (e.g. "finished this week"
// on the lawyer dashboard) stay meaningful no matter when this is run,
// instead of drifting stale as real time passes.
function daysAgo(days: number, hour = 10, minute = 0): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(hour, minute, 0, 0);
  return d.toISOString();
}

const MONTHS_FR = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
];
const MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function frDateLong(iso: string): string {
  const d = new Date(iso);
  return `${d.getUTCDate()} ${MONTHS_FR[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function enDateLong(iso: string): string {
  const d = new Date(iso);
  return `${d.getUTCDate()} ${MONTHS_EN[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

// req_001
const req001CreatedAt = daysAgo(6, 14, 32);
const req001InReviewAt = daysAgo(6, 16, 0);
const req001ApprovedAt = daysAgo(5, 14, 0);
// req_002
const req002CreatedAt = daysAgo(4, 10, 15);
const req002InReviewAt = daysAgo(4, 11, 0);
// req_003
const req003CreatedAt = daysAgo(9, 9, 0);
const req003InReviewAt = daysAgo(9, 10, 0);
const req003ApprovedAt = daysAgo(9, 16, 30);
const req003DeliveredAt = daysAgo(9, 16, 35);
// req_004
const req004CreatedAt = daysAgo(10, 11, 20);
const req004RejectedAt = daysAgo(10, 14, 0);
// req_005
const req005CreatedAt = daysAgo(7, 8, 45);
const req005InReviewAt = daysAgo(7, 9, 30);
const req005EscalatedAt = daysAgo(7, 15, 0);
// req_006
const req006CreatedAt = daysAgo(2, 8, 10);
// req_007
const req007CreatedAt = daysAgo(11, 10, 0);
const req007InReviewAt = daysAgo(11, 12, 0);
const req007EscalatedAt = daysAgo(11, 17, 0);
// req_008
const req008CreatedAt = daysAgo(5, 9, 0);
const req008InReviewAt = daysAgo(5, 11, 0);
const req008ApprovedAt = daysAgo(4, 10, 0);
// req_009
const req009CreatedAt = daysAgo(15, 11, 0);
const req009RejectedAt = daysAgo(15, 15, 0);
// req_010
const req010CreatedAt = daysAgo(1, 9, 0);

export const mockDocuments: JurisDocument[] = [
  {
    id: 'req_001',
    status: 'approved',
    document_type: 'Partnership agreement',
    language: 'French',
    jurisdiction: 'France',
    created_at: req001CreatedAt,
    client: {
      id: 'usr_101',
      name: 'Sophie Martin',
      email: 'sophie@alphacorp.fr',
      plan: 'Business',
      docs_used_standard: 3,
      docs_quota_standard: 6,
      docs_used_premium: 1,
      docs_quota_premium: 2,
    },
    parties: {
      party_a: 'Alpha SAS',
      party_a_country: 'France',
      party_b: 'Beta Trading LLC',
      party_b_country: 'Morocco',
    },
    terms: {
      effective_date: '2026-09-01',
      duration: '12 months',
      amount: 'EUR 12,000',
      payment_terms: '30 days',
    },
    clauses: ['Confidentiality', 'Termination', 'GDPR'],
    business_context: 'B2B revenue-sharing partnership between France and Morocco.',
    objective: 'Formaliser un partenariat commercial durable avec un partage clair des revenus.',
    notes: 'Needs GDPR clause adapted for Moroccan data transfer rules.',
    review_type: 'included',
    generated_draft: `ACCORD DE PARTENARIAT

Entre :
- Alpha SAS (France)
- Beta Trading LLC (Maroc)

Date d'entrée en vigueur : 1er septembre 2026
Durée : 12 mois
Montant : EUR 12 000
Conditions de paiement : 30 jours

PRÉAMBULE

Alpha SAS, société par actions simplifiée immatriculée au registre du commerce de Paris, et Beta Trading LLC, société de droit marocain immatriculée à Casablanca, souhaitent établir un partenariat commercial fondé sur un partage des revenus pour le développement d'activités commerciales communes entre la France et le Maroc.

Les parties conviennent de ce qui suit :

[ARTICLE 1 — OBJET DU PARTENARIAT]
Le présent accord a pour objet de définir les conditions dans lesquelles les parties s'engagent à collaborer pour la distribution et le développement commercial des produits et services d'Alpha SAS sur le territoire marocain, ainsi que la promotion des activités de Beta Trading LLC sur le marché européen. Chaque partie s'engage à apporter ses compétences, son réseau commercial et ses ressources dans le cadre strictement défini au présent contrat.

[ARTICLE 2 — OBLIGATIONS DES PARTIES]
Alpha SAS s'engage à :
- Fournir à Beta Trading LLC les produits et services faisant l'objet du partenariat selon les conditions tarifaires convenues en annexe.
- Assurer la formation et le support technique nécessaires à la bonne exécution des activités communes.
- Verser à Beta Trading LLC la part de revenus définie selon les modalités de l'Article 4 du présent accord.
- Garantir la conformité de ses produits et services aux normes françaises et européennes applicables.

Beta Trading LLC s'engage à :
- Promouvoir et distribuer activement les produits et services d'Alpha SAS sur le marché marocain et dans les territoires convenus.
- Respecter les standards de qualité, de présentation et de communication définis par Alpha SAS.
- Rendre compte mensuellement des activités réalisées, des ventes effectuées et des revenus générés.
- Maintenir une structure commerciale et juridique conforme au droit marocain.

[ARTICLE 3 — CONFIDENTIALITÉ]
Les parties s'engagent à tenir strictement confidentiels tous les documents, données, informations commerciales, techniques ou financières échangés dans le cadre du présent accord. Cette obligation de confidentialité s'applique pendant toute la durée du contrat et pendant une période de 3 (trois) ans après sa cessation, quelle qu'en soit la cause.

Chaque partie s'engage à ne divulguer les informations confidentielles qu'aux seuls membres de son personnel ou prestataires ayant besoin d'en connaître pour l'exécution du présent accord, et à les soumettre à des obligations de confidentialité équivalentes.

[ARTICLE 4 — PARTAGE DES REVENUS]
Les revenus nets générés par les activités communes feront l'objet d'une répartition comme suit :
- 60 % pour Alpha SAS, en sa qualité de fournisseur des produits et services.
- 40 % pour Beta Trading LLC, en sa qualité de partenaire commercial et distributeur exclusif.

Le calcul et le versement des parts de revenus seront effectués mensuellement, sur la base des ventes effectivement encaissées, dans un délai de 30 jours suivant la clôture de chaque mois calendaire. Tout litige relatif au calcul des revenus sera soumis à un expert-comptable indépendant désigné d'un commun accord.

[ARTICLE 5 — PROTECTION DES DONNÉES (RGPD ET LOI 09-08)]
Dans le cadre de ce partenariat, les parties seront amenées à échanger des données à caractère personnel de leurs clients, prospects et collaborateurs. Les parties s'engagent, conformément au Règlement Général sur la Protection des Données (RGPD — UE 2016/679) et à la loi marocaine 09-08 relative à la protection des personnes physiques à l'égard du traitement des données à caractère personnel, à :

- Ne traiter les données personnelles qu'aux seules fins strictement nécessaires à l'exécution du partenariat.
- Mettre en place des mesures techniques et organisationnelles appropriées pour assurer la sécurité, l'intégrité et la confidentialité des données traitées.
- S'agissant des transferts de données entre la France et le Maroc, les parties veilleront à s'appuyer sur des garanties appropriées, notamment des clauses contractuelles types approuvées par la Commission Nationale de contrôle de la protection des Données à caractère Personnel (CNDP) marocaine.
- Permettre aux personnes concernées d'exercer leurs droits d'accès, de rectification et de suppression conformément aux législations applicables.

[ARTICLE 6 — RÉSILIATION]
Chaque partie peut résilier le présent accord à l'issue d'un préavis écrit de 30 (trente) jours notifié par lettre recommandée avec accusé de réception.

En cas de manquement grave par l'une des parties à ses obligations essentielles, l'autre partie pourra résilier l'accord de plein droit avec effet immédiat, après mise en demeure restée infructueuse pendant 15 jours. Sont notamment constitutifs d'un manquement grave : le non-respect de l'obligation de confidentialité, le défaut de paiement répété, ou tout acte portant atteinte à la réputation ou aux intérêts de l'autre partie.

La résiliation, quelle qu'en soit la cause, ne portera pas atteinte aux droits et obligations nés antérieurement à sa date de prise d'effet.

[ARTICLE 7 — DROIT APPLICABLE ET JURIDICTION COMPÉTENTE]
Le présent accord est soumis au droit français. Tout litige relatif à son interprétation, sa validité ou son exécution sera soumis à la compétence exclusive des tribunaux de Paris, sous réserve des dispositions de la convention judiciaire franco-marocaine du 5 octobre 1957 et des instruments de droit international privé applicables.

[ARTICLE 8 — DISPOSITIONS GÉNÉRALES]
Le présent accord constitue l'intégralité de l'accord entre les parties sur son objet et remplace tout accord, arrangement ou négociation antérieur portant sur le même objet. Toute modification ou tout avenant doit faire l'objet d'un écrit signé par les représentants dûment habilités des deux parties.

Si l'une quelconque des clauses du présent accord était déclarée nulle ou inapplicable, les autres clauses demeureront pleinement en vigueur et les parties s'efforceront de bonne foi de remplacer la clause invalide par une stipulation ayant un effet économique équivalent.

Le présent accord a été établi en deux exemplaires originaux, un pour chaque partie.

Pour Alpha SAS (France)                        Pour Beta Trading LLC (Maroc)

_______________________________                _______________________________
Représentant autorisé                          Représentant autorisé

Date : ___________________                     Date : ___________________

Document examiné et approuvé par JurisWoo Legal Services.
Révisé par : Mehdi Ouahbi, LLM — ${frDateLong(req001ApprovedAt)}`,
    assigned_to: 'law_002',
    review_notes: 'Approuvé. Clause GDPR adaptée pour le transfert franco-marocain conformément à la loi 09-08.',
    reviewed_at: req001ApprovedAt,
    delivered_at: null,
    status_history: [
      { status: 'pending_review', by: 'Sophie Martin', by_role: 'system', at: req001CreatedAt, note: 'Submitted via wizard' },
      { status: 'in_review', by: 'Admin', by_role: 'admin', at: req001InReviewAt, note: 'Assigned to Mehdi Ouahbi' },
      { status: 'approved', by: 'Mehdi Ouahbi', by_role: 'lawyer', at: req001ApprovedAt, note: 'Approuvé. Clause GDPR adaptée pour le transfert franco-marocain.' },
    ],
  },
  {
    id: 'req_002',
    status: 'in_review',
    document_type: 'NDA / Confidentiality',
    language: 'English',
    jurisdiction: 'United Kingdom',
    created_at: req002CreatedAt,
    client: {
      id: 'usr_102',
      name: 'James Liu',
      email: 'james@growthco.io',
      plan: 'Premium',
      docs_used_standard: 7,
      docs_quota_standard: 12,
      docs_used_premium: 5,
      docs_quota_premium: 8,
    },
    parties: {
      party_a: 'GrowthCo Ltd',
      party_a_country: 'United Kingdom',
      party_b: 'Venture Capital Partners',
      party_b_country: 'United States',
    },
    terms: {
      effective_date: '2026-08-15',
      duration: '24 months',
      amount: null,
      payment_terms: null,
    },
    clauses: ['Confidentiality', 'IP', 'Non-compete'],
    business_context: 'Pre-investment NDA for Series A discussions.',
    objective: 'Protect confidential financials and product roadmap ahead of Series A talks.',
    notes: '',
    review_type: 'extra_requested',
    generated_draft: `NON-DISCLOSURE AGREEMENT

Between:
- GrowthCo Ltd (United Kingdom)
- Venture Capital Partners (United States)

Effective date: 15 August 2026
Duration: 24 months

[ARTICLE 1 — CONFIDENTIAL INFORMATION]
[PLACEHOLDER: Full NDA draft — in review by Claire Fontaine]

[ARTICLE 2 — INTELLECTUAL PROPERTY]
[PLACEHOLDER: IP clause]

[ARTICLE 3 — NON-COMPETE]
[PLACEHOLDER: Non-compete clause]`,
    assigned_to: 'law_001',
    review_notes: 'Checking UK-US jurisdiction clause compatibility.',
    reviewed_at: null,
    delivered_at: null,
    status_history: [
      { status: 'pending_review', by: 'James Liu', by_role: 'system', at: req002CreatedAt, note: 'Submitted via wizard' },
      { status: 'in_review', by: 'Admin', by_role: 'admin', at: req002InReviewAt, note: 'Assigned to Claire Fontaine' },
    ],
  },
  {
    id: 'req_003',
    status: 'approved',
    document_type: 'Service agreement',
    language: 'French',
    jurisdiction: 'France',
    created_at: req003CreatedAt,
    client: {
      id: 'usr_103',
      name: 'Fatima Benali',
      email: 'f.benali@consulting.ma',
      plan: 'Essential',
      docs_used_standard: 2,
      docs_quota_standard: 2,
      docs_used_premium: 0,
      docs_quota_premium: 0,
    },
    parties: {
      party_a: 'Benali Consulting',
      party_a_country: 'Morocco',
      party_b: 'TechStart SARL',
      party_b_country: 'France',
    },
    terms: {
      effective_date: '2026-08-01',
      duration: '6 months',
      amount: 'EUR 4,800',
      payment_terms: '15 days',
    },
    clauses: ['Confidentiality', 'Termination'],
    business_context: 'IT consulting services contract.',
    objective: 'Sécuriser une mission de conseil informatique ponctuelle.',
    notes: '',
    review_type: 'included',
    generated_draft: `CONTRAT DE PRESTATION DE SERVICES\n\nEntre :\n- Benali Consulting (Maroc)\n- TechStart SARL (France)\n\n[Contrat complet — approuvé et livré]`,
    assigned_to: 'law_002',
    review_notes: 'Approved. Minor formatting adjustments made to termination clause.',
    reviewed_at: req003ApprovedAt,
    delivered_at: req003DeliveredAt,
    status_history: [
      { status: 'pending_review', by: 'Fatima Benali', by_role: 'system', at: req003CreatedAt, note: 'Submitted via wizard' },
      { status: 'in_review', by: 'Admin', by_role: 'admin', at: req003InReviewAt, note: 'Assigned to Mehdi Ouahbi' },
      { status: 'approved', by: 'Mehdi Ouahbi', by_role: 'lawyer', at: req003ApprovedAt, note: 'Minor formatting adjustments made to termination clause.' },
    ],
  },
  {
    id: 'req_004',
    status: 'rejected',
    document_type: 'Terms & Conditions',
    language: 'English',
    jurisdiction: 'UAE',
    created_at: req004CreatedAt,
    client: {
      id: 'usr_104',
      name: 'Omar Khalid',
      email: 'omar@dubaifin.ae',
      plan: 'Business',
      docs_used_standard: 5,
      docs_quota_standard: 6,
      docs_used_premium: 2,
      docs_quota_premium: 2,
    },
    parties: {
      party_a: 'Dubai Finance Co',
      party_a_country: 'UAE',
      party_b: null,
      party_b_country: null,
    },
    terms: {
      effective_date: '2026-08-10',
      duration: null,
      amount: null,
      payment_terms: null,
    },
    clauses: ['Liability', 'Dispute resolution'],
    business_context: 'T&Cs for a financial services platform.',
    objective: 'Publish compliant terms and conditions for a fintech platform launch.',
    notes: 'Includes regulated financial services — outside scope.',
    review_type: 'included',
    generated_draft: '',
    assigned_to: null,
    review_notes:
      'Rejected: financial services T&Cs fall under UAE DFSA regulation and require a licensed legal advisor. User notified and referred to a qualified partner.',
    reviewed_at: req004RejectedAt,
    delivered_at: null,
    status_history: [
      { status: 'pending_review', by: 'Omar Khalid', by_role: 'system', at: req004CreatedAt, note: 'Submitted via wizard' },
      { status: 'rejected', by: 'Admin', by_role: 'admin', at: req004RejectedAt, note: 'Outside scope — DFSA-regulated financial services.' },
    ],
  },
  {
    id: 'req_005',
    status: 'escalated',
    document_type: 'Distribution agreement',
    language: 'French',
    jurisdiction: 'Algeria',
    created_at: req005CreatedAt,
    client: {
      id: 'usr_105',
      name: 'Karim Meziane',
      email: 'karim@algerdist.dz',
      plan: 'Premium',
      docs_used_standard: 4,
      docs_quota_standard: 12,
      docs_used_premium: 2,
      docs_quota_premium: 8,
    },
    parties: {
      party_a: 'AlgerDist SARL',
      party_a_country: 'Algeria',
      party_b: 'FranceProd SAS',
      party_b_country: 'France',
    },
    terms: {
      effective_date: '2026-09-15',
      duration: '24 months',
      amount: 'EUR 85,000',
      payment_terms: '60 days',
    },
    clauses: ['Exclusivity', 'Termination', 'GDPR', 'Confidentiality'],
    business_context: 'Exclusive distribution of French manufactured goods in Algeria.',
    objective: 'Sécuriser une entrée exclusive sur le marché algérien avec une zone protégée.',
    notes: 'High value. Complex Algeria commercial law + exclusivity zone.',
    review_type: 'extra_requested',
    generated_draft: `CONTRAT DE DISTRIBUTION EXCLUSIVE\n\nEntre :\n- AlgerDist SARL (Algérie)\n- FranceProd SAS (France)\n\n[Brouillon — escaladé pour révision partenaire spécialisé\nAlgérie/France]`,
    assigned_to: 'law_003',
    review_notes:
      'Escalated to Algeria-France specialist. Requires local law verification for exclusivity zone and high-value cross-border contract.',
    reviewed_at: null,
    delivered_at: null,
    status_history: [
      { status: 'pending_review', by: 'Karim Meziane', by_role: 'system', at: req005CreatedAt, note: 'Submitted via wizard' },
      { status: 'in_review', by: 'Admin', by_role: 'admin', at: req005InReviewAt, note: 'Assigned to Isabelle Arnaud' },
      { status: 'escalated', by: 'Isabelle Arnaud', by_role: 'lawyer', at: req005EscalatedAt, note: 'Requires local law verification for exclusivity zone.' },
    ],
  },
  {
    id: 'req_006',
    status: 'pending_review',
    document_type: 'Freelance agreement',
    language: 'French',
    jurisdiction: 'France',
    created_at: req006CreatedAt,
    client: {
      id: 'usr_101',
      name: 'Sophie Martin',
      email: 'sophie@alphacorp.fr',
      plan: 'Business',
      docs_used_standard: 3,
      docs_quota_standard: 6,
      docs_used_premium: 1,
      docs_quota_premium: 2,
    },
    parties: {
      party_a: 'Alpha SAS',
      party_a_country: 'France',
      party_b: 'Marie Leclerc',
      party_b_country: 'France',
    },
    terms: {
      effective_date: '2026-08-20',
      duration: '3 months',
      amount: 'EUR 2,400',
      payment_terms: '30 days',
    },
    clauses: ['Confidentiality', 'Termination'],
    business_context: 'Freelance graphic design services for a marketing campaign.',
    objective: 'Encadrer une mission ponctuelle de design freelance avec cession de droits.',
    notes: '',
    review_type: 'included',
    generated_draft: `CONTRAT DE PRESTATION FREELANCE

Entre :
- Alpha SAS (France) — Donneur d'ordre
- Marie Leclerc (France) — Prestataire indépendante

Date d'entrée en vigueur : 20 août 2026
Durée : 3 mois
Montant : EUR 2 400
Conditions de paiement : 30 jours

PRÉAMBULE

Alpha SAS souhaite faire appel aux services de Marie Leclerc, designer graphique indépendante, pour la réalisation de prestations créatives dans le cadre d'une campagne marketing. Les parties conviennent des conditions suivantes :

[ARTICLE 1 — OBJET DE LA MISSION]
Marie Leclerc s'engage à réaliser pour le compte d'Alpha SAS des prestations de design graphique comprenant la conception de visuels, la création de supports de communication imprimés et numériques, et la production de maquettes conformes au cahier des charges remis par Alpha SAS. Le détail des livrables attendus est précisé en annexe au présent contrat.

[ARTICLE 2 — DURÉE ET CALENDRIER]
La mission débutera le 20 août 2026 pour une durée de 3 (trois) mois, soit jusqu'au 20 novembre 2026. Un planning détaillé des livrables intermédiaires et finaux sera établi conjointement dans les 5 jours ouvrés suivant la signature du présent contrat. Tout dépassement de délai dû à un retard d'Alpha SAS dans la fourniture des éléments nécessaires fera l'objet d'un avenant.

[ARTICLE 3 — RÉMUNÉRATION ET MODALITÉS DE PAIEMENT]
La rémunération totale de la mission est fixée à EUR 2 400 (deux mille quatre cents euros) hors taxes, selon les modalités suivantes :
- 30 % à la signature, soit EUR 720, sur présentation de la première facture.
- 40 % à mi-parcours, après validation des livrables intermédiaires, soit EUR 960.
- 30 % à la livraison finale et validation des livrables, soit EUR 720.

Le paiement sera effectué par virement bancaire dans un délai de 30 jours suivant la réception de chaque facture conforme. En cas de retard de paiement, des intérêts de retard seront appliqués au taux légal en vigueur majoré de 5 points.

[ARTICLE 4 — CONFIDENTIALITÉ]
Marie Leclerc s'engage à garder strictement confidentielles toutes les informations, documents, données stratégiques et éléments de communication auxquels elle aura accès dans le cadre de sa mission. Cette obligation de confidentialité s'applique pendant toute la durée du contrat et pendant 2 (deux) ans après son terme, quelle qu'en soit la cause. Elle s'abstient notamment de divulguer à tout tiers les orientations stratégiques, les données clients ou les éléments visuels non encore publiés d'Alpha SAS.

[ARTICLE 5 — CESSION DE DROITS DE PROPRIÉTÉ INTELLECTUELLE]
L'ensemble des créations originales réalisées par Marie Leclerc dans le cadre de cette mission sont cédées à Alpha SAS à titre exclusif, pour le monde entier et pour toute la durée légale de protection des droits d'auteur, dès leur livraison et règlement intégral de la facture correspondante.

Cette cession inclut tous les droits patrimoniaux d'exploitation : droit de reproduction, droit de représentation, droit d'adaptation, droit de traduction et droit de distribution, sur tous supports connus ou à venir, pour toute utilisation commerciale ou non commerciale.

Marie Leclerc garantit à Alpha SAS la jouissance paisible des droits cédés et certifie que les créations livrées ne portent pas atteinte aux droits de tiers.

[ARTICLE 6 — RÉSILIATION]
En cas de manquement grave par l'une des parties à ses obligations essentielles, l'autre partie pourra résilier le contrat de plein droit après mise en demeure par lettre recommandée avec accusé de réception restée infructueuse pendant 8 jours ouvrés.

Alpha SAS se réserve la faculté de résilier le contrat à tout moment, sans motif, moyennant un préavis de 15 jours et le règlement des prestations réalisées jusqu'à la date de résiliation effective.

[ARTICLE 7 — DROIT APPLICABLE]
Le présent contrat est soumis au droit français. Tout litige relatif à son interprétation ou son exécution sera soumis au Tribunal compétent du ressort du siège social d'Alpha SAS.

Ce document a été préparé à partir des informations fournies par l'utilisateur et est soumis à la vérification de l'équipe juridique JurisWoo avant livraison.`,
    assigned_to: null,
    review_notes: '',
    reviewed_at: null,
    delivered_at: null,
    status_history: [
      { status: 'pending_review', by: 'Sophie Martin', by_role: 'system', at: req006CreatedAt, note: 'Submitted via wizard' },
    ],
  },
  {
    id: 'req_007',
    status: 'escalated',
    document_type: 'Distribution agreement',
    language: 'French',
    jurisdiction: 'Algeria',
    created_at: req007CreatedAt,
    client: {
      id: 'usr_101',
      name: 'Sophie Martin',
      email: 'sophie@alphacorp.fr',
      plan: 'Business',
      docs_used_standard: 3,
      docs_quota_standard: 6,
      docs_used_premium: 1,
      docs_quota_premium: 2,
    },
    parties: {
      party_a: 'Alpha SAS',
      party_a_country: 'France',
      party_b: 'AlgerDist SARL',
      party_b_country: 'Algeria',
    },
    terms: {
      effective_date: '2026-09-01',
      duration: '12 months',
      amount: 'EUR 40,000',
      payment_terms: '45 days',
    },
    clauses: ['Exclusivity', 'GDPR'],
    business_context: 'Distribution partnership entering the Algerian market.',
    objective: 'Formaliser un accord de distribution durable pour une entrée de marché.',
    notes: '',
    review_type: 'included',
    generated_draft: `CONTRAT DE DISTRIBUTION EXCLUSIVE

Entre :
- Alpha SAS (France) — Fournisseur
- AlgerDist SARL (Algérie) — Distributeur exclusif

Date d'entrée en vigueur : 1er septembre 2026
Durée : 12 mois
Montant : EUR 40 000
Conditions de paiement : 45 jours

PRÉAMBULE

Alpha SAS, producteur et exportateur de produits français, et AlgerDist SARL, société de distribution implantée en Algérie, souhaitent formaliser un accord de distribution exclusive permettant à AlgerDist SARL de commercialiser les produits d'Alpha SAS sur le territoire algérien.

[ARTICLE 1 — OBJET]
Le présent contrat a pour objet de définir les conditions dans lesquelles AlgerDist SARL est autorisée, à titre exclusif, à importer, commercialiser et distribuer les produits d'Alpha SAS référencés en annexe sur l'ensemble du territoire de la République Algérienne Démocratique et Populaire.

[ARTICLE 2 — EXCLUSIVITÉ TERRITORIALE]
Alpha SAS accorde à AlgerDist SARL un droit de distribution exclusif sur le territoire algérien pour les produits définis en annexe, pendant toute la durée du présent contrat. En vertu de cette exclusivité, Alpha SAS s'engage à ne pas livrer directement ou indirectement d'autres distributeurs sur ce territoire sans l'accord préalable écrit d'AlgerDist SARL.

En contrepartie de cette exclusivité, AlgerDist SARL s'engage à ne pas distribuer, promouvoir ou commercialiser de produits directement concurrents et substituables à ceux d'Alpha SAS, sans autorisation écrite préalable de cette dernière.

[ARTICLE 3 — OBLIGATIONS DU DISTRIBUTEUR]
AlgerDist SARL s'engage à :
- Promouvoir activement les produits d'Alpha SAS auprès de sa clientèle professionnelle et des réseaux de distribution locaux.
- Respecter les prix conseillés, la politique commerciale et la charte de communication définies par Alpha SAS.
- Réaliser un volume minimum de commandes de EUR 40 000 sur la durée du contrat, faute de quoi Alpha SAS sera en droit de réviser les conditions d'exclusivité.
- Fournir des rapports mensuels détaillés sur les ventes réalisées, les stocks disponibles et les perspectives commerciales.
- Assurer un service après-vente conforme aux standards d'Alpha SAS.

[ARTICLE 4 — OBLIGATIONS DU FOURNISSEUR]
Alpha SAS s'engage à :
- Livrer les produits commandés dans les délais convenus, aux conditions DAP (Delivered At Place) port algérien d'entrée convenu.
- Fournir l'ensemble de la documentation technique, commerciale et réglementaire nécessaire à l'importation et à la distribution en Algérie.
- Maintenir la qualité de ses produits conformément aux normes françaises et européennes applicables.
- Soutenir commercialement AlgerDist SARL par la mise à disposition de matériaux promotionnels et par des visites terrain au moins deux fois par an.

[ARTICLE 5 — CONDITIONS FINANCIÈRES ET PAIEMENT]
Les prix applicables sont ceux figurant au tarif d'Alpha SAS en vigueur à la date de chaque commande, nets de toute remise convenue en annexe. Le paiement sera effectué par virement SWIFT en euros dans un délai de 45 jours à compter de la date de la facture. Tout retard de paiement donnera lieu à l'application d'intérêts de retard au taux de 1,5 % par mois.

[ARTICLE 6 — PROTECTION DES DONNÉES]
Les parties s'engagent à traiter les données à caractère personnel dans le strict respect du Règlement Général sur la Protection des Données (RGPD — UE 2016/679) pour les données des ressortissants de l'Union Européenne, et de la loi algérienne 18-07 du 10 juin 2018 relative à la protection des personnes physiques dans le traitement des données à caractère personnel, pour les données des ressortissants algériens. Tout transfert de données entre la France et l'Algérie sera encadré par des garanties contractuelles appropriées.

[ARTICLE 7 — RÉSILIATION]
Chaque partie peut résilier le présent contrat à l'issue d'un préavis écrit de 60 jours notifié par courrier recommandé. En cas de manquement grave aux obligations essentielles, notamment non-respect de l'exclusivité, défaut de paiement ou atteinte à l'image des marques, la résiliation pourra intervenir sans préavis après mise en demeure restée sans effet pendant 15 jours.

[ARTICLE 8 — DROIT APPLICABLE ET RÈGLEMENT DES LITIGES]
Le présent contrat est soumis au droit français. Les parties s'efforceront de régler à l'amiable tout différend relatif au contrat. À défaut, le litige sera soumis à la compétence exclusive du Tribunal de Commerce de Paris, sous réserve des dispositions de la Convention de coopération judiciaire franco-algérienne applicable.

NOTE JURIDIQUE : Ce contrat est actuellement en cours d'examen par un spécialiste du droit commercial algérien afin de vérifier sa conformité avec la réglementation locale en matière d'exclusivité commerciale et d'importation.`,
    assigned_to: 'law_003',
    review_notes: 'Escalated: needs Algeria-specific commercial law review.',
    reviewed_at: null,
    delivered_at: null,
    status_history: [
      { status: 'pending_review', by: 'Sophie Martin', by_role: 'system', at: req007CreatedAt, note: 'Submitted via wizard' },
      { status: 'in_review', by: 'Admin', by_role: 'admin', at: req007InReviewAt, note: 'Assigned to Isabelle Arnaud' },
      { status: 'escalated', by: 'Isabelle Arnaud', by_role: 'lawyer', at: req007EscalatedAt, note: 'Needs Algeria-specific commercial law review.' },
    ],
  },
  {
    id: 'req_008',
    status: 'approved',
    document_type: 'NDA / Confidentiality',
    language: 'English',
    jurisdiction: 'United Kingdom',
    created_at: req008CreatedAt,
    client: {
      id: 'usr_101',
      name: 'Sophie Martin',
      email: 'sophie@alphacorp.fr',
      plan: 'Business',
      docs_used_standard: 3,
      docs_quota_standard: 6,
      docs_used_premium: 1,
      docs_quota_premium: 2,
    },
    parties: {
      party_a: 'Alpha SAS',
      party_a_country: 'France',
      party_b: 'UK Partner Ltd',
      party_b_country: 'United Kingdom',
    },
    terms: {
      effective_date: '2026-08-10',
      duration: '12 months',
      amount: null,
      payment_terms: null,
    },
    clauses: ['Confidentiality', 'IP'],
    business_context: 'NDA ahead of a cross-border partnership discussion.',
    objective: 'Protect shared information during early cross-border partnership talks.',
    notes: '',
    review_type: 'included',
    generated_draft: `NON-DISCLOSURE AGREEMENT

Between:
- Alpha SAS (France)
- UK Partner Ltd (United Kingdom)

Effective date: 10 August 2026
Duration: 12 months

RECITALS

WHEREAS Alpha SAS, a simplified joint-stock company (société par actions simplifiée) incorporated under French law, with its registered office in Paris, France, and UK Partner Ltd, a private limited company incorporated under the laws of England and Wales, wish to explore a potential strategic commercial partnership;

AND WHEREAS, in the course of such exploratory discussions, the parties may disclose to each other certain confidential and proprietary information;

NOW THEREFORE, in consideration of the mutual covenants set forth herein, and for other good and valuable consideration, the parties agree as follows:

[ARTICLE 1 — DEFINITIONS]
1.1 "Confidential Information" means any and all technical data, trade secrets, know-how, research, product plans, products, services, customer lists, markets, software, developments, inventions, processes, designs, drawings, engineering, marketing strategies, finances, or other business information disclosed by either party (the "Disclosing Party") to the other party (the "Receiving Party"), whether disclosed directly or indirectly, in writing, orally, electronically, or by inspection of tangible objects.

1.2 "Purpose" means the mutual evaluation of a potential commercial partnership between the parties, including but not limited to co-distribution, co-development, licensing, or joint-venture arrangements.

1.3 Confidential Information does not include information that: (a) is or becomes publicly known through no act or omission of the Receiving Party; (b) was already in the Receiving Party's lawful possession prior to disclosure; (c) is independently developed by the Receiving Party without reference to the Confidential Information; or (d) is lawfully disclosed to the Receiving Party by a third party without restriction.

[ARTICLE 2 — OBLIGATIONS OF CONFIDENTIALITY]
2.1 The Receiving Party shall hold and maintain the Confidential Information in strict confidence for the sole and exclusive benefit of the Disclosing Party and solely for the Purpose.

2.2 The Receiving Party shall not, without the prior written consent of the Disclosing Party, disclose, publish, copy, use, or permit any third party to use the Confidential Information for any purpose other than the Purpose.

2.3 The Receiving Party shall restrict access to Confidential Information to those of its employees, directors, agents, or professional advisors who have a genuine need to know such information for the Purpose, and shall ensure that such persons are bound by obligations of confidentiality no less restrictive than those set out in this Agreement.

2.4 The Receiving Party shall notify the Disclosing Party promptly upon becoming aware of any actual or suspected unauthorised disclosure, loss, or misuse of the Confidential Information.

2.5 Upon termination of this Agreement or upon request by the Disclosing Party, the Receiving Party shall promptly return or securely destroy all materials containing or derived from the Confidential Information and shall certify such destruction in writing upon request.

[ARTICLE 3 — INTELLECTUAL PROPERTY]
3.1 Nothing in this Agreement shall be construed as granting any licence, right, or interest in any intellectual property rights of the Disclosing Party, whether by implication, estoppel, or otherwise. All Confidential Information shall remain the exclusive property of the Disclosing Party.

3.2 Any new intellectual property developed solely by either party in the course of evaluating the Purpose shall be owned by the party that developed it. Any intellectual property jointly developed shall be the subject of a separate written agreement.

3.3 The Receiving Party acknowledges that unauthorised use or disclosure of the Confidential Information may cause irreparable harm to the Disclosing Party for which monetary damages would be an inadequate remedy, and the Disclosing Party shall be entitled to seek equitable relief, including injunction and specific performance, in addition to all other remedies.

[ARTICLE 4 — PERMITTED DISCLOSURES]
Notwithstanding Article 2, the Receiving Party may disclose Confidential Information if and to the extent required by applicable law, court order, or regulatory authority, provided that:
- The Receiving Party gives the Disclosing Party as much prior written notice as is practicable.
- The Receiving Party uses reasonable efforts to seek confidential treatment or a protective order.
- The Receiving Party discloses only so much of the Confidential Information as is strictly required by such legal obligation.

[ARTICLE 5 — TERM AND TERMINATION]
5.1 This Agreement shall enter into force on the Effective Date and shall remain in full force and effect for a period of 12 (twelve) months, unless earlier terminated by either party upon 30 (thirty) days' written notice to the other.

5.2 Notwithstanding the expiry or termination of this Agreement, the obligations of confidentiality set out in Article 2 shall survive for a further period of 3 (three) years from the date of expiry or termination.

5.3 Termination of this Agreement shall not affect any rights or obligations that have accrued prior to the date of termination.

[ARTICLE 6 — GOVERNING LAW AND JURISDICTION]
6.1 This Agreement shall be governed by and construed in accordance with the laws of England and Wales.

6.2 Each party irrevocably submits to the exclusive jurisdiction of the courts of England and Wales in respect of any dispute or claim arising out of or in connection with this Agreement.

6.3 The parties acknowledge that, as Alpha SAS is incorporated under French law, enforcement proceedings in France may be conducted in accordance with French civil procedure and EU Regulation No 1215/2012 on jurisdiction and the recognition and enforcement of judgments in civil and commercial matters (Brussels I Recast).

[ARTICLE 7 — GENERAL PROVISIONS]
7.1 This Agreement constitutes the entire agreement between the parties with respect to its subject matter and supersedes all prior negotiations, representations, understandings, or agreements, whether oral or written, relating to such subject matter.

7.2 This Agreement may only be modified or amended by a written instrument duly signed by authorised representatives of both parties.

7.3 If any provision of this Agreement is held to be invalid, unenforceable, or illegal, the remaining provisions shall continue in full force and effect.

7.4 Neither party may assign or transfer this Agreement or any of its rights or obligations hereunder without the prior written consent of the other party.

7.5 The failure of either party to enforce any provision of this Agreement shall not constitute a waiver of that party's right to enforce such provision at a later time.

IN WITNESS WHEREOF, the parties have executed this Non-Disclosure Agreement as of the Effective Date first written above.

For Alpha SAS (France)                         For UK Partner Ltd (United Kingdom)

_______________________________                _______________________________
Authorised Signatory                           Authorised Signatory

Name:  _______________________                 Name:  _______________________

Title: _______________________                 Title: _______________________

Date:  _______________________                 Date:  _______________________

Reviewed and approved by JurisWoo Legal Services.
Reviewed by: Claire Fontaine, LLB (Hons), Barrister — ${enDateLong(req008ApprovedAt)}`,
    assigned_to: 'law_001',
    review_notes: 'Approved as drafted. UK–France cross-border jurisdiction clause verified under Brussels I Recast.',
    reviewed_at: req008ApprovedAt,
    delivered_at: null,
    status_history: [
      { status: 'pending_review', by: 'Sophie Martin', by_role: 'system', at: req008CreatedAt, note: 'Submitted via wizard' },
      { status: 'in_review', by: 'Admin', by_role: 'admin', at: req008InReviewAt, note: 'Assigned to Claire Fontaine' },
      { status: 'approved', by: 'Claire Fontaine', by_role: 'lawyer', at: req008ApprovedAt, note: 'Approved as drafted.' },
    ],
  },
  {
    id: 'req_009',
    status: 'rejected',
    document_type: 'Terms & Conditions',
    language: 'French',
    jurisdiction: 'France',
    created_at: req009CreatedAt,
    client: {
      id: 'usr_101',
      name: 'Sophie Martin',
      email: 'sophie@alphacorp.fr',
      plan: 'Business',
      docs_used_standard: 3,
      docs_quota_standard: 6,
      docs_used_premium: 1,
      docs_quota_premium: 2,
    },
    parties: {
      party_a: 'Alpha SAS',
      party_a_country: 'France',
      party_b: null,
      party_b_country: null,
    },
    terms: {
      effective_date: '2026-08-01',
      duration: null,
      amount: null,
      payment_terms: null,
    },
    clauses: ['Liability'],
    business_context: 'General T&Cs for an e-commerce storefront.',
    objective: 'Publier des conditions générales de vente pour une boutique en ligne.',
    notes: '',
    review_type: 'included',
    generated_draft: '',
    assigned_to: null,
    review_notes:
      'Document falls outside standard scope. Our team has reached out by email with recommendations.',
    reviewed_at: req009RejectedAt,
    delivered_at: null,
    status_history: [
      { status: 'pending_review', by: 'Sophie Martin', by_role: 'system', at: req009CreatedAt, note: 'Submitted via wizard' },
      { status: 'rejected', by: 'Admin', by_role: 'admin', at: req009RejectedAt, note: 'Outside standard scope.' },
    ],
  },
  {
    id: 'req_010',
    status: 'generated',
    document_type: 'NDA / Confidentiality',
    language: 'English',
    jurisdiction: 'United States',
    created_at: req010CreatedAt,
    client: {
      id: 'usr_102',
      name: 'James Liu',
      email: 'james@growthco.io',
      plan: 'Premium',
      docs_used_standard: 7,
      docs_quota_standard: 12,
      docs_used_premium: 5,
      docs_quota_premium: 8,
    },
    parties: {
      party_a: 'GrowthCo Ltd',
      party_a_country: 'United Kingdom',
      party_b: 'Northwind Analytics Inc',
      party_b_country: 'United States',
    },
    terms: {
      effective_date: '2026-08-25',
      duration: '12 months',
      amount: null,
      payment_terms: null,
    },
    clauses: ['Confidentiality'],
    business_context: 'Routine mutual NDA ahead of a vendor evaluation call.',
    objective: 'Cover a single introductory call with a prospective vendor.',
    notes: '',
    review_type: 'none',
    generated_draft: `NON-DISCLOSURE AGREEMENT\n\nBetween:\n- GrowthCo Ltd (United Kingdom)\n- Northwind Analytics Inc (United States)\n\n[Technical generation only — no legal verification requested by the client]`,
    assigned_to: null,
    review_notes: '',
    reviewed_at: null,
    delivered_at: null,
    status_history: [
      { status: 'generated', by: 'James Liu', by_role: 'system', at: req010CreatedAt, note: 'Submitted via wizard — no verification requested' },
    ],
  },
];
