# AUDIT 9 — Full Current-State Inventory

Purpose: precise, code-verified facts about the current JurisWoo implementation, to be compared separately against a new designer brief (free-text intake → AI recommendation → per-document dynamic questionnaire → pay-per-document → optional post-generation review). No recommendations, no proposals, no comparison commentary — findings only, with file/line references throughout.

---

## 1. Client wizard — exact current structure

### 1.1 Wizard steps and fields

`WIZARD_STEPS`, [src/constants/wizardOptions.ts:49](src/constants/wizardOptions.ts:49):

```
["1. Need", "2. Parties", "3. Context", "4. Verification", "5. Validation"]
```

Rendered as step pills at [src/components/WizardSection.tsx:355-366](src/components/WizardSection.tsx:355). `LAST_STEP = 4` ([WizardSection.tsx:71](src/components/WizardSection.tsx:71)).

- **Step 0 — "Need"** ([WizardSection.tsx:378-449](src/components/WizardSection.tsx:378))
  - `documentType` — select, sourced from `DOCUMENT_TYPES` ([:384-424](src/components/WizardSection.tsx:384))
  - `jurisdiction` — select, sourced from `jurisdictionOptions` ([:425-437](src/components/WizardSection.tsx:425))
  - `objective` — textarea ([:438-447](src/components/WizardSection.tsx:438))

- **Step 1 — "Parties"** ([:451-518](src/components/WizardSection.tsx:451))
  - `partyA` — text ([:456-463](src/components/WizardSection.tsx:456))
  - `partyB` — text ([:464-471](src/components/WizardSection.tsx:464))
  - `partyACountry` — select ([:472-484](src/components/WizardSection.tsx:472))
  - `partyBCountry` — select ([:485-497](src/components/WizardSection.tsx:485))
  - `effectiveDate` — date input ([:498-506](src/components/WizardSection.tsx:498))
  - `duration` — text ([:507-515](src/components/WizardSection.tsx:507))

- **Step 2 — "Context"** ([:520-607](src/components/WizardSection.tsx:520))
  - `language` — select, from `languageOptions` ([:525-536](src/components/WizardSection.tsx:525))
  - `relationshipType` — select, from `RELATIONSHIP_TYPES` ([:537-549](src/components/WizardSection.tsx:537))
  - `amount` — text ([:550-558](src/components/WizardSection.tsx:550))
  - `paymentTerms` — text ([:559-567](src/components/WizardSection.tsx:559))
  - `businessContext` — textarea ([:568-576](src/components/WizardSection.tsx:568))
  - `clauses` — checkbox list, from `CLAUSES`, default-checked via `DEFAULT_CLAUSES` ([:577-591](src/components/WizardSection.tsx:577))
  - `notes` — textarea ([:592-600](src/components/WizardSection.tsx:592))

- **Step 3 — "Verification"** ([:609-658](src/components/WizardSection.tsx:609)) — single field, `reviewType` (see §1.3).

- **Step 4 — "Validation"** ([:660-798](src/components/WizardSection.tsx:660)) — no new input fields. Read-only summary of prior steps ([:299-333](src/components/WizardSection.tsx:299)), optional "first document free" price line ([:714-722](src/components/WizardSection.tsx:714)), a confirmation checkbox `confirmChecked` ([:723-730](src/components/WizardSection.tsx:723)), a client-side-only "Preview draft" action (`handleGenerate`, [:224-238](src/components/WizardSection.tsx:224), builds a text preview via `buildPreview()`, [:141-167](src/components/WizardSection.tsx:141) — no network call), then the actual "Submit for review" button.

This is a **fixed 5-step wizard with a static field set** — no dynamic/conditional questionnaire logic exists per document type. Every field above is shown regardless of the selected `documentType`.

### 1.2 Document type — fixed dropdown, full current contents

Confirmed: `DOCUMENT_TYPES` is a hardcoded array, [src/constants/wizardOptions.ts:1-8](src/constants/wizardOptions.ts:1):

```ts
export const DOCUMENT_TYPES = [
  "Service agreement",
  "Sales agreement",
  "Partnership agreement",
  "NDA – Confidentiality",
  "Terms & Conditions",
  "Freelance agreement",
];
```

Rendered as a plain `<select>` via `.map()` over this array ([WizardSection.tsx:391-398](src/components/WizardSection.tsx:391)) — no other source of document types exists in the wizard.

A companion standard/premium map exists, [wizardOptions.ts:13-20](src/constants/wizardOptions.ts:13):

```ts
export const DOCUMENT_TYPE_IS_PREMIUM: Record<string, boolean> = {
  "Service agreement": false,
  "Sales agreement": false,
  "Partnership agreement": true,
  "NDA – Confidentiality": false,
  "Terms & Conditions": false,
  "Freelance agreement": false,
};
```

Code comment directly above it ([:10-12](src/constants/wizardOptions.ts:10)) states this split is a "placeholder … pending client confirmation," used only to route quota checks (standard vs. premium counters).

### 1.3 `review_type` / "Local verification" — current state

Exists, unchanged in kind from prior audits, still chosen **before generation**. Typed as `ReviewType` in [src/shared/types/document.ts:29](src/shared/types/document.ts:29):

```ts
export type ReviewType = 'included' | 'extra_requested' | 'none';
```

Default in `EMPTY_FORM`: `reviewType: "included"` ([WizardSection.tsx:68](src/components/WizardSection.tsx:68)).

Presented at Step 3 ("Verification") as three radio options, `name="reviewType"` ([WizardSection.tsx:609-658](src/components/WizardSection.tsx:609)):
1. `included` — [:614-625](src/components/WizardSection.tsx:614)
2. `extra_requested` — [:627-638](src/components/WizardSection.tsx:627)
3. `none` — [:640-651](src/components/WizardSection.tsx:640)

A transparency notice box follows at [:653-656](src/components/WizardSection.tsx:653). The chosen value is written to `document_requests.review_type` on submit (§1.4).

**Known gap, present in code comments** ([src/shared/types/document.ts:20-27](src/shared/types/document.ts:20)): `'none'` was meant to skip the internal lawyer review queue entirely, but the current transition graph (§ backend / edge functions section) has no direct `submitted → delivered` path through `document-transition`; every document normally goes assign → in_review → approve → deliver. The actual auto-deliver path for `review_type: 'none'` is implemented directly inside `generate-document` (not `document-transition`) — see §2.2/§2.4 below — so `'none'` documents **do** currently reach `delivered` automatically at generation time, bypassing the lawyer queue, per [supabase/functions/generate-document/index.ts:306](supabase/functions/generate-document/index.ts:306).

### 1.4 Exact current submit sequence

Handler: `handleSubmitForReview`, [WizardSection.tsx:240-290](src/components/WizardSection.tsx:240). Reachable only from the "Submit for review" button shown when `currentStep === LAST_STEP && genState === "preview"` ([:853-860](src/components/WizardSection.tsx:853)) — i.e. only after the client has clicked "Preview draft" (client-side only, no network call).

Sequence:
1. **Insert row into `document_requests`** ([:242-266](src/components/WizardSection.tsx:242)) — columns include `client_id`, `document_type`, `jurisdiction`, party/context fields, `review_type: form.reviewType`, `is_premium: isPremiumDoc`.
2. On insert error: sets `submitError`, stops — no generation call. ([:268-271](src/components/WizardSection.tsx:268))
3. On success: sets `submittedDocId`, `genState("submitted")`, calls `auth.onSubmitted?.()`. ([:272-275](src/components/WizardSection.tsx:272))
4. **Immediately invokes `generate-document`** via `generateDocument(data.id)` ([:277-278](src/components/WizardSection.tsx:277); [src/shared/lib/generateDocument.ts:8-19](src/shared/lib/generateDocument.ts:8), which calls `supabase.functions.invoke('generate-document', { body: { documentId } })`). **No payment or checkout step occurs between the insert and this call.**
5. Result handling updates `finalStatus`/`generateError` accordingly. ([:279-285](src/components/WizardSection.tsx:279))

Explicit code comments confirm this is by design: [WizardSection.tsx:180-183](src/components/WizardSection.tsx:180) — "Phase 5: generate-document runs as part of the same submit action, not a separate user-facing step" — and [src/shared/lib/generateDocument.ts:10-12](src/shared/lib/generateDocument.ts:10) — "Called once, right after the Phase 3 insert succeeds, as part of the same submit action (not a separate user-facing step)."

**Confirmed: the payment-gating pattern built for add-ons is NOT wired into the main document flow.** `WizardSection.tsx` contains no import of `src/shared/lib/billing.ts`, no reference to `create-checkout-session`, and no `create-addon-checkout` function exists anywhere in the repo (see §6). The wizard's only quota-adjacent element is a plain outbound link to `WP_LINKS.addOn` ([WizardSection.tsx:791](src/components/WizardSection.tsx:791)), which resolves to the static URL `"https://juriswoo.com/contact"` ([src/constants/wpLinks.ts:7](src/constants/wpLinks.ts:7)) — not a checkout call or a code path that gates generation.

---

## 2. Backend — exact current schema and status model

### 2.1 `document_requests` — full current schema

Created in [supabase/migrations/20260825094658_phase3_document_requests_status_history.sql:16-56](supabase/migrations/20260825094658_phase3_document_requests_status_history.sql), altered by two later migrations.

| Column | Type | Default / constraint | Origin |
|---|---|---|---|
| `id` | uuid | PK, `default gen_random_uuid()` | `...094658.sql:17` |
| `client_id` | uuid | `not null`, FK → `profiles(id)` **`on delete restrict`** | created `...094658.sql:18` (was `on delete cascade`); changed to `restrict` by `20260826041559_phase7_fix_document_requests_client_fk_restrict.sql:8-14` |
| `assigned_lawyer_id` | uuid | FK → `lawyers(id)`, nullable | `...094658.sql:19` |
| `document_type` | text | `not null` | `...094658.sql:22` |
| `jurisdiction` | text | `not null` | `...094658.sql:23` |
| `objective` | text | nullable | `...094658.sql:24` |
| `party_a_name` | text | nullable | `...094658.sql:27` |
| `party_a_country` | text | nullable | `...094658.sql:28` |
| `party_b_name` | text | nullable | `...094658.sql:29` |
| `party_b_country` | text | nullable | `...094658.sql:30` |
| `relationship_type` | text | nullable | `...094658.sql:31` |
| `contract_date` | date | nullable | `...094658.sql:34` |
| `duration` | text | nullable | `...094658.sql:35` |
| `amount` | numeric | nullable | `...094658.sql:36` |
| `payment_terms` | text | nullable | `...094658.sql:37` |
| `language` | text | nullable | `...094658.sql:38` |
| `business_context` | text | nullable | `...094658.sql:39` |
| `clauses` | jsonb | `default '[]'::jsonb` | `...094658.sql:40` |
| `notes` | text | nullable | `...094658.sql:41` |
| `review_type` | text | `not null default 'included'` (documented `included \| extra_requested \| none`; **no DB CHECK constraint**) | `...094658.sql:44` |
| `generated_draft` | text | nullable | `...094658.sql:47` |
| `is_premium` | boolean | `not null default false` | `...094658.sql:48` |
| `status` | text | `not null default 'submitted'`, `check (status in ('submitted','in_review','approved','rejected','escalated','delivered'))` | `...094658.sql:51-52` |
| `created_at` | timestamptz | `not null default now()` | `...094658.sql:54` |
| `updated_at` | timestamptz | `not null default now()` | `...094658.sql:55` |
| `review_notes` | text | nullable | added `20260825101148_phase4_review_notes_and_transition_rpc.sql:9` |
| `model_used` | text | nullable (documented `luna \| terra \| template_fallback`; **no CHECK constraint**) | added `20260825105104_phase5_model_used_quota_and_transition_extend.sql:8-9` |

RLS enabled ([`...094658.sql:58`](supabase/migrations/20260825094658_phase3_document_requests_status_history.sql:58)); policies at `:75-113` — client select/insert own, lawyer select/update own, admin select-only (**no admin update policy, no delete policy for anyone**). No migration after Phase 7 touches this table's columns.

### 2.2 `document_requests.status` — every value actually used in code

DB CHECK constraint (`...094658.sql:52`, never altered since): `'submitted' | 'in_review' | 'approved' | 'rejected' | 'escalated' | 'delivered'` — 6 values.

Code-level occurrences of these literals:
- [supabase/functions/document-transition/index.ts:49-53](supabase/functions/document-transition/index.ts:49) — transition graph (see §2.5).
- [supabase/functions/generate-document/index.ts:287](supabase/functions/generate-document/index.ts:287) — guards generation to only run when `doc.status === "submitted"` and `generated_draft === null`.
- [generate-document/index.ts:306](supabase/functions/generate-document/index.ts:306) — `const toStatus = doc.review_type === "none" ? "delivered" : "submitted";`
- [src/shared/lib/dbRows.ts:52](src/shared/lib/dbRows.ts:52) — `RequestStatus` union: identical 6 values.
- [dbRows.ts:91, 96](src/shared/lib/dbRows.ts:91) — terminal-status / delivered-date checks against the same 6 values.
- [src/shared/types/document.ts:6-18](src/shared/types/document.ts:6) — the broader `DocStatus` union comment explicitly states the real table "only ever produces" the 6 values above, but the type itself retains 4 extra legacy/mock-only members (`received`, `generating`, `generated`, `pending_review`) kept "for old demo/seed data on file" — these are never written to the real table.

**Conclusion:** the live status vocabulary is exactly the 6 CHECK-constraint values. No other literal (e.g. `ai_generated`, `lawyer_review`, `completed`) is ever assigned to `document_requests.status` anywhere in `supabase/functions/`, `src/`, or `supabase/migrations/`.

### 2.3 `plans` — full current schema and seed data

Created [supabase/migrations/20260826073910_phase10_plans_table.sql:1-14](supabase/migrations/20260826073910_phase10_plans_table.sql:1); extended by [20260826080000_phase11_plans_entitlements.sql:16-19](supabase/migrations/20260826080000_phase11_plans_entitlements.sql:16).

| Column | Type | Default/constraint |
|---|---|---|
| `id` | text | PK (`essential\|business\|premium\|enterprise`, comment only) |
| `display_name` | text | `not null` |
| `stripe_product_id` | text | `not null` |
| `stripe_price_id` | text | `not null` |
| `amount_cents` | int | nullable (null = enterprise custom) |
| `currency` | text | `not null default 'eur'` |
| `interval` | text | `not null default 'month'` |
| `quota_standard` | int | `not null` |
| `quota_premium` | int | `not null` |
| `self_serve_checkout` | boolean | `not null default true` |
| `active` | boolean | `not null default true` |
| `updated_at` | timestamptz | `not null default now()` |
| `allowed_languages` | jsonb | `not null default '[]'::jsonb` — added Phase 11 |
| `fixed_jurisdictions` | jsonb | `not null default '[]'::jsonb` — added Phase 11 |
| `choosable_jurisdiction_count` | int | `not null default 0` — added Phase 11 |

RLS: enabled; `plans_select_anyone` (anon+authenticated); `plans_admin_update` (admin-only update).

Seed INSERT ([`...073910.sql:45-50`](supabase/migrations/20260826073910_phase10_plans_table.sql:45)):

```sql
insert into public.plans (id, display_name, stripe_product_id, stripe_price_id, amount_cents, currency, interval, quota_standard, quota_premium, self_serve_checkout, active)
values
  ('essential', 'Essential', 'prod_V8rO80nOwoZAg0', 'price_1U8ZfqR9zg2xXfrL2shNmiHH', 4900, 'eur', 'month', 2, 0, true, true),
  ('business', 'Business', 'prod_V8rPXl3ocejZv9', 'price_1U8ZguR9zg2xXfrL0yoESJWs', 14900, 'eur', 'month', 6, 2, true, true),
  ('premium', 'Premium', 'prod_V8rQ5x7qvGrjy4', 'price_1U8ZheR9zg2xXfrLFpvQD5qe', 34900, 'eur', 'month', 12, 6, true, true),
  ('enterprise', 'Enterprise', 'prod_V8rYLcfBgZpYBH', 'price_1U8Zp5R9zg2xXfrLvHIHXZ5t', null, 'eur', 'month', 50, 50, false, true);
```

Entitlement columns backfilled by per-row UPDATE ([`20260826080000_phase11_plans_entitlements.sql:21-43`](supabase/migrations/20260826080000_phase11_plans_entitlements.sql:21)):

```sql
-- essential
allowed_languages = '["French"]', fixed_jurisdictions = '["France"]', choosable_jurisdiction_count = 0

-- business
allowed_languages = '["French", "English"]', fixed_jurisdictions = '["France"]', choosable_jurisdiction_count = 2

-- premium
allowed_languages = '["French", "English", "Arabic"]',
fixed_jurisdictions = '["France", "Spain", "Algeria", "Tunisia", "UAE", "United Kingdom", "United States"]',
choosable_jurisdiction_count = 0

-- enterprise
allowed_languages = '["French", "English", "Arabic"]', fixed_jurisdictions = '[]', choosable_jurisdiction_count = 0
```

All 4 rows currently exist with the values above (INSERT + corresponding UPDATE combined). No migration after `20260826080000` touches `plans`.

### 2.4 `profiles` — full current schema

Created [supabase/migrations/20260825091159_phase2_profiles_lawyers_schema.sql:17-31](supabase/migrations/20260825091159_phase2_profiles_lawyers_schema.sql:17), altered by four later migrations.

| Column | Type | Current default/constraint | Most recent change |
|---|---|---|---|
| `id` | uuid | PK, FK → `auth.users(id) on delete cascade` | `...091159.sql:18` |
| `name` | text | `not null` | `...091159.sql:19` |
| `email` | text | `not null` | `...091159.sql:20` |
| `company` | text | nullable | `...091159.sql:21` |
| `country` | text | nullable | `...091159.sql:22` |
| `plan` | text | nullable, no default (was `not null default 'essential'`), `check (plan in ('essential','business','premium','enterprise'))` still active | default/not-null dropped by `20260826065116_fix_signup_no_free_plan_schema.sql:7-9` |
| `docs_used_standard` | int | `not null default 0` | `...091159.sql:25` |
| `docs_used_premium` | int | `not null default 0` | `...091159.sql:26` |
| `docs_quota_standard` | int | `not null default 0` (was `default 2`) | changed by `...065116.sql:12` |
| `docs_quota_premium` | int | `not null default 0` | `...065116.sql:13` |
| `created_at` | timestamptz | `not null default now()` | `...091159.sql:29` |
| `updated_at` | timestamptz | `not null default now()` | `...091159.sql:30` |
| `status` | text | `not null default 'active'`, `check (status in ('active','deactivated'))` | added `20260826041618_phase7_profiles_status_column.sql:3-5` |
| `stripe_customer_id` | text | nullable, `unique` | added `20260826060713_phase9_stripe_billing_columns.sql:2,9-10` |
| `stripe_subscription_id` | text | nullable | added `...060713.sql:3` |
| `subscription_status` | text | nullable | added `...060713.sql:4` |
| `current_period_end` | timestamptz | nullable | added `...060713.sql:5` |
| `selected_jurisdictions` | jsonb | `not null default '[]'::jsonb` | added `20260826080500_phase11_profiles_jurisdictions.sql:19` |
| `jurisdiction_override` | jsonb | nullable | added `...080500.sql:20` |

**No `bonus_docs_*` columns exist anywhere in the schema** — confirmed by repo-wide grep across all migrations; the term does not appear.

Column-write protection: trigger `enforce_profile_column_restrictions` (latest version [`20260826080500_phase11_profiles_jurisdictions.sql:25-49`](supabase/migrations/20260826080500_phase11_profiles_jurisdictions.sql:25)) blocks non-admin/non-service-role writes to `plan, docs_used_standard, docs_used_premium, docs_quota_standard, docs_quota_premium, stripe_customer_id, stripe_subscription_id, subscription_status, current_period_end, jurisdiction_override`. `selected_jurisdictions` is deliberately excluded from this blocklist (freely client-editable) but separately validated by trigger `enforce_selected_jurisdictions` ([`20260826080600_phase11_fix_selected_jurisdictions_insert.sql:8-54`](supabase/migrations/20260826080600_phase11_fix_selected_jurisdictions_insert.sql:8)), which caps its length at `plans.choosable_jurisdiction_count` and forbids overlap with `plans.fixed_jurisdictions`.

### 2.5 Edge functions — current request shape and behavior

Exactly 8 edge functions are deployed (confirmed via directory listing of `supabase/functions/`): `admin-client-account`, `admin-lawyer-account`, `create-billing-portal-session`, `create-checkout-session`, `document-transition`, `generate-document`, `list-invoices`, `stripe-webhook`. **`create-addon-checkout` does not exist** (see §6).

**`admin-client-account`** ([supabase/functions/admin-client-account/index.ts](supabase/functions/admin-client-account/index.ts))
Request: `{ action: "deactivate" | "reactivate", payload: { clientId } }` ([:8-15,57,60](supabase/functions/admin-client-account/index.ts:8)). Admin-only (role check [:45-49](supabase/functions/admin-client-account/index.ts:45)). Sets `profiles.status` to `deactivated`/`active` ([:73-79](supabase/functions/admin-client-account/index.ts:73)) and bans/unbans the auth user via `admin.auth.admin.updateUserById` ([:84-87](supabase/functions/admin-client-account/index.ts:84)). Does not touch `document_requests`/`status_history`. Does not accept or write any client profile fields (name/email/company/etc.) — see §4.2.

**`admin-lawyer-account`** ([supabase/functions/admin-lawyer-account/index.ts](supabase/functions/admin-lawyer-account/index.ts))
Request: `{ action: "create"|"provision"|"deactivate"|"reactivate", payload: { name?, email?, specialization?, jurisdictions?, languages?, lawyerId? } }` ([:7-19,82](supabase/functions/admin-lawyer-account/index.ts:7)). Admin-only. `create` generates a random temp password, creates a Supabase auth user (`must_change_password: true`), inserts a `lawyers` row, rolls back the auth user on failure ([:87-125](supabase/functions/admin-lawyer-account/index.ts:87)). `provision` creates login for an existing lawyer row lacking `auth_user_id` ([:127-163](supabase/functions/admin-lawyer-account/index.ts:127)). `deactivate`/`reactivate` toggle `lawyers.status` and ban/unban the auth user ([:165-192](supabase/functions/admin-lawyer-account/index.ts:165)).

**`create-billing-portal-session`** ([supabase/functions/create-billing-portal-session/index.ts](supabase/functions/create-billing-portal-session/index.ts))
Request: no body — only `Authorization` and `origin` headers ([:23,53](supabase/functions/create-billing-portal-session/index.ts:23)). Looks up `profiles.stripe_customer_id` for the caller ([:41-46](supabase/functions/create-billing-portal-session/index.ts:41)); 404 if none. Creates a Stripe Billing Portal session, returns `{ url }`. Does not create charges.

**`create-checkout-session`** ([supabase/functions/create-checkout-session/index.ts](supabase/functions/create-checkout-session/index.ts))
Request: `{ plan: string }` ([:45,51](supabase/functions/create-checkout-session/index.ts:45)). Looks up the `plans` row by id, rejects if `self_serve_checkout = false` regardless of which plan ([:63-68](supabase/functions/create-checkout-session/index.ts:63)). Creates/reuses a Stripe customer, then **always creates a Checkout Session in `mode: "subscription"`** ([:97-104](supabase/functions/create-checkout-session/index.ts:97)) using `planRow.stripe_price_id`. No `mode: "payment"` branch exists anywhere in this file. Returns `{ url }`.

**`document-transition`** ([supabase/functions/document-transition/index.ts](supabase/functions/document-transition/index.ts))
Request: `{ documentId, action, payload: { lawyerId?, draftText?, reviewNotes?, reason? } }` ([:14-32,97](supabase/functions/document-transition/index.ts:14)). Full behavior in §2.6/§5.1.

**`generate-document`** ([supabase/functions/generate-document/index.ts](supabase/functions/generate-document/index.ts))
Request: `{ documentId }` ([:263,269-270](supabase/functions/generate-document/index.ts:263)). Requires caller to be the document's `client_id` ([:284-286](supabase/functions/generate-document/index.ts:284)) and `status === "submitted"` with `generated_draft === null` ([:287-289](supabase/functions/generate-document/index.ts:287)). Calls RPC `increment_quota_and_check` to atomically check/consume quota — returns 403 "Quota exceeded... purchase an add-on" if exhausted ([:291-298](supabase/functions/generate-document/index.ts:291)) — the add-on referenced here does not exist in code (§6). Generates via OpenAI, model `gpt-5.6-terra` (premium) or `gpt-5.6-luna` (standard) based on `is_premium` ([:196](supabase/functions/generate-document/index.ts:196)), with a deterministic template fallback if the API key is missing or calls fail ([:61-92](supabase/functions/generate-document/index.ts:61)). Calls `apply_document_transition` to write the draft + `model_used`, setting status to `delivered` if `review_type === "none"` else back to `submitted` ([:306-323](supabase/functions/generate-document/index.ts:306)), with `p_changed_by: null` (system-initiated, not gated by document-transition's role checks).

**`list-invoices`** ([supabase/functions/list-invoices/index.ts](supabase/functions/list-invoices/index.ts))
Request: `{ clientId? }` — ignored for non-admins, who always get their own invoices; required for admins ([:54,63-66](supabase/functions/list-invoices/index.ts:54)). Returns `{ invoices: [] }` if no Stripe customer exists yet. Lists up to 24 Stripe invoices, mapped to a trimmed shape with plan label resolved from the `plans` table.

**`stripe-webhook`** ([supabase/functions/stripe-webhook/index.ts](supabase/functions/stripe-webhook/index.ts))
Request: raw body + `stripe-signature` header, verified via `stripe.webhooks.constructEventAsync` ([:65-78](supabase/functions/stripe-webhook/index.ts:65)) — no user JWT. Event handling detailed in §3.2.

**`create-addon-checkout`** — confirmed absent. See §6.

### 2.6 `apply_document_transition` — current implementation and allowed graph

Touched by 4 migrations in order: creation ([`20260825101148_phase4_review_notes_and_transition_rpc.sql`](supabase/migrations/20260825101148_phase4_review_notes_and_transition_rpc.sql)), a hardening pass ([`20260825101243_phase4_harden_transition_rpc.sql`](supabase/migrations/20260825101243_phase4_harden_transition_rpc.sql)), a signature extension to 12 params that (per its own comment) accidentally created a second overload ([`20260825105104_phase5_model_used_quota_and_transition_extend.sql:74-118`](supabase/migrations/20260825105104_phase5_model_used_quota_and_transition_extend.sql:74)), and a cleanup migration dropping the stale 10-param overload ([`20260825105140_phase5_drop_old_transition_overload.sql`](supabase/migrations/20260825105140_phase5_drop_old_transition_overload.sql)). No later migration touches it — **the current definition is the 12-param version from `20260825105104`.**

```sql
create or replace function public.apply_document_transition(
  p_document_id uuid, p_to_status text, p_changed_by uuid, p_note text default null,
  p_set_assigned_lawyer boolean default false, p_assigned_lawyer_id uuid default null,
  p_set_draft boolean default false, p_draft_text text default null,
  p_set_review_notes boolean default false, p_review_notes text default null,
  p_set_model_used boolean default false, p_model_used text default null
) returns public.document_requests
language plpgsql security definer set search_path = public as $$
...
  update public.document_requests set
    status = p_to_status,
    assigned_lawyer_id = case when p_set_assigned_lawyer then p_assigned_lawyer_id else assigned_lawyer_id end,
    generated_draft = case when p_set_draft then p_draft_text else generated_draft end,
    review_notes = case when p_set_review_notes then p_review_notes else review_notes end,
    model_used = case when p_set_model_used then p_model_used else model_used end,
    updated_at = now()
  where id = p_document_id returning * into v_row;
  insert into public.status_history (document_request_id, from_status, to_status, changed_by, note)
  values (p_document_id, v_from_status, p_to_status, p_changed_by, p_note);
  return v_row;
$$;
```

Granted only to `service_role` (`revoke ... from public, anon, authenticated`) — callable only from inside edge functions, never directly by a client/lawyer/admin session ([`...105104.sql:120-125`](supabase/migrations/20260825105104_phase5_model_used_quota_and_transition_extend.sql:120)). **The RPC itself performs no transition-graph validation** — it unconditionally sets whatever `p_to_status` it's given; all legality checking happens in the calling edge function.

Allowed transition graph, as enforced entirely in `document-transition/index.ts` ([`TRANSITIONS`, :48-54](supabase/functions/document-transition/index.ts:48)):

```ts
const TRANSITIONS = {
  assign:   { from: ["submitted", "escalated"], to: "in_review" },
  approve:  { from: ["in_review"], to: "approved" },
  reject:   { from: ["in_review"], to: "rejected" },
  escalate: { from: ["in_review"], to: "escalated" },
  deliver:  { from: ["approved"], to: "delivered" },
};
```

| From | Action | To | Role required |
|---|---|---|---|
| `submitted` or `escalated` | `assign` | `in_review` | admin only |
| `in_review` | `approve` | `approved` | assigned lawyer only |
| `in_review` | `reject` (requires `payload.reason`) | `rejected` | assigned lawyer only |
| `in_review` | `escalate` (requires `payload.reason`) | `escalated` | assigned lawyer only |
| `approved` | `deliver` | `delivered` | assigned lawyer only |
| — | `updateDraft` (no status change) | — | assigned lawyer only |
| — | `updateReviewNotes` (no status change) | — | assigned lawyer only |

A separate, out-of-band `submitted → delivered` path exists only inside `generate-document` (not through `document-transition`'s graph/role checks) for `review_type: "none"` documents, using the same RPC with `p_changed_by: null` — see §2.5/§1.3.

---

## 3. Stripe integration — exact current mode

### 3.1 Checkout mode

`create-checkout-session` is hardcoded to `mode: "subscription"` ([supabase/functions/create-checkout-session/index.ts:97-104](supabase/functions/create-checkout-session/index.ts:97)):

```ts
const session = await stripe.checkout.sessions.create({
  mode: "subscription",
  customer: customerId,
  line_items: [{ price: planRow.stripe_price_id, quantity: 1 }],
  success_url: `${origin}/dashboard/billing?checkout=success`,
  cancel_url: `${origin}/dashboard/billing?checkout=cancelled`,
  metadata: { jw_client_id: profile.id, jw_plan: planRow.id },
});
```

Confirmed via repo-wide grep: `stripe.checkout.sessions.create` is called in exactly this one location in the entire repo. **No `mode: "payment"` (one-time) branch exists anywhere.** Only input is `body.plan`, resolved against the `plans` table.

### 3.2 Webhook — every currently handled event type

[supabase/functions/stripe-webhook/index.ts:84](supabase/functions/stripe-webhook/index.ts:84), `switch (event.type)`:

1. **`checkout.session.completed`** ([:85](supabase/functions/stripe-webhook/index.ts:85)) — sets `profiles.plan`, `stripe_subscription_id`, `subscription_status: "active"`, `docs_quota_standard`, `docs_quota_premium` from the matched plan.
2. **`invoice.paid`** ([:113](supabase/functions/stripe-webhook/index.ts:113)) — resets `docs_used_standard`/`docs_used_premium` to 0 and sets `current_period_end` on renewal.
3. **`customer.subscription.updated`** ([:127](supabase/functions/stripe-webhook/index.ts:127)) — updates `subscription_status` always, plus `plan`/quota columns if a matching plan is found; explicitly does **not** reset `docs_used_*` on plan change.
4. **`customer.subscription.deleted`** ([:153](supabase/functions/stripe-webhook/index.ts:153)) — sets `subscription_status: "canceled"` only.
5. **`customer.subscription.created`** ([:167](supabase/functions/stripe-webhook/index.ts:167)) — manual/Enterprise-onboarding path for subscriptions created directly in the Stripe dashboard; skips if the price belongs to a self-serve plan (avoids double-handling checkout.session.completed); matches profile by `stripe_customer_id` or falls back to email match; reads plan/quota from subscription metadata with `plans` table fallback.
6. **`default`** ([:267-270](supabase/functions/stripe-webhook/index.ts:267)) — no-op, unhandled event types intentionally ignored.

No other event branches exist. **Only subscription-mode Stripe checkout/webhook logic exists in code today** — no one-time-payment mode, no add-on price handling anywhere in `create-checkout-session` or `stripe-webhook`.

---

## 4. Admin — exact current surfaces

### 4.1 All admin pages

Routes auto-discovered under `src/routes/admin/` (TanStack Router file-based routing), gated by [src/routes/admin.tsx](src/routes/admin.tsx). Sidebar nav: [src/admin/components/Sidebar.tsx:5-14](src/admin/components/Sidebar.tsx:5).

| Route | File | What it does |
|---|---|---|
| `/admin` | [admin/index.tsx](src/routes/admin/index.tsx) | Dashboard: stat cards (pending/in_review/escalated/delivered counts), "Recent requests" table (5 most recent), active-lawyers grid. Display only, no mutations. |
| `/admin/queue` | [admin/queue/index.tsx](src/routes/admin/queue/index.tsx) | Filterable/sortable table of all documents by status, links to per-document detail. No mutations. |
| `/admin/queue/$id` | [admin/queue/$id.tsx](src/routes/admin/queue/$id.tsx) | Read-only document detail (parties, terms, clauses, draft, review notes) + status-history timeline. Only mutation: lawyer **assignment** (`assign` action), gated to `submitted`/`escalated`/`in_review`. Approve/reject/escalate/deliver are lawyer-only and enforced server-side; no admin override UI exists here. |
| `/admin/clients` | [admin/clients.tsx](src/routes/admin/clients.tsx) | List/search clients with doc counts, quota, plan, subscription status; edit modal (see §4.2); view Stripe invoices; deactivate/reactivate accounts. |
| `/admin/lawyers` | [admin/lawyers.tsx](src/routes/admin/lawyers.tsx) | CRUD for lawyer records: create (via `admin-lawyer-account` action `create`), edit name/email/specialization/jurisdictions/languages (direct table update), provision login (`provision`), deactivate/reactivate (ban/unban). |
| `/admin/escalations` | [admin/escalations.tsx](src/routes/admin/escalations.tsx) | Read-only filtered table of `status === 'escalated'` documents, links into queue detail. No mutations. |
| `/admin/enterprise-inquiries` | [admin/enterprise-inquiries.tsx](src/routes/admin/enterprise-inquiries.tsx) | Lists `enterprise_inquiries` rows (contact-form submissions). Only mutation: status dropdown (`new`/`contacted`/`closed`). |
| `/admin/plans` | [admin/plans.tsx](src/routes/admin/plans.tsx) | Read-only display of `plans` table rows, mirroring the client billing page. Explicit code comment: no edit UI, no edge function — price changes are a manual Stripe dashboard + manual SQL action today. |
| `/admin/settings` | [admin/settings.tsx](src/routes/admin/settings.tsx) | The logged-in admin's own profile display + change-password form. Not client/lawyer management. |

No other admin route files exist. All 9 routes above (8 content pages + settings) match their sidebar labels and exist as described.

### 4.2 Admin Clients page — exact editable fields

Edit modal fields ([src/routes/admin/clients.tsx:212-328](src/routes/admin/clients.tsx:212)):
- `name` (text)
- `email` (text)
- `company` (text)
- `country` (text)
- `plan` (select from `PLAN_KEYS`, or "No plan")
- `docs_quota_standard` (number)
- `docs_quota_premium` (number)
- `jurisdiction_override` (checkbox to enable custom scope + checklist of `JURISDICTIONS`; saved as array or `null`)

**Not editable** in this modal (display-only text): `subscription_status`, `docs_used_standard`, `docs_used_premium`.

`handleSave` ([clients.tsx:97-115](src/routes/admin/clients.tsx:97)) calls `updateClient(editing.id, {...})` with exactly those 8 fields. `updateClient` ([src/admin/context/AdminContext.tsx:113-131](src/admin/context/AdminContext.tsx:113)) is a **direct Supabase table update** (`supabase.from('profiles').update(patch).eq('id', id)`) — **not** routed through the `admin-client-account` edge function.

`admin-client-account` itself only accepts `action: "deactivate"|"reactivate"` with `{ clientId }` — it never touches name/email/company/country/plan/quota/jurisdiction_override.

Server-side enforcement: RLS policy `profiles_update_own_or_admin` permits the update when `auth.uid() = id or is_admin()`; the `enforce_profile_column_restrictions` trigger (§2.4) is what actually requires admin/service-role privilege to change `plan`, quota, and `jurisdiction_override` columns specifically — `name`/`email`/`company`/`country` are unrestricted for any authenticated user on their own row.

Other client-page actions: deactivate/reactivate (via edge function, as above); view Stripe invoices (read-only, via `list-invoices`).

---

## 5. Lawyer — exact current capabilities

### 5.1 Actions a lawyer can perform via `document-transition`

7 total accepted `action` values ([supabase/functions/document-transition/index.ts:14-21,34-42](supabase/functions/document-transition/index.ts:14)): `assign`, `approve`, `reject`, `escalate`, `deliver`, `updateDraft`, `updateReviewNotes`.

Role gate ([:124-133](supabase/functions/document-transition/index.ts:124)):

```ts
if (action === "assign") {
  if (role !== "admin") return json({ error: "Forbidden — admin only" }, 403);
  ...
} else {
  if (role !== "lawyer") return json({ error: "Forbidden — lawyer only" }, 403);
  if (!(await callerIsAssignedLawyer())) {
    return json({ error: "Forbidden — not the assigned lawyer for this document" }, 403);
  }
}
```

- `assign` — **admin only**, not a lawyer action.
- `approve`, `reject`, `escalate`, `deliver`, `updateDraft`, `updateReviewNotes` — **lawyer only**, and specifically only the lawyer currently assigned to that document (`lawyers.auth_user_id === caller.id` matched against `document_requests.assigned_lawyer_id`, [:114-122](supabase/functions/document-transition/index.ts:114)).

`reject` and `escalate` additionally require a non-empty `payload.reason` ([:143-145](supabase/functions/document-transition/index.ts:143)). This is the complete set — a lawyer cannot perform `assign`, and no admin-role branch exists for approve/reject/escalate/deliver/updateDraft/updateReviewNotes (admin would 403 on all of them since admin's role isn't `"lawyer"`). Client role can call none of these 7 actions.

### 5.2 Lawyer pricing/fee-setting capability

**Confirmed: does not exist.**
- `lawyers` table columns ([supabase/migrations/20260825091159_phase2_profiles_lawyers_schema.sql:50-63](supabase/migrations/20260825091159_phase2_profiles_lawyers_schema.sql:50)): `id, auth_user_id, name, email, specialization[], jurisdictions[], languages[], avatar_initials, active_cases, status, created_by, created_at`. No fee/price/rate column.
- `document-transition`'s `payload` type ([:26-31](supabase/functions/document-transition/index.ts:26)) is limited to `lawyerId, draftText, reviewNotes, reason` — no field for setting a price/fee.
- `document_requests.amount`/`payment_terms` are client-entered deal terms captured in the wizard's Context step (business terms of the underlying contract between the two parties), not a lawyer-set service fee.
- No `set_price`, `set_fee`, `hourly_rate`, or similar RPC/column exists anywhere in `supabase/migrations/` (grepped `fee|price`; only hits are `stripe_price_id` on `plans` and comments about Stripe price objects).
- All pricing in the app lives in the admin-controlled `plans` table and the client-facing checkout/billing flow; lawyers have no involvement.

---

## 6. Add-ons — actually built, or still just planned?

**Verdict: none of the add-ons functionality is implemented in code.** What exists is display-only UI plus documentation of intent — no backend, no database columns, no checkout wiring.

Specifics:

1. **UI**: [src/routes/dashboard/billing.tsx:37-46](src/routes/dashboard/billing.tsx:37) defines a static, hardcoded `ADDONS` array — the expected 8 items (4 quota top-ups + 4 per-document modifiers):
   ```
   Additional standard document (€19), Additional premium document (€49),
   5-standard document pack (€79), 3-premium document pack (€129),
   Expert review (€90), Express processing (€39),
   Additional jurisdiction (€25), Bilingual output (€15)
   ```
   Rendered as pricing cards ([:341-359](src/routes/dashboard/billing.tsx:341)) with an "Add" `<button>` ([:355](src/routes/dashboard/billing.tsx:355)) that has **no `onClick` handler, no `href`, and no wiring to any checkout function** — it is inert markup. [src/routes/pricing.tsx:242-276](src/routes/pricing.tsx:242) renders the same add-on copy on the marketing page, also non-functional (comment at `pricing.tsx:10`: "All add-on prices from internal prototype").

2. **Database**: no `addon`/`add_on`/`bonus_docs`/`top-up`/`rush` table or column exists anywhere in `supabase/migrations/` — confirmed by repo-wide grep returning zero matches. The `bonus_docs_*` columns referenced in the audit brief's premise **do not exist**; they were never created. The pre-existing `docs_used_premium`/`docs_quota_premium` standard/premium split is an unrelated, already-built quota-routing mechanism (which of two monthly counters a document draws from), not an add-on purchase feature.

3. **Edge function**: `supabase/functions/` contains exactly 8 functions (§2.5); **no `create-addon-checkout` function exists**, and no code in `src/` references that name or calls it.

4. **Stripe wiring**: `create-checkout-session` only handles the 4 subscription plans via `plans.stripe_price_id`; `stripe-webhook` has no add-on/one-time-payment event handling (§3). No add-on Stripe product/price IDs exist anywhere in code or env references found.

5. **Cross-reference**: `generate-document/index.ts:297` surfaces a user-facing error string mentioning "add-on" when quota is exceeded, but no purchase logic follows it — it's just messaging pointing at a feature that isn't built. `docs/PROJECT_REQUIREMENTS.md` documents add-ons as a specification/requirement, explicitly noting prices are placeholders and payment wiring is not built.

**Conclusion for the audit's stated purpose**: nothing beyond copy/UI placeholders is at stake in code if the subscription model changes — no database schema, no edge function, and no Stripe integration for add-ons has been built to date.
