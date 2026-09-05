-- Per-Document Forms Phase 3 (Audit 13 §6, final phase): the remaining 9
-- standalone types, each with its own distinct field set. Introduces two
-- schema mechanisms beyond Phase 1 (skip-parties) and Phase 2 (fixed
-- Party A/B + extra fields):
--
--   - `partyList` fields (question_schema.fields[].type = "partyList"):
--     a repeatable founders/shareholders list (name, nationality/address,
--     shares, contribution type, optional percentage), replacing Party
--     A/B entirely for the two company-formation types below —
--     hasParties is false for both, same as Phase 1's zero-parties types,
--     but the Context step gets this list in place of nothing.
--   - `hideFields`/`partyLabels` (top-level question_schema properties,
--     siblings of hasParties/fields): hideFields drops a named generic
--     Form field from the Context step (only "relationshipType", for
--     Employment Contract — B2B/B2C/Mixed is meaningless for an
--     employer/employee relationship); partyLabels relabels the Parties
--     step's "Party A"/"Party B" wording to a more specific role pair
--     (Employer/Employee, Controller/Processor, etc.) without touching
--     the underlying partyA/partyB columns.
--
-- See src/shared/lib/catalog.ts (parseQuestionSchema, DynamicField,
-- PartyListEntry) and src/components/WizardSection.tsx for the mechanism
-- these rows drive, and the Phase 1/2 migrations for the original
-- question_schema/type_answers design.

-- Articles of Association: hasParties false, founders list replaces
-- Party A/B. `duration` carries a defaultValue (99 years, editable) since
-- the generic Parties-step duration field isn't shown for a no-parties
-- type but a sensible French-law default is still worth suggesting.
update public.document_catalog set question_schema = '{
  "hasParties": false,
  "fields": [
    { "id": "companyName", "type": "text", "required": true },
    { "id": "legalForm", "type": "select", "required": true, "options": ["SARL", "SAS", "SA", "EURL", "SASU"] },
    { "id": "shareCapital", "type": "text" },
    { "id": "founders", "type": "partyList", "required": true },
    { "id": "registeredOfficeAddress", "type": "textarea" },
    { "id": "corporatePurpose", "type": "textarea" },
    { "id": "duration", "type": "text", "defaultValue": "99 years" },
    { "id": "managementStructure", "type": "text" },
    { "id": "fiscalYearEnd", "type": "date" },
    { "id": "decisionMajorityRules", "type": "textarea" }
  ]
}'::jsonb where id = 'statuts_de_societe';

-- Shareholders' Agreement: hasParties false, shareholders list (with a
-- per-entry percentage, unlike founders above) replaces Party A/B.
update public.document_catalog set question_schema = '{
  "hasParties": false,
  "fields": [
    { "id": "companyIdentification", "type": "text", "required": true },
    { "id": "shareholders", "type": "partyList", "required": true, "includePercentage": true },
    { "id": "governanceRights", "type": "textarea" },
    { "id": "shareTransferRestrictions", "type": "textarea" },
    { "id": "exitMechanisms", "type": "checkboxGroup", "options": ["drag_along", "tag_along", "put_option", "call_option"] },
    { "id": "nonCompete", "type": "checkbox" },
    { "id": "nonCompeteDuration", "type": "text", "showIf": { "field": "nonCompete" } },
    { "id": "deadlockResolution", "type": "textarea" },
    { "id": "term", "type": "text" }
  ]
}'::jsonb where id = 'pacte_associes';

-- Share Transfer Agreement: keeps Party A/B, relabeled Transferor/
-- Transferee. Effective date is left to the generic Parties-step field
-- (already collected there) rather than duplicated here.
update public.document_catalog set question_schema = '{
  "hasParties": true,
  "partyLabels": { "a": "transferor", "b": "transferee" },
  "fields": [
    { "id": "companyName", "type": "text", "required": true },
    { "id": "companyRegistrationNumber", "type": "text" },
    { "id": "shareClassQuantity", "type": "text" },
    { "id": "pricePerShare", "type": "text" },
    { "id": "totalPrice", "type": "text" },
    { "id": "paymentSchedule", "type": "textarea" },
    { "id": "warrantyClause", "type": "textarea" },
    { "id": "conditionsPrecedent", "type": "checkbox" },
    { "id": "conditionsPrecedentDetail", "type": "textarea", "showIf": { "field": "conditionsPrecedent" } }
  ]
}'::jsonb where id = 'cession_parts_actions';

-- Partnership Agreement: keeps Party A/B for the 2-partner case (audit
-- indicates this is the common case — see Phase 3 report for the
-- 3+-partner flag). No partyLabels — "Party A/B" already reads fine as
-- "the two partners".
update public.document_catalog set question_schema = '{
  "hasParties": true,
  "fields": [
    { "id": "jointVentureObjective", "type": "textarea", "required": true },
    { "id": "partyAContribution", "type": "text" },
    { "id": "partyBContribution", "type": "text" },
    { "id": "profitLossSharing", "type": "text" },
    { "id": "governanceDecisionMaking", "type": "textarea" },
    { "id": "exitTerminationConditions", "type": "textarea" },
    { "id": "nonCompete", "type": "checkbox" },
    { "id": "jointIpOwnership", "type": "select", "options": ["party_a", "party_b", "shared", "other"] }
  ]
}'::jsonb where id = 'partnership_agreement';

-- Employment Contract: keeps Party A/B, relabeled Employer/Employee;
-- hideFields drops relationshipType (meaningless B2B/B2C/Mixed for an
-- employment relationship). Salary reuses the generic `amount` field.
update public.document_catalog set question_schema = '{
  "hasParties": true,
  "partyLabels": { "a": "employer", "b": "employee" },
  "hideFields": ["relationshipType"],
  "fields": [
    { "id": "jobTitle", "type": "text", "required": true },
    { "id": "contractType", "type": "select", "required": true, "options": ["cdi", "cdd"] },
    { "id": "trialPeriodDuration", "type": "text" },
    { "id": "paymentFrequency", "type": "select", "options": ["monthly", "biweekly", "weekly"] },
    { "id": "workingHoursSchedule", "type": "text" },
    { "id": "workplaceLocation", "type": "text" },
    { "id": "startDate", "type": "date" },
    { "id": "collectiveBargainingAgreement", "type": "text" },
    { "id": "noticePeriod", "type": "text" },
    { "id": "nonCompete", "type": "checkbox" }
  ]
}'::jsonb where id = 'contrat_travail';

-- Remote Work Agreement: keeps Party A/B, same Employer/Employee
-- relabeling as Employment Contract (this is normally its addendum).
update public.document_catalog set question_schema = '{
  "hasParties": true,
  "partyLabels": { "a": "employer", "b": "employee" },
  "fields": [
    { "id": "employmentContractReference", "type": "text" },
    { "id": "remoteWorkSchedule", "type": "text" },
    { "id": "equipmentProvided", "type": "textarea" },
    { "id": "expenseReimbursement", "type": "textarea" },
    { "id": "rightToDisconnect", "type": "textarea" },
    { "id": "reversibilityClause", "type": "textarea" }
  ]
}'::jsonb where id = 'accord_teletravail';

-- Data Processing Agreement: keeps Party A/B, relabeled Controller/
-- Processor.
update public.document_catalog set question_schema = '{
  "hasParties": true,
  "partyLabels": { "a": "controller", "b": "processor" },
  "fields": [
    { "id": "processingSubjectPurpose", "type": "textarea", "required": true },
    { "id": "dataSubjectsAndTypes", "type": "textarea", "required": true },
    { "id": "securityMeasures", "type": "checkboxGroup", "options": ["encryption", "access_control", "pseudonymization", "backup", "incident_response"] },
    { "id": "securityMeasuresOther", "type": "text" },
    { "id": "subProcessorAuthorized", "type": "checkbox" },
    { "id": "subProcessorDetail", "type": "textarea", "showIf": { "field": "subProcessorAuthorized" } },
    { "id": "breachNotificationTimeline", "type": "text" },
    { "id": "dataDeletionOrReturn", "type": "select", "options": ["delete", "return"] },
    { "id": "auditRights", "type": "checkbox" }
  ]
}'::jsonb where id = 'accord_sous_traitance_donnees';

-- International Commercial Contract: keeps Party A/B + countries
-- (already collected). No partyLabels — governing law/dispute forum are
-- deliberately separate choices from party countries, not a role rename.
update public.document_catalog set question_schema = '{
  "hasParties": true,
  "fields": [
    { "id": "governingLaw", "type": "select", "options": ["France", "Algeria", "Spain", "Italy", "UAE", "United Kingdom", "United States"], "optionsI18nBase": "wizard.countries" },
    { "id": "disputeResolution", "type": "text" },
    { "id": "paymentCurrency", "type": "text" },
    { "id": "incoterms", "type": "select", "options": ["EXW", "FCA", "CPT", "CIP", "DAP", "DPU", "DDP", "FAS", "FOB", "CFR", "CIF"] },
    { "id": "forceMajeure", "type": "checkbox" }
  ]
}'::jsonb where id = 'contrat_commercial_international';

-- Distribution Agreement: keeps Party A/B, relabeled Supplier/
-- Distributor. terminationNoticeCompensation flagged required — many
-- jurisdictions mandate statutory indemnity, this must never be skipped.
update public.document_catalog set question_schema = '{
  "hasParties": true,
  "partyLabels": { "a": "supplier", "b": "distributor" },
  "fields": [
    { "id": "territoryOfDistribution", "type": "text", "required": true },
    { "id": "exclusive", "type": "checkbox" },
    { "id": "minimumPurchaseCommitments", "type": "textarea" },
    { "id": "terminationNoticeCompensation", "type": "textarea", "required": true },
    { "id": "postTerminationNonCompete", "type": "checkbox" },
    { "id": "postTerminationNonCompeteDuration", "type": "text", "showIf": { "field": "postTerminationNonCompete" } },
    { "id": "trademarkLicenseTerms", "type": "textarea" }
  ]
}'::jsonb where id = 'contrat_distribution';
