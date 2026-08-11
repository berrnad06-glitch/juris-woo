// TODO: replace with GET /api/document-requests
// Single source of truth for document data across admin, lawyer, and client
// portals — previously this was three disconnected mock arrays with mismatched
// status vocabularies (see AUDIT.md §3). Do not fork a second copy.

import type { JurisDocument } from '../types/document';

export const mockDocuments: JurisDocument[] = [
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
    status_history: [
      { status: 'pending_review', by: 'Sophie Martin', by_role: 'system', at: '2026-08-07T14:32:00Z', note: 'Submitted via wizard' },
    ],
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
    status_history: [
      { status: 'pending_review', by: 'James Liu', by_role: 'system', at: '2026-08-07T10:15:00Z', note: 'Submitted via wizard' },
      { status: 'in_review', by: 'Admin', by_role: 'admin', at: '2026-08-07T11:00:00Z', note: 'Assigned to Claire Fontaine' },
    ],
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
    status_history: [
      { status: 'pending_review', by: 'Fatima Benali', by_role: 'system', at: '2026-08-06T09:00:00Z', note: 'Submitted via wizard' },
      { status: 'in_review', by: 'Admin', by_role: 'admin', at: '2026-08-06T10:00:00Z', note: 'Assigned to Mehdi Ouahbi' },
      { status: 'approved', by: 'Mehdi Ouahbi', by_role: 'lawyer', at: '2026-08-06T16:30:00Z', note: 'Minor formatting adjustments made to termination clause.' },
    ],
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
    status_history: [
      { status: 'pending_review', by: 'Omar Khalid', by_role: 'system', at: '2026-08-05T11:20:00Z', note: 'Submitted via wizard' },
      { status: 'rejected', by: 'Admin', by_role: 'admin', at: '2026-08-05T14:00:00Z', note: 'Outside scope — DFSA-regulated financial services.' },
    ],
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
    status_history: [
      { status: 'pending_review', by: 'Karim Meziane', by_role: 'system', at: '2026-08-08T08:45:00Z', note: 'Submitted via wizard' },
      { status: 'in_review', by: 'Admin', by_role: 'admin', at: '2026-08-08T09:30:00Z', note: 'Assigned to Isabelle Arnaud' },
      { status: 'escalated', by: 'Isabelle Arnaud', by_role: 'lawyer', at: '2026-08-08T15:00:00Z', note: 'Requires local law verification for exclusivity zone.' },
    ],
  },
  {
    id: 'req_006',
    status: 'pending_review',
    document_type: 'Freelance agreement',
    language: 'French',
    jurisdiction: 'France',
    created_at: '2026-08-11T08:10:00Z',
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
    notes: '',
    generated_draft: '',
    assigned_to: null,
    review_notes: '',
    reviewed_at: null,
    delivered_at: null,
    status_history: [
      { status: 'pending_review', by: 'Sophie Martin', by_role: 'system', at: '2026-08-11T08:10:00Z', note: 'Submitted via wizard' },
    ],
  },
  {
    id: 'req_007',
    status: 'escalated',
    document_type: 'Distribution agreement',
    language: 'French',
    jurisdiction: 'Algeria',
    created_at: '2026-08-05T10:00:00Z',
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
    notes: '',
    generated_draft: `CONTRAT DE DISTRIBUTION\n\n[Brouillon — escaladé pour révision spécialiste Algérie]`,
    assigned_to: 'law_003',
    review_notes: 'Escalated: needs Algeria-specific commercial law review.',
    reviewed_at: null,
    delivered_at: null,
    status_history: [
      { status: 'pending_review', by: 'Sophie Martin', by_role: 'system', at: '2026-08-05T10:00:00Z', note: 'Submitted via wizard' },
      { status: 'in_review', by: 'Admin', by_role: 'admin', at: '2026-08-05T12:00:00Z', note: 'Assigned to Isabelle Arnaud' },
      { status: 'escalated', by: 'Isabelle Arnaud', by_role: 'lawyer', at: '2026-08-05T17:00:00Z', note: 'Needs Algeria-specific commercial law review.' },
    ],
  },
  {
    id: 'req_008',
    status: 'approved',
    document_type: 'NDA / Confidentiality',
    language: 'English',
    jurisdiction: 'United Kingdom',
    created_at: '2026-08-02T09:00:00Z',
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
    notes: '',
    generated_draft: `NON-DISCLOSURE AGREEMENT\n\n[Full draft — approved]`,
    assigned_to: 'law_001',
    review_notes: 'Approved as drafted.',
    reviewed_at: '2026-08-03T10:00:00Z',
    delivered_at: null,
    status_history: [
      { status: 'pending_review', by: 'Sophie Martin', by_role: 'system', at: '2026-08-02T09:00:00Z', note: 'Submitted via wizard' },
      { status: 'in_review', by: 'Admin', by_role: 'admin', at: '2026-08-02T11:00:00Z', note: 'Assigned to Claire Fontaine' },
      { status: 'approved', by: 'Claire Fontaine', by_role: 'lawyer', at: '2026-08-03T10:00:00Z', note: 'Approved as drafted.' },
    ],
  },
  {
    id: 'req_009',
    status: 'rejected',
    document_type: 'Terms & Conditions',
    language: 'French',
    jurisdiction: 'France',
    created_at: '2026-07-28T11:00:00Z',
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
    notes: '',
    generated_draft: '',
    assigned_to: null,
    review_notes:
      'Document falls outside standard scope. Our team has reached out by email with recommendations.',
    reviewed_at: '2026-07-28T15:00:00Z',
    delivered_at: null,
    status_history: [
      { status: 'pending_review', by: 'Sophie Martin', by_role: 'system', at: '2026-07-28T11:00:00Z', note: 'Submitted via wizard' },
      { status: 'rejected', by: 'Admin', by_role: 'admin', at: '2026-07-28T15:00:00Z', note: 'Outside standard scope.' },
    ],
  },
];
