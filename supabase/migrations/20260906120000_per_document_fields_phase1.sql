-- Per-Document Forms Phase 1 (Audit 13): wizard capability to skip
-- Party A/B for document types with no real "parties" concept, plus the
-- actual per-type question definitions for the 7 confirmed zero-parties
-- types. Articles of Association / Shareholders' Agreement (repeatable
-- N-party list) are explicitly out of scope for this phase.
--
-- type_answers stores the client's actual answers to a document type's
-- dynamic fields (keyed by field id from that type's question_schema) —
-- same "answers jsonb" pattern already used by
-- company_incorporation_requests for its own per-request free-form data.
alter table public.document_requests
  add column type_answers jsonb not null default '{}'::jsonb;

-- question_schema shape (frontend-interpreted, see src/shared/lib/catalog.ts):
--   { "hasParties": boolean, "fields": [ { "id", "type", "required"?, "options"?, "showIf"? } ] }
-- Field labels/placeholders/option labels are NOT stored here — they live
-- in the app's i18n locale files under wizard.dynamicFields.<catalogId>.*,
-- same as every other piece of wizard UI text. This column only carries
-- the structural definition (which fields, what type, order, validation).
-- Every other catalog row keeps its existing '[]' default, which the
-- frontend treats as "generic — has parties, no dynamic fields."
update public.document_catalog set question_schema = '{
  "hasParties": false,
  "fields": [
    { "id": "meetingType", "type": "select", "required": true, "options": ["ordinary", "extraordinary"] },
    { "id": "meetingDateTime", "type": "datetime" },
    { "id": "meetingPlace", "type": "text" },
    { "id": "attendees", "type": "textarea", "required": true },
    { "id": "quorum", "type": "text" },
    { "id": "agendaItems", "type": "textarea", "required": true },
    { "id": "resolutions", "type": "textarea", "required": true },
    { "id": "chairName", "type": "text" },
    { "id": "secretaryName", "type": "text" }
  ]
}'::jsonb where id = 'pv_assemblee';

update public.document_catalog set question_schema = '{
  "hasParties": false,
  "fields": [
    { "id": "companyName", "type": "text", "required": true },
    { "id": "scope", "type": "textarea", "required": true },
    { "id": "disciplinaryScale", "type": "textarea" },
    { "id": "harassmentPolicyIncluded", "type": "checkbox" },
    { "id": "itUsageRules", "type": "textarea" },
    { "id": "alcoholDrugsPolicy", "type": "checkbox" }
  ]
}'::jsonb where id = 'reglement_interieur';

update public.document_catalog set question_schema = '{
  "hasParties": false,
  "fields": [
    { "id": "controllerIdentity", "type": "text", "required": true },
    { "id": "dataCategories", "type": "textarea", "required": true },
    { "id": "processingPurposes", "type": "textarea", "required": true },
    { "id": "legalBasis", "type": "select", "required": true, "options": ["consent", "contract", "legitimate_interest"] },
    { "id": "retentionPeriods", "type": "text" },
    { "id": "rightsContact", "type": "text" },
    { "id": "internationalTransfers", "type": "checkbox" },
    { "id": "transferDestination", "type": "text", "showIf": { "field": "internationalTransfers" } }
  ]
}'::jsonb where id = 'politique_confidentialite';

update public.document_catalog set question_schema = '{
  "hasParties": false,
  "fields": [
    { "id": "siteIdentity", "type": "text", "required": true },
    { "id": "cookieCategories", "type": "checkboxGroup", "options": ["essential", "analytics", "marketing"] },
    { "id": "thirdPartyProviders", "type": "textarea" },
    { "id": "consentMechanism", "type": "textarea" }
  ]
}'::jsonb where id = 'politique_cookies';

update public.document_catalog set question_schema = '{
  "hasParties": false,
  "fields": [
    { "id": "serviceDescription", "type": "textarea", "required": true },
    { "id": "eligibilityRequirements", "type": "textarea" },
    { "id": "acceptableUse", "type": "textarea", "required": true },
    { "id": "ipOwnership", "type": "textarea" },
    { "id": "ugcLicense", "type": "textarea" }
  ]
}'::jsonb where id = 'terms_and_conditions';

update public.document_catalog set question_schema = '{
  "hasParties": false,
  "fields": [
    { "id": "companyLegalName", "type": "text", "required": true },
    { "id": "legalForm", "type": "text", "required": true },
    { "id": "shareCapital", "type": "text" },
    { "id": "registeredAddress", "type": "textarea", "required": true },
    { "id": "registrationNumber", "type": "text", "required": true },
    { "id": "publicationDirector", "type": "text" },
    { "id": "hostingProvider", "type": "textarea" }
  ]
}'::jsonb where id = 'mentions_legales';

update public.document_catalog set question_schema = '{
  "hasParties": false,
  "fields": [
    { "id": "sellerIdentity", "type": "textarea", "required": true },
    { "id": "productCategories", "type": "textarea", "required": true },
    { "id": "customerType", "type": "select", "required": true, "options": ["B2C", "B2B"] },
    { "id": "deliveryTerms", "type": "textarea" },
    { "id": "withdrawalRightApplies", "type": "checkbox", "showIf": { "field": "customerType", "equals": "B2C" } }
  ]
}'::jsonb where id = 'cgv';
