export interface Lawyer {
  id: string;
  name: string;
  email: string;
  specialization: string[];
  jurisdictions: string[];
  languages: string[];
  active_cases: number;
  avatar_initials: string;
}

export const mockLawyers: Lawyer[] = [
  {
    id: 'law_001',
    name: 'Claire Fontaine',
    email: 'c.fontaine@juriswoo.com',
    specialization: ['NDA', 'IP', 'Commercial contracts'],
    jurisdictions: ['France', 'United Kingdom', 'Belgium'],
    languages: ['French', 'English'],
    active_cases: 3,
    avatar_initials: 'CF',
  },
  {
    id: 'law_002',
    name: 'Mehdi Ouahbi',
    email: 'm.ouahbi@juriswoo.com',
    specialization: ['Service agreements', 'Partnerships', 'Cross-border'],
    jurisdictions: ['France', 'Morocco', 'Tunisia'],
    languages: ['French', 'Arabic', 'English'],
    active_cases: 2,
    avatar_initials: 'MO',
  },
  {
    id: 'law_003',
    name: 'Isabelle Arnaud',
    email: 'i.arnaud@juriswoo.com',
    specialization: ['Distribution', 'Trade law', 'Exclusivity agreements'],
    jurisdictions: ['France', 'Algeria', 'Morocco', 'Senegal'],
    languages: ['French', 'English'],
    active_cases: 4,
    avatar_initials: 'IA',
  },
];
