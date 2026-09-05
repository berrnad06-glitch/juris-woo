-- Per-Document Forms Phase 2 (Audit 13 §6): the two genuine shared-overlap
-- groups. Unlike Phase 1's 7 zero-parties types, these 7 keep Party A/B —
-- hasParties stays true, this phase only adds structured fields on top of
-- the existing Parties step, driven by the same question_schema/
-- type_answers mechanism Phase 1 established (see
-- per_document_fields_phase1 migration and src/shared/lib/catalog.ts).
--
-- Commercial contracts shared group (5 types): scopeOfWork/liabilityCap/
-- terminationNotice on every one, plus type-specific fields (goods/
-- delivery for Sales & Supplier, contractor-status ack for Freelance,
-- milestones/IP/acceptance-testing/escrow for IT Development).
update public.document_catalog set question_schema = '{
  "hasParties": true,
  "fields": [
    { "id": "scopeOfWork", "type": "textarea", "required": true },
    { "id": "liabilityCap", "type": "text" },
    { "id": "terminationNotice", "type": "text" }
  ]
}'::jsonb where id = 'service_agreement';

update public.document_catalog set question_schema = '{
  "hasParties": true,
  "fields": [
    { "id": "scopeOfWork", "type": "textarea", "required": true },
    { "id": "liabilityCap", "type": "text" },
    { "id": "terminationNotice", "type": "text" },
    { "id": "goodsDescription", "type": "textarea", "required": true },
    { "id": "quantity", "type": "text" },
    { "id": "deliveryIncoterm", "type": "select", "options": ["EXW", "FCA", "CPT", "CIP", "DAP", "DPU", "DDP", "FAS", "FOB", "CFR", "CIF"] }
  ]
}'::jsonb where id = 'sales_agreement';

update public.document_catalog set question_schema = '{
  "hasParties": true,
  "fields": [
    { "id": "scopeOfWork", "type": "textarea", "required": true },
    { "id": "liabilityCap", "type": "text" },
    { "id": "terminationNotice", "type": "text" },
    { "id": "goodsDescription", "type": "textarea", "required": true },
    { "id": "quantity", "type": "text" },
    { "id": "deliveryIncoterm", "type": "select", "options": ["EXW", "FCA", "CPT", "CIP", "DAP", "DPU", "DDP", "FAS", "FOB", "CFR", "CIF"] },
    { "id": "volumeCommitments", "type": "textarea" }
  ]
}'::jsonb where id = 'contrat_fournisseur';

update public.document_catalog set question_schema = '{
  "hasParties": true,
  "fields": [
    { "id": "scopeOfWork", "type": "textarea", "required": true },
    { "id": "liabilityCap", "type": "text" },
    { "id": "terminationNotice", "type": "text" },
    { "id": "independentContractorAck", "type": "checkbox" }
  ]
}'::jsonb where id = 'freelance_agreement';

update public.document_catalog set question_schema = '{
  "hasParties": true,
  "fields": [
    { "id": "scopeOfWork", "type": "textarea", "required": true },
    { "id": "liabilityCap", "type": "text" },
    { "id": "terminationNotice", "type": "text" },
    { "id": "milestones", "type": "milestoneList" },
    { "id": "ipOwnership", "type": "select", "required": true, "options": ["full_assignment", "license"] },
    { "id": "acceptanceTestingCriteria", "type": "textarea" },
    { "id": "sourceCodeEscrow", "type": "checkbox" }
  ]
}'::jsonb where id = 'it_development_agreement';

-- NDA shared group (2 types): unilateral/mutual, disclosure purpose,
-- survival period (deliberately distinct from the generic `duration`
-- field — confidentiality commonly survives the underlying relationship),
-- permitted exceptions. International NDA adds governing law + dispute
-- forum, since those are genuine cross-border legal choices independent
-- of partyA/partyB's own countries.
update public.document_catalog set question_schema = '{
  "hasParties": true,
  "fields": [
    { "id": "ndaType", "type": "select", "required": true, "options": ["unilateral", "mutual"] },
    { "id": "disclosurePurpose", "type": "text", "required": true },
    { "id": "survivalPeriod", "type": "text" },
    { "id": "permittedExceptions", "type": "textarea" }
  ]
}'::jsonb where id = 'nda_confidentiality';

update public.document_catalog set question_schema = '{
  "hasParties": true,
  "fields": [
    { "id": "ndaType", "type": "select", "required": true, "options": ["unilateral", "mutual"] },
    { "id": "disclosurePurpose", "type": "text", "required": true },
    { "id": "survivalPeriod", "type": "text" },
    { "id": "permittedExceptions", "type": "textarea" },
    { "id": "governingLaw", "type": "select", "options": ["France", "Algeria", "Spain", "Italy", "UAE", "United Kingdom", "United States"], "optionsI18nBase": "wizard.countries" },
    { "id": "disputeForum", "type": "text" }
  ]
}'::jsonb where id = 'nda_international';
