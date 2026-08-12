import type { Lawyer } from '../types/document';

export type { Lawyer };

export const mockLawyers: Lawyer[] = [
  {
    id: 'law_001',
    name: 'Claire Fontaine',
    email: 'c.fontaine@juriswoo.com',
    role: 'lawyer',
    specialization: ['NDA', 'IP', 'Commercial contracts'],
    jurisdictions: ['France', 'United Kingdom', 'Belgium'],
    languages: ['French', 'English'],
    active_cases: 3,
    avatar_initials: 'CF',
    status: 'active',
    created_by: 'admin_system',
    created_at: '2026-01-15T09:00:00Z',
  },
  {
    id: 'law_002',
    name: 'Mehdi Ouahbi',
    email: 'm.ouahbi@juriswoo.com',
    role: 'lawyer',
    specialization: ['Service agreements', 'Partnerships', 'Cross-border'],
    jurisdictions: ['France', 'Morocco', 'Tunisia'],
    languages: ['French', 'Arabic', 'English'],
    active_cases: 2,
    avatar_initials: 'MO',
    status: 'active',
    created_by: 'admin_system',
    created_at: '2026-01-15T09:00:00Z',
  },
  {
    id: 'law_003',
    name: 'Isabelle Arnaud',
    email: 'i.arnaud@juriswoo.com',
    role: 'lawyer',
    specialization: ['Distribution', 'Trade law', 'Exclusivity agreements'],
    jurisdictions: ['France', 'Algeria', 'Morocco', 'Senegal'],
    languages: ['French', 'English'],
    active_cases: 4,
    avatar_initials: 'IA',
    status: 'active',
    created_by: 'admin_system',
    created_at: '2026-01-15T09:00:00Z',
  },
];
