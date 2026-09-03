# Audit 8 — Language/Jurisdiction Restrictions & Generation Language Fidelity

Read-only audit. No code, schema, or UI changes made. All findings below are as of the current
working tree (`main`, includes uncommitted changes) and the live Supabase project
`japtrcoxhdzgpsfqhxck`.

---

## 1. Wizard language selection — currently restricted by plan?

**No filtering exists. Every client sees the same 4 language options regardless of plan.**

- The Context step's language `<select>` renders directly from a flat constant with no plan
  check anywhere near it:
  - [src/constants/wizardOptions.ts:34](src/constants/wizardOptions.ts:34) —
    `export const LANGUAGES = ["French", "English", "French + English", "French + Arabic"];`
  - [src/components/WizardSection.tsx:512-520](src/components/WizardSection.tsx:512-520) —
    `{LANGUAGES.map((o) => (<option key={o}>{o}</option>))}`, unconditional.
  - Grepping the whole file for any plan/tier reference (`plan ===`, `auth.plan`,
    `essential|business|premium|enterprise`) turns up exactly one use of plan-like data:
    `checkAccess()` ([src/components/WizardSection.tsx:119-131](src/components/WizardSection.tsx:119-131)),
    which only compares standard-vs-premium **document quota counts**, not language/jurisdiction
    access. There is no other plan-conditional logic in the wizard.

- **The pricing-card language list (Essential: French only; Business: French, English; Premium:
  Enterprise: French, English, Arabic) does not exist anywhere in code or schema as a queryable
  list.** It is hardcoded, per-language, translated marketing copy only:
  - [src/locales/en.json:389](src/locales/en.json:389) — Essential `g1`: `"Language: French"`
  - [src/locales/en.json:415](src/locales/en.json:415) — Business `g1`: `"Languages: French, English"`
  - [src/locales/en.json:442](src/locales/en.json:442) — Premium `g1`: `"Languages: French, English, Arabic"`
  - [src/locales/en.json:469](src/locales/en.json:469) — Enterprise `g1`: `"Languages: French, English, Arabic"`
  - These are plain string arrays rendered as bullet text on the pricing page
    ([src/components/PricingSection.tsx](src/components/PricingSection.tsx)); nothing reads or
    validates against them elsewhere.

- The `plans` table (the real source of truth for plan data, per
  [src/shared/lib/plans.ts:1-18](src/shared/lib/plans.ts:1-18) and its migration
  [supabase/migrations/20260826073910_phase10_plans_table.sql](supabase/migrations/20260826073910_phase10_plans_table.sql))
  has **no language column at all** — its full column set is: `id, display_name,
  stripe_product_id, stripe_price_id, amount_cents, currency, interval, quota_standard,
  quota_premium, self_serve_checkout, active, updated_at`.

**Conclusion:** the plan-based language list quoted in the pricing cards is pure copy. There is
no code path anywhere — wizard, `plans` table, or otherwise — that filters, validates, or even
reads a "languages allowed for this plan" concept.

---

## 2. Does generation actually use the selected language?

**Yes — traced end-to-end, and confirmed against real generated output in the database.**

Path:
1. Wizard state: `form.language`, defaulted to `"French"` at
   [src/components/WizardSection.tsx:55](src/components/WizardSection.tsx:55) (comment: "client
   confirmed: French by default"), set via the Context-step `<select>`
   ([src/components/WizardSection.tsx:514-515](src/components/WizardSection.tsx:514-515)).
2. On submit, inserted verbatim into `document_requests.language`:
   [src/components/WizardSection.tsx:243](src/components/WizardSection.tsx:243) —
   `language: form.language || null,`.
3. `generate-document` edge function selects `language` as part of its `DocumentRow` column list
   ([supabase/functions/generate-document/index.ts:243](supabase/functions/generate-document/index.ts:243))
   and type (`language: string | null;` at
   [supabase/functions/generate-document/index.ts:48](supabase/functions/generate-document/index.ts:48)).
4. The real-OpenAI path (`callOpenAI`) builds the prompt from two pieces:
   - `SYSTEM_PROMPT` explicitly instructs the model on language handling:
     [supabase/functions/generate-document/index.ts:102](supabase/functions/generate-document/index.ts:102) —
     `"Write the document in the language specified for it. If no language is specified, write in professional English."`
   - `buildUserPrompt(doc)` injects the actual value into the per-document details block:
     [supabase/functions/generate-document/index.ts:112](supabase/functions/generate-document/index.ts:112) —
     `DOCUMENT LANGUAGE: ${dash(doc.language)}`.
   - Both are sent as `system`/`user` messages to the Chat Completions call
     ([supabase/functions/generate-document/index.ts:165-166](supabase/functions/generate-document/index.ts:165-166)).
   - The template fallback (used only when `OPENAI_API_KEY` is absent or every OpenAI attempt
     fails) also echoes the language value into the draft text
     ([supabase/functions/generate-document/index.ts:69](supabase/functions/generate-document/index.ts:69)),
     but does not act on it — it's a template, not a generator.

**This is not merely stored and ignored — it is read by the prompt-construction code and passed
to the model as an explicit instruction.**

**Evidence of actual English generation (contradicts the "all tests used French" assumption):**
a live query against `document_requests` found:

| language | count | model_used values seen |
|---|---|---|
| English | 2 | `gpt-5.6-luna`, `template_fallback` |
| French | 6 | `gpt-5.6-luna`, `template_fallback`, `null` |
| *(null)* | 4 | `template_fallback`, `null` |

One of the two English rows (`id 28a47795-e9aa-4037-b9bc-f6064f384770`) was generated by the real
model (`model_used = gpt-5.6-luna`, not the template fallback), and its `generated_draft` begins:

> "NON-DISCLOSURE AND NON-CIRCUMVENTION AGREEMENT\n\nThis Non-Disclosure and Non-Circumvention
> Agreement (the "Agreement") is entered into effective as of 1 September 2026..."

— i.e. genuine English legal-document text, not French or a placeholder. **So real-OpenAI English
generation has been exercised at least once, and it worked.**

**No Arabic generation has ever occurred.** The `document_requests` table has zero rows with
`language` containing "Arabic" (the only Arabic-related option is the combined
`"French + Arabic"` value in `LANGUAGES` — see §1 above). There is no evidence, positive or
negative, of how the model handles a combined-language instruction like `"French + Arabic"` or
`"French + English"` — no such row exists in the data.

---

## 3. Wizard jurisdiction selection — currently restricted by plan?

**No filtering exists here either.** Both the "Main jurisdiction" field (Need step) and the
per-party jurisdiction fields (Parties step) render the same unconditional 8-country list:

- [src/constants/wizardOptions.ts:22-31](src/constants/wizardOptions.ts:22-31) —
  `JURISDICTIONS = ["France", "Morocco", "Spain", "Tunisia", "UAE", "United Kingdom", "United States", "Algeria"]`
- Used with no plan check at:
  - [src/components/WizardSection.tsx:418-420](src/components/WizardSection.tsx:418-420) — Main jurisdiction (Need step)
  - [src/components/WizardSection.tsx:465-467](src/components/WizardSection.tsx:465-467) — Party A country
  - [src/components/WizardSection.tsx:478-480](src/components/WizardSection.tsx:478-480) — Party B country

All three render the identical `JURISDICTIONS` array regardless of `auth.mode` or plan.

**"Main jurisdiction" and "additional_jurisdiction" are separate concepts, and the latter does
not exist in code.**

- "Main jurisdiction" is a real, wired field: it's the wizard's `form.jurisdiction`
  ([src/components/WizardSection.tsx:411-421](src/components/WizardSection.tsx:411-421)), stored
  per-document as `document_requests.jurisdiction`
  (`jurisdiction text not null` —
  [supabase/migrations/20260825094658_phase3_document_requests_status_history.sql:23](supabase/migrations/20260825094658_phase3_document_requests_status_history.sql:23)),
  and consumed by the generation prompt
  ([supabase/functions/generate-document/index.ts:112](supabase/functions/generate-document/index.ts:112)
  builds on the same `DocumentRow`, and the system prompt references jurisdiction generally).
- A project-wide search for `additional_jurisdiction` / `additionalJurisdiction` (any casing)
  returns **zero matches** anywhere in the repository — no column, no type, no UI reference. The
  only place the concept "additional jurisdiction" appears at all is as hardcoded add-on-menu
  copy: `{ label: 'Additional jurisdiction', price: '€25', icon: '🌍' }` at
  [src/routes/dashboard/billing.tsx:44](src/routes/dashboard/billing.tsx:44), inside the `ADDONS`
  array that (per Audit 7's findings) is fully disconnected display-only data — clicking it does
  nothing, and no backend table or checkout flow backs it.

**Conclusion:** "Main jurisdiction" is a real, functioning per-document field; "additional
jurisdiction" is presently nothing more than a line of pricing-menu text with no underlying
mechanism, so there is no existing conflict/overlap to reason about — there's only one real
jurisdiction concept in the system today.

---

## 4. "X jurisdictions of your choice" — does any mechanism exist?

**No. This concept does not exist in any form — no column, no table, no settings UI, no API.**

- Searched `profiles` table schema
  ([supabase/migrations/20260825091159_phase2_profiles_lawyers_schema.sql:17-31](supabase/migrations/20260825091159_phase2_profiles_lawyers_schema.sql:17-31)):
  full column list is `id, name, email, company, country, plan, docs_used_standard,
  docs_used_premium, docs_quota_standard, docs_quota_premium, created_at, updated_at`. No
  `selected_jurisdictions` or equivalent array/JSON column.
- The only `jurisdictions text[]` column in the entire schema belongs to the **`lawyers`** table
  ([supabase/migrations/20260825091159_phase2_profiles_lawyers_schema.sql:56](supabase/migrations/20260825091159_phase2_profiles_lawyers_schema.sql:56)),
  which records which jurisdictions a given lawyer practices in — unrelated to a client's
  account-level jurisdiction entitlement.
- No dashboard/account route (`src/routes/dashboard/account.tsx` or elsewhere) exposes any
  jurisdiction-selection UI; the only account-side settings surfaces are profile fields
  (name/company/country) and billing.
- The phrase "jurisdictions of your choice" exists in exactly one place project-wide: pricing-card
  copy — `"France + 2 jurisdictions of your choice"` for the Business plan
  ([src/locales/en.json:416](src/locales/en.json:416)).

**Conclusion:** like "audit"/"alerts"/"appointments" (per this engagement's prior findings),
"X jurisdictions of your choice" is presently pricing-page text only, with nothing behind it —
no schema, no UI, no logic of any kind.

---

## 5. Does anything already restrict per-plan document type access?

**No. The document-type list is identical for every client regardless of plan.**

- [src/constants/wizardOptions.ts:1-8](src/constants/wizardOptions.ts:1-8) — `DOCUMENT_TYPES` is
  a flat 6-item array: Service agreement, Sales agreement, Partnership agreement, NDA –
  Confidentiality, Terms & Conditions, Freelance agreement.
- Rendered unconditionally at
  [src/components/WizardSection.tsx:376-384](src/components/WizardSection.tsx:376-384) (all 6
  options, for every value of `auth`/`auth.mode`/`auth.plan`).
- The only classification applied to `DOCUMENT_TYPES` anywhere is
  `DOCUMENT_TYPE_IS_PREMIUM` ([src/constants/wizardOptions.ts:13-20](src/constants/wizardOptions.ts:13-20)),
  which is a **standard-vs-premium quota-routing flag** (only "Partnership agreement" is
  premium), not a plan-tier gate — a client on the Essential plan can select "Partnership
  agreement" today; they would just be routed against their (usually 0) premium-document quota
  and blocked by `checkAccess()` at submission (or, per the badge feature just shipped, warned
  earlier at the Need step) — not prevented from choosing the type in the first place.
- The pricing cards' "Not included: procedure, representation, complex drafting, regulated
  formalities" (Essential —
  [src/locales/en.json:393](src/locales/en.json:393)), "Not included: litigation, pleadings,
  reserved formalities" (Business —
  [src/locales/en.json:419](src/locales/en.json:419)), and the Premium/Enterprise equivalents
  ([src/locales/en.json:446](src/locales/en.json:446),
  [src/locales/en.json:473](src/locales/en.json:473)) are **not enforced anywhere** — none of
  those excluded categories ("procedure", "representation", "litigation", "regulated formalities",
  etc.) correspond to any of the 6 `DOCUMENT_TYPES` values or any other filterable field in the
  wizard. There is no mapping from plan → allowed/forbidden document types in code.

**Conclusion:** the plan-based restriction gap is total and consistent across all three axes
audited (language, jurisdiction, document type). In every case, the pricing cards describe
entitlements that exist only as translated marketing text; the actual wizard exposes the full,
unfiltered option set to every client on every plan, with the sole exception of the pre-existing
standard/premium **quota** split (which is a document-tier concept, not a plan-tier concept).

---

## Summary table

| Axis | Filtered by plan in wizard? | Plan-level data model exists? | Notes |
|---|---|---|---|
| Language | No — all 4 `LANGUAGES` shown to everyone | No — `plans` table has no language column | Pricing-card copy only |
| Jurisdiction (Main) | No — all 8 `JURISDICTIONS` shown to everyone | No | Pricing-card copy only |
| "N jurisdictions of your choice" | N/A — no such mechanism exists at all | No | Pricing-card copy only |
| "Additional jurisdiction" add-on | N/A — hardcoded, non-functional billing menu item | No | Same disconnected pattern as other Audit 7 add-ons |
| Document type | No — all 6 `DOCUMENT_TYPES` shown to everyone | No | Only existing split is standard/premium quota routing, not plan-based |
| Generation language fidelity | — | — | Confirmed real: system+user prompt explicitly carries `doc.language`; verified real English (`gpt-5.6-luna`) output in DB; zero Arabic generations to date |
