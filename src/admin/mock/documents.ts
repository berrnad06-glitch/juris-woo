// TODO: replace with GET /api/document-requests
// Supports filters: ?status=pending_review, ?status=in_review, etc.

export type DocStatus =
  | 'pending_review'
  | 'in_review'
  | 'approved'
  | 'rejected'
  | 'escalated'
  | 'delivered';

export interface AdminDocument {
  id: string;
  status: DocStatus;
  document_type: string;
  language: string;
  jurisdiction: string;
  created_at: string;
  client: {
    id: string;
    name: string;
    email: string;
    plan: string;
    docs_used_standard: number;
    docs_quota_standard: number;
    docs_used_premium: number;
    docs_quota_premium: number;
  };
  parties: {
    party_a: string;
    party_a_country: string;
    party_b: string | null;
    party_b_country: string | null;
  };
  terms: {
    effective_date: string;
    duration: string | null;
    amount: string | null;
    payment_terms: string | null;
  };
  clauses: string[];
  business_context: string;
  notes: string;
  generated_draft: string;
  assigned_to: string | null;
  review_notes: string;
  reviewed_at: string | null;
  delivered_at: string | null;
}

export const mockDocuments: AdminDocument[] = [
  {
    id: 'req_001',
    status: 'pending_review',
    document_type: 'Partnership agreement',
    language: 'French',
    jurisdiction: 'France',
    created_at: '2026-08-07T14:32:00Z',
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
    notes: 'Needs GDPR clause adapted for Moroccan data transfer rules.',
    generated_draft: `PARTNERSHIP AGREEMENT

Between:
- Alpha SAS (France)
- Beta Trading LLC (Morocco)

Effective date: 1 September 2026
Duration: 12 months
Amount: EUR 12,000
Payment terms: 30 days

WHEREAS the parties wish to enter into a revenue-sharing partnership
for the distribution and development of shared commercial activities
between France and Morocco...

[ARTICLE 1 — OBJECT]
[PLACEHOLDER: AI-generated clause text here]

[ARTICLE 2 — CONFIDENTIALITY]
[PLACEHOLDER: AI-generated confidentiality clause]

[ARTICLE 3 — GDPR / DATA PROTECTION]
[PLACEHOLDER: AI-generated GDPR clause adapted for cross-border transfer]

[ARTICLE 4 — TERMINATION]
[PLACEHOLDER: AI-generated termination clause]

This document has been prepared from user-provided information
and is subject to JurisWoo legal team review before delivery.`,
    assigned_to: null,
    review_notes: '',
    reviewed_at: null,
    delivered_at: null,
  },
  {
    id: 'req_002',
    status: 'in_review',
    document_type: 'NDA / Confidentiality',
    language: 'English',
    jurisdiction: 'United Kingdom',
    created_at: '2026-08-07T10:15:00Z',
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
    notes: '',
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
  },
  {
    id: 'req_003',
    status: 'approved',
    document_type: 'Service agreement',
    language: 'French',
    jurisdiction: 'France',
    created_at: '2026-08-06T09:00:00Z',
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
    notes: '',
    generated_draft: `CONTRAT DE PRESTATION DE SERVICES\n\nEntre :\n- Benali Consulting (Maroc)\n- TechStart SARL (France)\n\n[Contrat complet — approuvé et livré]`,
    assigned_to: 'law_002',
    review_notes: 'Approved. Minor formatting adjustments made to termination clause.',
    reviewed_at: '2026-08-06T16:30:00Z',
    delivered_at: '2026-08-06T16:35:00Z',
  },
  {
    id: 'req_004',
    status: 'rejected',
    document_type: 'Terms & Conditions',
    language: 'English',
    jurisdiction: 'UAE',
    created_at: '2026-08-05T11:20:00Z',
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
    notes: 'Includes regulated financial services — outside scope.',
    generated_draft: '',
    assigned_to: null,
    review_notes:
      'Rejected: financial services T&Cs fall under UAE DFSA regulation and require a licensed legal advisor. User notified and referred to a qualified partner.',
    reviewed_at: '2026-08-05T14:00:00Z',
    delivered_at: null,
  },
  {
    id: 'req_005',
    status: 'escalated',
    document_type: 'Distribution agreement',
    language: 'French',
    jurisdiction: 'Algeria',
    created_at: '2026-08-08T08:45:00Z',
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
    notes: 'High value. Complex Algeria commercial law + exclusivity zone.',
    generated_draft: `CONTRAT DE DISTRIBUTION EXCLUSIVE\n\nEntre :\n- AlgerDist SARL (Algérie)\n- FranceProd SAS (France)\n\n[Brouillon — escaladé pour révision partenaire spécialisé\nAlgérie/France]`,
    assigned_to: 'law_003',
    review_notes:
      'Escalated to Algeria-France specialist. Requires local law verification for exclusivity zone and high-value cross-border contract.',
    reviewed_at: null,
    delivered_at: null,
  },
];
