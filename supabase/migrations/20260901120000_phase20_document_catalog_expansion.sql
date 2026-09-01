-- Phase 20: Document Catalog Expansion + Categorized Browse UI
-- Applied live via the Supabase MCP `apply_migration` tool and mirrored
-- here per the standing file-tracking instruction.
--
-- Client confirmed (Ajay + Abdullah, Slack): build out the full catalog
-- from juriswoo-documents.html, organized by the same 5 categories shown
-- there. Flat EUR 89.00 pricing for every document type — no complexity
-- tiers (matches the R4 flat-pricing phase already live).
--
-- Reconciliation against the existing 7 rows (see the completion report
-- for the full mapping) — these 4 already exist and are NOT duplicated,
-- only recategorized to match the HTML's "Contrats commerciaux" grouping:
--   service_agreement, freelance_agreement, nda_confidentiality,
--   partnership_agreement
-- The remaining 3 existing rows not named in the HTML are placed by
-- judgment call: sales_agreement -> Commercial, it_development_agreement
-- -> Commercial, terms_and_conditions -> Compliance (distinct from, not
-- merged with, the new "Mentions légales" row).
--
-- Category values used (new 5-category scheme, replacing the old ad-hoc
-- per-row categories 'Confidentiality'/'Sales'/'Corporate'/'Technology'):
--   Creation | Commercial | Employment | Compliance | International

-- Recategorize the 7 existing rows onto the new scheme.
update public.document_catalog set category = 'Commercial'
  where id in ('service_agreement', 'sales_agreement', 'freelance_agreement',
               'nda_confidentiality', 'partnership_agreement', 'it_development_agreement');
update public.document_catalog set category = 'Compliance'
  where id = 'terms_and_conditions';

-- 16 genuinely new rows, one per HTML entry with no existing equivalent.
-- complexity_tier is a vestigial NOT NULL column since the R4 flat-pricing
-- migration (nothing reads it except create-document-checkout's 'custom'
-- exclusion) — set to 'essential' for all, matching "no tiers" intent.
-- stripe_price_id/stripe_product_id copied from the flat-pricing migration
-- so these rows are immediately checkout-able like the existing 7.
insert into public.document_catalog
  (id, name, description, category, complexity_tier, price_cents, currency,
   stripe_price_id, stripe_product_id, professional_review_available) values
  -- Création & vie de la société
  ('statuts_de_societe', 'Statuts de société', 'Pour encadrer juridiquement la création ou la modification d''une société.', 'Creation', 'essential', 8900, 'eur', 'price_1U9NbJR9zg2xXfrLycZ8ZCAl', 'prod_V9gzk5VmhYGKI4', true),
  ('pv_assemblee', 'Procès-verbal d''assemblée', 'Formaliser une décision prise par les associés ou actionnaires.', 'Creation', 'essential', 8900, 'eur', 'price_1U9NbJR9zg2xXfrLycZ8ZCAl', 'prod_V9gzk5VmhYGKI4', true),
  ('pacte_associes', 'Pacte d''associés', 'Organiser les relations entre associés et anticiper les situations sensibles.', 'Creation', 'essential', 8900, 'eur', 'price_1U9NbJR9zg2xXfrLycZ8ZCAl', 'prod_V9gzk5VmhYGKI4', true),
  ('cession_parts_actions', 'Acte de cession de parts/actions', 'Encadrer juridiquement une opération de cession de titres.', 'Creation', 'essential', 8900, 'eur', 'price_1U9NbJR9zg2xXfrLycZ8ZCAl', 'prod_V9gzk5VmhYGKI4', true),
  -- Contrats commerciaux (new entries only — 4 others already exist, see reconciliation above)
  ('cgv', 'Conditions générales de vente', 'Définir les règles applicables aux ventes de l''entreprise.', 'Commercial', 'essential', 8900, 'eur', 'price_1U9NbJR9zg2xXfrLycZ8ZCAl', 'prod_V9gzk5VmhYGKI4', true),
  ('contrat_fournisseur', 'Contrat fournisseur', 'Encadrer les conditions d''une relation commerciale avec un fournisseur.', 'Commercial', 'essential', 8900, 'eur', 'price_1U9NbJR9zg2xXfrLycZ8ZCAl', 'prod_V9gzk5VmhYGKI4', true),
  -- Travail & ressources humaines
  ('contrat_travail', 'Contrat de travail', 'Formaliser la relation de travail selon le cadre applicable.', 'Employment', 'essential', 8900, 'eur', 'price_1U9NbJR9zg2xXfrLycZ8ZCAl', 'prod_V9gzk5VmhYGKI4', true),
  ('accord_teletravail', 'Accord de télétravail', 'Définir les modalités de travail à distance.', 'Employment', 'essential', 8900, 'eur', 'price_1U9NbJR9zg2xXfrLycZ8ZCAl', 'prod_V9gzk5VmhYGKI4', true),
  ('reglement_interieur', 'Règlement intérieur', 'Structurer les règles applicables au fonctionnement interne.', 'Employment', 'essential', 8900, 'eur', 'price_1U9NbJR9zg2xXfrLycZ8ZCAl', 'prod_V9gzk5VmhYGKI4', true),
  -- RGPD & conformité
  ('politique_confidentialite', 'Politique de confidentialité', 'Présenter les traitements de données personnelles et les droits des utilisateurs.', 'Compliance', 'essential', 8900, 'eur', 'price_1U9NbJR9zg2xXfrLycZ8ZCAl', 'prod_V9gzk5VmhYGKI4', true),
  ('politique_cookies', 'Politique cookies', 'Informer les visiteurs sur l''utilisation des cookies et technologies similaires.', 'Compliance', 'essential', 8900, 'eur', 'price_1U9NbJR9zg2xXfrLycZ8ZCAl', 'prod_V9gzk5VmhYGKI4', true),
  ('mentions_legales', 'Mentions légales', 'Regrouper les informations légales obligatoires du site ou de l''activité.', 'Compliance', 'essential', 8900, 'eur', 'price_1U9NbJR9zg2xXfrLycZ8ZCAl', 'prod_V9gzk5VmhYGKI4', true),
  ('accord_sous_traitance_donnees', 'Accord de sous-traitance des données', 'Encadrer la relation avec un sous-traitant qui traite des données personnelles.', 'Compliance', 'essential', 8900, 'eur', 'price_1U9NbJR9zg2xXfrLycZ8ZCAl', 'prod_V9gzk5VmhYGKI4', true),
  -- International
  ('contrat_commercial_international', 'Contrat commercial international', 'Structurer une relation commerciale entre entreprises de juridictions différentes.', 'International', 'essential', 8900, 'eur', 'price_1U9NbJR9zg2xXfrLycZ8ZCAl', 'prod_V9gzk5VmhYGKI4', true),
  ('contrat_distribution', 'Contrat de distribution', 'Organiser la commercialisation de produits sur un marché étranger.', 'International', 'essential', 8900, 'eur', 'price_1U9NbJR9zg2xXfrLycZ8ZCAl', 'prod_V9gzk5VmhYGKI4', true),
  ('nda_international', 'NDA international', 'Protéger les informations confidentielles dans une relation transfrontalière.', 'International', 'essential', 8900, 'eur', 'price_1U9NbJR9zg2xXfrLycZ8ZCAl', 'prod_V9gzk5VmhYGKI4', true);
