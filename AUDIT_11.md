# Audit 11 — Current Wizard Structure & Billing Page Visibility

Read-only audit. No code changes made. All findings verified directly against current file contents in [src/components/WizardSection.tsx](src/components/WizardSection.tsx), [src/constants/wizardOptions.ts](src/constants/wizardOptions.ts), the client dashboard route files, and a live query against the Supabase project (`japtrcoxhdzgpsfqhxck`).

## 1. Current wizard — exact step order and fields, post-R2

**Confirmed: the wizard is currently 4 steps, matching R2's report — not 5.** Audit 9's 5-step finding (pre-R2) is now stale; R2's claimed removal is accurate and verified directly in the live file, not just trusted from the prior report.

`WIZARD_STEPS` — [wizardOptions.ts:65](src/constants/wizardOptions.ts:65):
```ts
export const WIZARD_STEPS = ["1. Need", "2. Parties", "3. Context", "4. Validation"];
```
`LAST_STEP = 3` — [WizardSection.tsx:69](src/components/WizardSection.tsx:69). No "Verification" step, no `reviewType` field anywhere in the `Form` type ([WizardSection.tsx:32-48](src/components/WizardSection.tsx:32)) or `EMPTY_FORM` ([:50-66](src/components/WizardSection.tsx:50)).

**Step 0 — "Need"** ([WizardSection.tsx:353-411](src/components/WizardSection.tsx:353)):
- Document type — `<select>`, `form.documentType` ([:359-386](src/components/WizardSection.tsx:359)), options from `DOCUMENT_TYPES` ([:366](src/components/WizardSection.tsx:366)), each option labeled with its Standard/Premium tier from `DOCUMENT_TYPE_IS_PREMIUM`.
- Main jurisdiction — `<select>`, `form.jurisdiction` ([:387-399](src/components/WizardSection.tsx:387)), options from `jurisdictionOptions` (either `JURISDICTIONS` or the dashboard client's `allowedJurisdictions`, see below).
- Objective — `<textarea>`, `form.objective` ([:400-408](src/components/WizardSection.tsx:400)).

**Step 1 — "Parties"** ([WizardSection.tsx:413-480](src/components/WizardSection.tsx:413)):
- Party A name — `form.partyA` ([:418-425](src/components/WizardSection.tsx:418)).
- Party B name — `form.partyB` ([:426-433](src/components/WizardSection.tsx:426)).
- Party A country — `<select>`, `form.partyACountry` ([:434-446](src/components/WizardSection.tsx:434)), options from `jurisdictionOptions`.
- Party B country — `<select>`, `form.partyBCountry` ([:447-459](src/components/WizardSection.tsx:447)), options from `jurisdictionOptions`.
- Effective date — `form.effectiveDate`, `type="date"` ([:460-467](src/components/WizardSection.tsx:460)).
- Duration — `form.duration` ([:469-477](src/components/WizardSection.tsx:469)).

**Step 2 — "Context"** ([WizardSection.tsx:482-569](src/components/WizardSection.tsx:482)):
- Language — `<select>`, `form.language` ([:487-498](src/components/WizardSection.tsx:487)), options from `languageOptions`.
- Relationship type — `<select>`, `form.relationshipType` ([:499-511](src/components/WizardSection.tsx:499)), options from `RELATIONSHIP_TYPES`.
- Amount — `form.amount` ([:512-520](src/components/WizardSection.tsx:512)).
- Payment terms — `form.paymentTerms` ([:521-529](src/components/WizardSection.tsx:521)).
- Business context — `<textarea>`, `form.businessContext` ([:530-538](src/components/WizardSection.tsx:530)).
- Clauses — checkbox list, `selectedClauses`, options from `CLAUSES` ([:539-553](src/components/WizardSection.tsx:539)).
- Notes — `<textarea>`, `form.notes` ([:554-562](src/components/WizardSection.tsx:554)).

**Step 3 (`LAST_STEP`) — "Validation"** ([WizardSection.tsx:571-713](src/components/WizardSection.tsx:571)): no new input fields. Read-only summary of prior steps (`summary` array, [:280-313](src/components/WizardSection.tsx:280) — no `reviewType` row, confirmed removed), optional "first document free" price line ([:629-637](src/components/WizardSection.tsx:629)), a confirmation checkbox (`confirmChecked`), a "Preview draft" client-side-only action (`handleGenerate`/`buildPreview`, no network call), then submit — which for dashboard mode inserts the row and immediately calls `create-document-checkout` ([:233-278](src/components/WizardSection.tsx:233)), redirecting to Stripe (R2 behavior, unchanged by this audit).

**Document type vs. jurisdiction order**: both fields live in the **same step (Step 0, "Need")**. Document type is rendered first ([:358-386](src/components/WizardSection.tsx:358)), jurisdiction second ([:387-399](src/components/WizardSection.tsx:387)), in the same `jw-form-grid` — they are not on separate steps currently, and document type currently precedes jurisdiction in DOM/tab order.

### Jurisdiction appears in three separate fields, not one

1. **Main jurisdiction** — Step 0, `form.jurisdiction`, a single top-level jurisdiction for the document ([:387-399](src/components/WizardSection.tsx:387)).
2. **Party A country** — Step 1, `form.partyACountry` ([:434-446](src/components/WizardSection.tsx:434)).
3. **Party B country** — Step 1, `form.partyBCountry` ([:447-459](src/components/WizardSection.tsx:447)).

All three pull their option list from the same `jurisdictionOptions` array ([:195](src/components/WizardSection.tsx:195)), but they are three independent form fields — a client can (and the form allows) select a different "main jurisdiction" than either party's country, with no cross-validation between them.

### `catalog_id` mapping — document type only, no jurisdiction involvement

`DOCUMENT_TYPE_TO_CATALOG_ID` — [wizardOptions.ts:27-34](src/constants/wizardOptions.ts:27):
```ts
export const DOCUMENT_TYPE_TO_CATALOG_ID: Record<string, string> = {
  "Service agreement": "service_agreement",
  "Sales agreement": "sales_agreement",
  "Partnership agreement": "partnership_agreement",
  "NDA – Confidentiality": "nda_confidentiality",
  "Terms & Conditions": "terms_and_conditions",
  "Freelance agreement": "freelance_agreement",
};
```
It is a flat `documentType string → catalog id` lookup. Used at submit time as `DOCUMENT_TYPE_TO_CATALOG_ID[form.documentType] ?? null` ([WizardSection.tsx:235](src/components/WizardSection.tsx:235)) — `form.jurisdiction` plays no role in resolving `catalog_id` at all. There is no jurisdiction-aware branching anywhere in this mapping or its call site.

## 2. Billing/Account page — current state and navigation

### Routes/files under "My Account" / billing
- [src/routes/dashboard/account.tsx](src/routes/dashboard/account.tsx) — "My Account" page (profile form + subscription summary card).
- [src/routes/dashboard/billing.tsx](src/routes/dashboard/billing.tsx) — the actual Billing page (current plan, usage, change-plan grid, add-ons, invoices).

These are two separate route files/pages, not one.

### Navigation to Billing
There is **no direct sidebar link** to `/dashboard/billing`. [src/client/components/ClientSidebar.tsx](src/client/components/ClientSidebar.tsx)'s `navItems` ([:6-12](src/client/components/ClientSidebar.tsx:6)) lists only Dashboard, New Document, My Documents, Verification, Account — Billing is absent from the sidebar entirely. It's reachable only via:
- [dashboard/account.tsx:176](src/routes/dashboard/account.tsx:176) — "Choose a plan →" link (no-plan state).
- [dashboard/account.tsx:213](src/routes/dashboard/account.tsx:213) — "Manage billing →" link (has-plan state).
- [dashboard/index.tsx:67](src/routes/dashboard/index.tsx:67) — "Upgrade →" / "Choose a plan →" link on the dashboard overview's plan quota card.

[ClientTopBar.tsx:9](src/client/components/ClientTopBar.tsx:9) has a page-title mapping entry for `/dashboard/billing` (so the top bar shows the right title if a client lands there), confirming the route is still registered/live, just not directly linked from the sidebar.

### What currently renders on the Billing page — real vs. dead
All sections in [billing.tsx](src/routes/dashboard/billing.tsx) are functionally wired (not stubs), reading from real data sources:
- **Current plan** ([:167-231](src/routes/dashboard/billing.tsx:167)) — real: reads `user.plan`, live pricing via `fetchPlans()`/`formatAmount()` (Phase 10's real `plans` table), renewal date from `user.current_period_end`, "Manage subscription" button calls the real `create-billing-portal-session` edge function.
- **Usage this cycle** ([:234-263](src/routes/dashboard/billing.tsx:234)) — real: `QuotaBar` driven by live `docs_used_standard`/`docs_quota_standard` etc.
- **Change plan grid** ([:266-339](src/routes/dashboard/billing.tsx:266)) — real: "Choose"/"Upgrade"/"Downgrade" buttons call the real `create-checkout-session` edge function (subscription Stripe Checkout); "Contact us" opens the real `EnterpriseInquiryModal`.
- **Add-ons grid** ([:37-46](src/routes/dashboard/billing.tsx:37), rendered [:342-359](src/routes/dashboard/billing.tsx:342)) — **dead/decorative**: `ADDONS` is a hardcoded local array (label/price/icon only), and its "Add" button ([:355](src/routes/dashboard/billing.tsx:355)) has no `onClick` handler at all — it does nothing when clicked.
- **Invoice history** ([:362-422](src/routes/dashboard/billing.tsx:362)) — real: live Stripe invoices via `callListInvoices()`, with working Download/View buttons for PDF/hosted invoice URLs.

So: everything except the add-ons grid is real and functional — this is a fully live subscription-management page, not legacy scaffolding, even though R2/R3 made the underlying subscription model largely bypassable (per-document payment doesn't require a plan at all anymore).

### Other dependencies on this page/route existing

1. **Two Stripe edge functions redirect straight back to `/dashboard/billing` on completion**, and would dead-end if the route were removed without also updating them:
   - `create-checkout-session` (subscription Stripe Checkout) — success/cancel URLs both hardcoded to `/dashboard/billing?checkout=...` ([supabase/functions/create-checkout-session/index.ts:101-102](supabase/functions/create-checkout-session/index.ts:101)).
   - `create-billing-portal-session` — `return_url` hardcoded to `/dashboard/billing` ([supabase/functions/create-billing-portal-session/index.ts:56](supabase/functions/create-billing-portal-session/index.ts:56)).
2. **`billing.tsx` is also a shared module, not just a page** — several other files import constants/types defined *in* this route file rather than a dedicated shared module:
   - `PLAN_NAMES`, `PLAN_KEYS`, `LocalePlan` are all `export`ed from [billing.tsx](src/routes/dashboard/billing.tsx:26-35).
   - Imported by [ClientSidebar.tsx:4](src/client/components/ClientSidebar.tsx:4) (`PLAN_NAMES`, used to show the client's plan name in the sidebar footer regardless of which page they're on).
   - Imported by [admin/clients.tsx:7](src/routes/admin/clients.tsx:7) and [admin/plans.tsx:5](src/routes/admin/plans.tsx:5) (`PLAN_KEYS`, `PLAN_NAMES`, `LocalePlan`).
   - This means hiding/removing the billing *route* without extracting these exports first would break the sidebar and two admin pages' imports.
3. The three "navigate to billing" links above (account.tsx ×2, dashboard/index.tsx ×1) would need updating/removal in the same pass as hiding the page, or they'd become dead links.

## 3. Jurisdiction list — current source

**`JURISDICTIONS`** (flat 8-country array, [wizardOptions.ts:36-45](src/constants/wizardOptions.ts:36): France, Morocco, Spain, Tunisia, UAE, United Kingdom, United States, Algeria) **is still the sole source used everywhere** — confirmed via a codebase-wide search, no parallel or newer jurisdiction list exists. Consumers:
- [WizardSection.tsx:195](src/components/WizardSection.tsx:195) — public-mode fallback for `jurisdictionOptions`.
- [dashboard/new.tsx:35](src/routes/dashboard/new.tsx:35) — fallback for `allowedJurisdictions` while `planRows` is still loading.
- [dashboard/account.tsx:248](src/routes/dashboard/account.tsx:248) — client's own "choosable jurisdiction" picker (filtered to exclude the plan's `fixed_jurisdictions`).
- [admin/clients.tsx:303](src/routes/admin/clients.tsx:303) — admin's jurisdiction-override picker for a client.

Note: for an authenticated dashboard client, the wizard's actual jurisdiction options are `effectiveJurisdictions(user.selected_jurisdictions, user.jurisdiction_override, planRow.fixed_jurisdictions)` ([dashboard/new.tsx:33-35](src/routes/dashboard/new.tsx:33)) — a subscription-plan-entitlement computation that still gates jurisdiction choice today, layered on top of the flat `JURISDICTIONS` list as its ultimate source pool.

**`document_catalog.jurisdictions`** — confirmed via live query against all 7 rows:
```
freelance_agreement        | jurisdictions: null | languages: null
it_development_agreement   | jurisdictions: null | languages: null
nda_confidentiality        | jurisdictions: null | languages: null
partnership_agreement      | jurisdictions: null | languages: null
sales_agreement            | jurisdictions: null | languages: null
service_agreement          | jurisdictions: null | languages: null
terms_and_conditions       | jurisdictions: null | languages: null
```
**Still entirely null/unused for every row** — no per-document jurisdiction/language restriction data has been populated since R1 seeded the table with this column reserved-but-empty.
