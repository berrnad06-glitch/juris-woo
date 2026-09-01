-- Phase 20b: the 16 new catalog rows from Phase 20 were seeded with
-- French name/description (verbatim from juriswoo-documents.html). Since
-- document_catalog.name/description are plain DB strings not wired to the
-- app's EN/FR/ES/AR toggle (same as the original 7 rows), a French/English
-- mix looked broken regardless of language selected. Client direction:
-- keep it English, matching the existing 7 rows' convention.
-- Applied live via the Supabase MCP `apply_migration` tool and mirrored
-- here per the standing file-tracking instruction.

update public.document_catalog set name = 'Articles of Association', description = 'To legally govern the incorporation or amendment of a company.' where id = 'statuts_de_societe';
update public.document_catalog set name = 'Meeting Minutes', description = 'Formalize a decision made by shareholders or partners.' where id = 'pv_assemblee';
update public.document_catalog set name = 'Shareholders'' Agreement', description = 'Organize relationships between partners and anticipate sensitive situations.' where id = 'pacte_associes';
update public.document_catalog set name = 'Share Transfer Agreement', description = 'Legally govern a transfer of company shares.' where id = 'cession_parts_actions';

update public.document_catalog set name = 'General Terms and Conditions of Sale', description = 'Define the rules applicable to the company''s sales.' where id = 'cgv';
update public.document_catalog set name = 'Supplier Agreement', description = 'Govern the terms of a business relationship with a supplier.' where id = 'contrat_fournisseur';

update public.document_catalog set name = 'Employment Contract', description = 'Formalize the employment relationship under the applicable framework.' where id = 'contrat_travail';
update public.document_catalog set name = 'Remote Work Agreement', description = 'Define the terms of remote work.' where id = 'accord_teletravail';
update public.document_catalog set name = 'Internal Regulations', description = 'Structure the rules governing internal operations.' where id = 'reglement_interieur';

update public.document_catalog set name = 'Privacy Policy', description = 'Present personal data processing activities and user rights.' where id = 'politique_confidentialite';
update public.document_catalog set name = 'Cookie Policy', description = 'Inform visitors about the use of cookies and similar technologies.' where id = 'politique_cookies';
update public.document_catalog set name = 'Legal Notice', description = 'Bring together the mandatory legal information for the site or business.' where id = 'mentions_legales';
update public.document_catalog set name = 'Data Processing Agreement', description = 'Govern the relationship with a processor handling personal data.' where id = 'accord_sous_traitance_donnees';

update public.document_catalog set name = 'International Commercial Contract', description = 'Structure a business relationship between companies in different jurisdictions.' where id = 'contrat_commercial_international';
update public.document_catalog set name = 'Distribution Agreement', description = 'Organize the marketing of products in a foreign market.' where id = 'contrat_distribution';
update public.document_catalog set name = 'International NDA', description = 'Protect confidential information in a cross-border relationship.' where id = 'nda_international';
