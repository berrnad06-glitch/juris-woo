# JurisWoo — Follow-Up Audit (Aug 13)

## Part A — Frontend Flow Fixes Status

- [x] ✅ **Fix 1 — "Claim unassigned doc" removed; lawyer queue strictly filtered by `assigned_to`; direct navigation blocked.**
  [src/lawyer/context/LawyerContext.tsx:26](src/lawyer/context/LawyerContext.tsx) filters strictly: `store.documents.filter(d => lawyer && d.assigned_to === lawyer.id)`, and `getMyDoc` (lines 33–35) only searches within that filtered set — no claim/take-case action remains anywhere in the portal. Direct URL navigation is genuinely blocked at the route level, not just button-hiding: [src/routes/lawyer/queue/$id.tsx:24](src/routes/lawyer/queue/$id.tsx) calls `getMyDoc(id)`, which returns `undefined` for any doc not assigned to the logged-in lawyer; lines 32–36 `navigate({ to: '/lawyer' })` via `useEffect`, with a "not assigned" fallback rendered in the interim — no document data is ever exposed to the wrong lawyer.

- [x] ✅ **Fix 2 — Billing/quota/plan badge stripped from lawyer's client info panel.**
  [src/shared/components/ClientInfoPanel.tsx:3-8](src/shared/components/ClientInfoPanel.tsx) takes a `showBilling: boolean` prop and only renders `client.plan` when true (line 16); it never renders `docs_used_*`/`docs_quota_*` fields at all. [src/routes/lawyer/queue/$id.tsx:82](src/routes/lawyer/queue/$id.tsx) explicitly passes `showBilling={false}`. Admin's route correctly passes it truthy ([src/routes/admin/queue/$id.tsx:58](src/routes/admin/queue/$id.tsx)) and additionally shows quota in its own sidebar (lines 174–180) — correct, since that's admin-only.

- [x] ✅ **Fix 3 — Approve/Reject/Escalate/Deliver + review-notes textarea removed from admin's document view.**
  Full read of [src/routes/admin/queue/$id.tsx](src/routes/admin/queue/$id.tsx) shows the only interactive controls are a lawyer `<select>` and an Assign/Reassign button (lines 130–152). No approve/reject/escalate/deliver control exists, and reviewer notes render as plain read-only text (lines 106–111), not an editable textarea. `useAdmin()` doesn't even expose approve/reject/escalate functions — [src/admin/context/AdminContext.tsx](src/admin/context/AdminContext.tsx) only exposes `assignDoc`, `addLawyer`, `updateLawyer`, `setLawyerStatus`.

- [x] ✅ **Fix 4 — Draft is an editable textarea for lawyer, stays read-only `<pre>` for admin.**
  Lawyer: [src/routes/lawyer/queue/$id.tsx:119-130](src/routes/lawyer/queue/$id.tsx) renders `<textarea className="adm-textarea adm-draft-editable" onChange={...} onBlur={handleDraftBlur} readOnly={isClosed} />` — editable while the case is open, locked only once closed. Admin: [src/routes/admin/queue/$id.tsx:97-104](src/routes/admin/queue/$id.tsx) renders `<pre className="adm-draft">{doc.generated_draft}</pre>` labeled "AI-generated draft (read-only — lawyer edits this)".

- [x] ✅ **Fix 5 — Single unified document store (`DocumentStoreContext`) consumed by all three portals.**
  [src/shared/context/DocumentStoreContext.tsx:55-56](src/shared/context/DocumentStoreContext.tsx) holds the only `useState` for documents/lawyers, backed by localStorage. All three role contexts consume it with no independent copies: [AdminContext.tsx:21,31](src/admin/context/AdminContext.tsx) delegates to `store.assignDoc`; [LawyerContext.tsx:24,26](src/lawyer/context/LawyerContext.tsx) filters `store.documents` and delegates approve/reject/escalate to `store.*`; [ClientContext.tsx:13,16](src/client/context/ClientContext.tsx) derives `myDocuments` from the same `documents`. Traced: admin's `assignDoc` → `store.assignDoc` → `setDocuments` → both lawyer's and client's filtered views re-derive from the same updated array on next render. This is a real single source of truth.

- [x] ✅ **Fix 6 — Wizard submit pushes into shared store; Step 4 includes amount/paymentTerms; country fields are jurisdiction selects.**
  [src/components/WizardSection.tsx:132](src/components/WizardSection.tsx) imports `addDocument` from `useDocumentStore()`; `handleSubmitForReview` (lines 166–200) calls `addDocument({...})` directly against the shared store in dashboard mode. Step 4 summary array (lines 202–212) includes both `amount` (line 208) and `paymentTerms` (line 209). `partyACountry`/`partyBCountry` are `<select>` elements bound to `JURISDICTIONS` (lines 344–353, 357–366), not free-text inputs.

- [x] ✅ **Fix 7 — Premium quota checked in dashboard gating logic.**
  `checkAccess()` in [src/components/WizardSection.tsx:90-100](src/components/WizardSection.tsx) branches on `isPremiumDoc` (derived from `DOCUMENT_TYPE_IS_PREMIUM`, [src/constants/wizardOptions.ts:13-20](src/constants/wizardOptions.ts)) and selects `docsUsedPremium`/`docsQuotaPremium` vs standard fields accordingly (lines 94–96). [src/routes/dashboard/new.tsx:24-25](src/routes/dashboard/new.tsx) passes real `docs_used_premium`/`docs_quota_premium` values in. Genuinely enforced, not just displayed.

- [x] ✅ **Fix 8 — Auth context defaults to logged-out; login flips it for real.**
  Auth was consolidated into [src/shared/context/AuthContext.tsx](src/shared/context/AuthContext.tsx) (commit "Unify auth with shared role-based context"), with `useClientAuth`/`useLawyerAuth`/`useAdminAuth` as thin selectors (lines 135–151) — no separately-named `ClientAuthContext` remains, but the behavior is equivalent-or-better. `session` starts `null` (line 41), only populated from `localStorage` inside `useEffect` (lines 44–54); `isAuthed` is computed from real session state (lines 69–73). [src/routes/login.tsx:50](src/routes/login.tsx) calls the real `login(email, password)`, which validates credentials and persists session (`AuthContext.tsx:80-110`) before navigating — not a bare `setTimeout`.

- [x] ⚠️ **Fix 9 — Lawyer CRUD exists in admin, linked from sidebar, writes to shared store — with one intentional gap.**
  [src/routes/admin/lawyers.tsx](src/routes/admin/lawyers.tsx) implements create (`addLawyer`, line 73), edit (`updateLawyer`, line 75), deactivate/reactivate (`setLawyerStatus`, line 84) via `useAdmin()`, which forwards to the shared store ([DocumentStoreContext.tsx:171-188](src/shared/context/DocumentStoreContext.tsx)) and persists to `localStorage`. Sidebar link exists at [src/admin/components/Sidebar.tsx:9](src/admin/components/Sidebar.tsx). `Lawyer` type ([src/shared/types/document.ts:64-77](src/shared/types/document.ts)) has `status` and `created_by` fields. **Gap:** there is still no `password` field on `Lawyer` — [src/routes/admin/lawyers.tsx:71-72](src/routes/admin/lawyers.tsx) has an explicit comment that credential creation is deferred until real auth exists. This is consistent with the app's overall "auth is a stub" state (see Part C item 2) and not a regression, but flagging it since the checklist item mentions CRUD completeness — the screen manages profile/status, not credentials.

- [x] ✅ **Fix 10 — `status_history` accumulates entries, rendered as a timeline in both views.**
  `status_history: StatusHistoryEntry[]` defined in [src/shared/types/document.ts:14-20,61](src/shared/types/document.ts). [src/shared/components/StatusHistoryTimeline.tsx](src/shared/components/StatusHistoryTimeline.tsx) renders it read-only; both [admin/queue/$id.tsx:155](src/routes/admin/queue/$id.tsx) and [lawyer/queue/$id.tsx:171](src/routes/lawyer/queue/$id.tsx) render `<StatusHistoryTimeline history={doc.status_history} />`. All action handlers in `DocumentStoreContext.tsx` (`approveDoc`, `rejectDoc`, `escalateDoc`, `deliverDoc`, `assignDoc`) call `appendHistory`/inline concat (e.g. line 74–78: `status_history: [...d.status_history, entry]`) — none overwrite the array.

- [x] ✅ **Fix 11 — Shared components (`StatusBadge`, `ConfirmModal`, `EmptyState`, `StatCard`) moved to `src/shared/components/`.**
  Grep across all of `src/` confirms every import of these four names resolves to `src/shared/components/...` (e.g. [admin/index.tsx:3-4](src/routes/admin/index.tsx), [lawyer/index.tsx:5-7](src/routes/lawyer/index.tsx), [admin/lawyers.tsx:4](src/routes/admin/lawyers.tsx), [lawyer/my-cases.tsx:4-5](src/routes/lawyer/my-cases.tsx)). The physical files exist only under `src/shared/components/` — no remaining copies under `src/admin/components/`.

- [x] ✅ **Fix 12 — Lawyer portal i18n fully wired with locale parity.**
  Every file under `src/lawyer/` and `src/routes/lawyer/` that renders JSX uses `useTranslation` (the two exceptions — `LawyerContext.tsx` and `routes/lawyer.tsx` — are pure data/redirect logic with no user-facing strings, so the hook doesn't apply). All four locale files (`en.json`, `fr.json`, `es.json`, `ar.json`) contain a top-level `lawyer` key with a structural diff showing 0 missing/extra keys (70 leaf keys each) — full parity.

**Part A result: 11 of 12 fully ✅, 1 (Fix 9) ⚠️ with a narrow, explicitly-flagged gap (no password field yet — consistent with the rest of the app's stub auth).**

---

## Part B — Pricing Page vs. Corrected Source

> Note: the client's confirmed corrected file (`juriswoo-pricing-page-corrected-fr (2).html`) is not present in this repo or docs folder, so the target values from the audit brief were used as ground truth. Pricing content lives in [src/routes/pricing.tsx](src/routes/pricing.tsx) and [src/components/PricingSection.tsx](src/components/PricingSection.tsx), sourced from `src/locales/{fr,en,es,ar}.json`.

- [x] ❌ **Premium plan premium-document quota — target 6/month, current value is still 8.**
  [src/locales/fr.json:379](src/locales/fr.json) — `"8 documents premium / mois"`, mirrored in `en.json:379` ("8 premium documents / month") and `es.json:379`. Also in the comparison table row "Docs premium/mois" (`fr.json:487-493`, values `["0","2","8","Custom"]`). [src/routes/pricing.tsx:8-10](src/routes/pricing.tsx) even carries a comment flagging this as unconfirmed prototype data — it was never corrected to 6.

- [x] ❌ **"Documents IA" / AI quota lines are not bold in any plan card.**
  Rendered via the `Feature` component ([pricing.tsx:39-48](src/routes/pricing.tsx), [PricingSection.tsx:18-25](src/components/PricingSection.tsx)) as a plain `<span>`. CSS rule `.jwp-flist li` ([src/juriswoo.css:1381-1388](src/juriswoo.css)) sets no `font-weight`; no bold/`<strong>` styling exists anywhere in `.jwp-flist`/`.jwp-tick` rules. Quota lines use identical styling to every other feature line, in every locale.

- [x] ❌ **Hero "clarity box" (one-subscription messaging) — missing.**
  Hero section ([pricing.tsx:71-82](src/routes/pricing.tsx)) contains only eyebrow/title/subtitle/note — no additional highlighted block. No matching CSS class in `juriswoo.css`, no matching locale key in `pricing.hero` (`fr.json:299-304`, `en.json:299-304`).

- [x] ❌ **Three definition cards (Documents standard / Documents premium / Hors périmètre) — missing entirely.**
  No matching section, component, or locale keys found anywhere in `pricing.tsx`, `PricingSection.tsx`, or any locale file.

- [x] ❌ **"Note pricing" 4th add-on card — missing.**
  Add-ons section ([pricing.tsx:192-226](src/routes/pricing.tsx)) renders exactly 3 priced cards (`pricing.addons.cards`, `fr.json:536-599`) plus one hardcoded "never included" card (`pricing.addons.never`, `fr.json:601-610`). No 4th note/pricing add-on card exists.

- [x] ❌ **Comparison table "Relecture expert" row — values do not match target.**
  Row label is "Relecture expert" (`fr.json:513-520`, EN `en.json:513-520`). Current values: Essentiel = **"En option"**, Business = **"En option"**, Premium = **"1/mois incluse"**, Enterprise = **"Packagé"**. Target: Essentiel=Non, Business=Non, Premium=1/mois, Enterprise=Selon contrat. All 4 cells mismatch, identically in FR and EN.

- [x] ❌ **FAQ items about "deuxième abonnement" and "sur devis" — missing.**
  FAQ section ([pricing.tsx:228-245](src/routes/pricing.tsx)) renders exactly 4 items (`pricing.faq.items`, `fr.json:614-631`): documents included, quota exceeded, standard-vs-premium difference, expert review included. Neither the second-subscription nor quote-based-pricing item exists in any of the 4 locales.

- [x] ✅/⚠️ **EN translation parity — mechanically sound, but inherits every content gap above.**
  Both components consume all pricing content exclusively via `t("pricing...")` calls with no hardcoded strings — the localization mechanism itself is correct. Item 1 (wrong quota) and item 6 (wrong comparison row) are present identically, properly translated, in both FR and EN — i.e. it's a data bug, not a missing-translation bug. Items 2/3/4/5/7 (bold styling, clarity box, definition cards, note-pricing card, 2 FAQ items) are absent equally in FR and EN, since they don't exist as content in either language — there's nothing partially translated, the content simply hasn't been added anywhere.

**Part B result: 1 confirmed-wrong number (8 vs. 6), 5 entirely missing content blocks, 1 comparison-table row with 4 wrong values. None of the corrections from the client's file appear to have been applied — this page looks unchanged since the original pricing build.**

---

## Part C — Recent Slack Items (Aug 12–13)

- [x] ⚠️ **Deployed URL (`juris-woo.vercel.app`) — repo metadata doesn't corroborate it, flag as stale/unverifiable from repo alone.**
  [package.json:2](package.json) — `"name": "tanstack_start_ts"`, a leftover scaffold name, not "juris-woo"/"juriswoo". [README.md:1-3](README.md) is still default Lovable-template boilerplate ("Welcome to your Lovable project..."), with no project-specific deployment info. Root [vercel.json](vercel.json) has no `name`/`project` field, so it neither confirms nor contradicts the URL. In-app strings (`src/routes/login.tsx:9` "Sign in — JurisWoo", `@juriswoo.com` demo emails) do use the JurisWoo brand, so the app itself is consistent — just the repo's own project metadata (package.json name, README) is stale scaffold content that should be cleaned up so the repo self-identifies correctly.

- [x] ✅ **Demo credentials still hardcoded and literally compared — confirmed unchanged.**
  All three present and functioning as literal comparisons: `CLIENT_PASSWORD = 'Client@123'` ([src/client/mock/myDocuments.ts:18](src/client/mock/myDocuments.ts)) compared at [AuthContext.tsx:88](src/shared/context/AuthContext.tsx); `REVIEWER_PASSWORD = 'Reviewer@123'` ([AuthContext.tsx:14](src/shared/context/AuthContext.tsx)) compared at line 97; `ADMIN_PASSWORD = 'Password@123'` ([src/admin/mock/admins.ts:9](src/admin/mock/admins.ts)) compared at line 104. Also surfaced to users as a visible "Demo accounts" hint block in [login.tsx:115-117](src/routes/login.tsx). Note: auth was consolidated from 3 separate context files into one [src/shared/context/AuthContext.tsx](src/shared/context/AuthContext.tsx) (per Fix 8 above) — functionally equivalent, nothing broken.

- [x] ✅ **"My Account" destination (`/login`) — route exists, works, unbroken.**
  [src/routes/login.tsx](src/routes/login.tsx) registered via `createFileRoute("/login")` and confirmed present in the generated route tree (`src/routeTree.gen.ts:16,54-55`). Renders a complete login form with validation, calls real `useAuth().login()`, navigates on success, shows inline errors, and links to `/signup`. No half-migrated or dead code.

- [x] ✅ **Backend keys (`OPENAI_API_KEY`, `SUPABASE_URL`, `STRIPE_*`) — cleanly absent, no broken references.**
  No functional references to any of these anywhere in `src/` or `api/`. Only explicit "not wired yet" comments: [pricing.tsx:13](src/routes/pricing.tsx) ("Payment/Stripe NOT wired this phase"), [WizardSection.tsx:84](src/components/WizardSection.tsx) ("once Supabase Auth is wired..."), [AuthContext.tsx:10](src/shared/context/AuthContext.tsx) ("replace with a real identity provider"). No `import.meta.env` usage anywhere in `src/`. [api/index.js](api/index.js) is a generic Vercel Node adapter with no env reads or SDK calls. No `stripe`/`openai`/`@supabase/*` packages in `package.json` dependencies. This is the correct, clean state for this phase.

**Part C result: 3 of 4 solid, 1 (deployment URL naming) flagged for a quick metadata cleanup, not a functional bug.**

---

## Summary — what's safe to build on top of right now

Part A's 12 flow fixes are essentially done — the shared document store, role-scoped access, and shared components are real and consistently wired, not superficial. It's safe to build the pricing corrections directly on top of the current codebase. The only loose end (Fix 9's missing lawyer password field) is intentional and unrelated to pricing.

## Blocking issues before pricing fixes should be applied

None. Pricing content lives entirely in `src/routes/pricing.tsx`, `src/components/PricingSection.tsx`, and the four `src/locales/*.json` files — none of which depend on the Fix 11 shared-components move (that only affected `StatusBadge`/`ConfirmModal`/`EmptyState`/`StatCard`, used in admin/lawyer portals, not the public pricing page) or the Fix 5 document-store unification (irrelevant to static pricing content). The pricing correction pass can start immediately: fix the premium quota (8→6), add bold styling to AI quota lines, add the hero clarity box, add the 3 definition cards, add the 4th add-on card, fix the 4 "Relecture expert" comparison values, and add the 2 missing FAQ items — across all 4 locale files to keep the parity that already exists structurally.
