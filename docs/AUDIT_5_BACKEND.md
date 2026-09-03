# JurisWoo — Backend Readiness Audit

**Date:** 2026-08-25
**Scope:** Audit only. No backend code, no Supabase schema, no migrations written. All findings below are grounded in the current frontend source (`src/`), not the earlier planning docs (`AUDIT.md`, `AUDIT_2.md`, `AUDIT_3.md`), which predate several fields/flows now in the code (e.g. `objective`, `review_type`, the `escalated`/`generated` statuses, the separate admin client roster).

---

## Part A — Mock inventory

| Current mock function | File:line | What it currently does | Real backend equivalent needed |
|---|---|---|---|
| `login()` | [src/shared/context/AuthContext.tsx:110-140](src/shared/context/AuthContext.tsx:110) | Resolves role by scanning three hardcoded arrays (`mockClientUsers`, `lawyers` from the doc store, `mockAdminUsers`) for a matching email, then compares plaintext password against a shared per-role password (`Client@123` / `Reviewer@123` / `Password@123`) or a `localStorage`-cached override. | Supabase Auth `signInWithPassword`. Role resolution moves server-side (a `profiles.role` column or separate `lawyers`/`admins` tables joined to `auth.users`), enforced by RLS — not client-side array scanning. |
| `logout()` | [AuthContext.tsx:142-145](src/shared/context/AuthContext.tsx:142) | Clears React state + `localStorage` session key. | Supabase Auth `signOut()`. |
| `changePassword()` | [AuthContext.tsx:147-156](src/shared/context/AuthContext.tsx:147) | Checks current password against the shared/overridden password, stores new password in a `localStorage` map (`jw_password_overrides`) — **plaintext, client-side**. | Supabase Auth `updateUser({ password })`, after re-authentication. |
| Session persistence | [AuthContext.tsx:15,74-84,105-108](src/shared/context/AuthContext.tsx:15) | Session `{role, email}` is JSON-stored in `localStorage` (`jw_auth_session`) and re-hydrated on mount with no expiry or signature check. | Supabase session (JWT, auto-refreshed, `onAuthStateChange`). |
| `addDocument()` | [src/shared/context/DocumentStoreContext.tsx:84-125](src/shared/context/DocumentStoreContext.tsx:84) | Builds a `JurisDocument` client-side, prepends to React state, mirrors to `localStorage` (`jw_documents`). ID is `req_${Date.now()}` — collision-prone, non-sequential. | `POST /api/document-requests` (or direct Supabase insert via RLS) → row in `document_requests`, UUID PK, `created_at` from DB default. |
| `assignDoc()` | [DocumentStoreContext.tsx:130-152](src/shared/context/DocumentStoreContext.tsx:130) | Patches `assigned_to` + status in local state/`localStorage`, appends a history entry. | `PATCH /api/document-requests/:id/assign` — admin-only (RLS/role check), writes `document_requests.assigned_lawyer_id` + inserts `status_history` row transactionally. |
| `approveDoc()` | [DocumentStoreContext.tsx:154-158](src/shared/context/DocumentStoreContext.tsx:154) | Same local-state pattern. | `PATCH /api/document-requests/:id/approve` — lawyer (assignee) or admin only. |
| `rejectDoc()` | [DocumentStoreContext.tsx:160-164](src/shared/context/DocumentStoreContext.tsx:160) | Same pattern, stores reason in `review_notes`. | `PATCH /api/document-requests/:id/reject` with required `reason`. |
| `escalateDoc()` | [DocumentStoreContext.tsx:166-170](src/shared/context/DocumentStoreContext.tsx:166) | Same pattern. | `PATCH /api/document-requests/:id/escalate`. |
| `deliverDoc()` | [DocumentStoreContext.tsx:172-176](src/shared/context/DocumentStoreContext.tsx:172) | Same pattern — admin-only per [admin/queue/$id.tsx:44](src/routes/admin/queue/$id.tsx:44) (`canClose`). | `PATCH /api/document-requests/:id/deliver` — admin-only. |
| `updateDraft()` | [DocumentStoreContext.tsx:178-180](src/shared/context/DocumentStoreContext.tsx:178) | Lawyer's manual edit of `generated_draft`, patched locally. | `PATCH /api/document-requests/:id/draft` — assigned lawyer only. |
| `updateReviewNotes()` | [DocumentStoreContext.tsx:182-184](src/shared/context/DocumentStoreContext.tsx:182) | Same pattern. | `PATCH /api/document-requests/:id/review-notes`. |
| `addLawyer()` | [DocumentStoreContext.tsx:186-195](src/shared/context/DocumentStoreContext.tsx:186) | Appends to local `lawyers` array; **no password/credential is created** — [admin/lawyers.tsx:71-73](src/routes/admin/lawyers.tsx:71) has an explicit TODO flagging this (no login for the new lawyer works until they happen to match a seeded mock). | Supabase Admin API to create an `auth.users` row (invite-by-email or temp password) + insert into `lawyers` table, admin-only. |
| `updateLawyer()` | [DocumentStoreContext.tsx:197-199](src/shared/context/DocumentStoreContext.tsx:197) | Patches local array. | `PATCH /api/lawyers/:id` — admin-only. |
| `setLawyerStatus()` | [DocumentStoreContext.tsx:201-203](src/shared/context/DocumentStoreContext.tsx:201) | Toggles `active`/`inactive` locally; [AuthContext.tsx:92,124](src/shared/context/AuthContext.tsx:92) already gates login on `status === 'active'`, so this mock's effect is realistic and should carry over as-is. | `PATCH /api/lawyers/:id/status` — admin-only; should also revoke/suspend the Supabase Auth account or block sign-in via RLS. |
| Quota gating — `checkAccess()` | [src/components/WizardSection.tsx:98-108](src/components/WizardSection.tsx:98) | Purely client-side comparison of `docsUsed >= docsQuota`, using numbers passed down as props from whatever `ClientUser` mock is currently logged in. Trivially bypassable (edit React state / call `addDocument` directly). | Server-side check inside the document-request creation endpoint (reject with 403/409 if `docs_used_* >= docs_quota_*`), enforced again by a Postgres check constraint or trigger — not just an API-layer `if`. |
| Quota increment | *(not found — no `docs_used_*` mutation anywhere)* | `docs_used_standard`/`docs_used_premium` are static seed values; nothing in the codebase increments them when a document is submitted. This is an **inconsistency in the existing mock**, not a stale planning artifact — see note in Part B. | The generation endpoint (Part C) must atomically increment the right counter (standard vs. premium, decided by `DOCUMENT_TYPE_IS_PREMIUM`) when a request is accepted. |
| Billing / invoices — `MOCK_INVOICES` | [src/routes/dashboard/billing.tsx:32-36](src/routes/dashboard/billing.tsx:32) | Three hardcoded invoice rows, "Download" button with no handler, plan upgrade/downgrade/cancel buttons with no handlers, add-ons "Add" buttons with no handlers. | Stripe Billing: `invoices` synced via webhook into a Supabase table, Stripe Customer Portal (or `checkout.sessions`) for plan changes/add-ons, PDF via Stripe's hosted invoice URL. **Out of scope for this pass** — see Confirmed blockers. |
| Client profile edit | [src/routes/dashboard/account.tsx:32-37](src/routes/dashboard/account.tsx:32) | `handleProfileSave` only sets a `profileSaved` flag; company/country are never persisted anywhere (not even `localStorage`) — comment at line 34-35 explicitly flags this. | `PATCH /api/profile` → `profiles` table update, RLS-scoped to `auth.uid()`. |
| Admin client CRUD — `updateClient`/`deleteClient` | [src/admin/context/AdminContext.tsx:35-41](src/admin/context/AdminContext.tsx:35) | Operates on `mockClients` ([src/admin/mock/clients.ts](src/admin/mock/clients.ts:17)) — a **separate, disconnected mock array** from `mockClientUsers` ([src/client/mock/myDocuments.ts:22](src/client/mock/myDocuments.ts:22)) that `AuthContext`/login actually uses. Editing or deleting a client here has no effect on that client's ability to log in, their plan/quota used by the wizard, or their `DocumentClient` snapshots already embedded in submitted documents. **This is a real inconsistency in the current mock, not a stale doc.** | Both must collapse into one `profiles` table (Part B). Admin edit/delete becomes `PATCH`/`soft-delete` on `profiles`, admin-only via RLS. Delete must decide whether to cascade, null out, or block when the client has existing `document_requests` (currently the UI claims history "stays on record" — [admin/clients.tsx:206](src/routes/admin/clients.tsx:206) — which argues for a soft-delete/deactivate rather than a hard delete). |
| `buildPreview()` — draft generation | [src/components/WizardSection.tsx:110-136](src/components/WizardSection.tsx:110) | Pure client-side string template — see Part C. | Real backend generation endpoint; see Part C for the full seam analysis. |

**Other mock/localStorage/TODO hits confirmed and already covered above or intentionally excluded:**
- `src/i18n.ts`, `src/locales/es.json`: false positives — "mock" doesn't appear; grep matched `localStorage` (i18n language persistence) and is UI-only, no backend implication.
- `src/routes/pricing.tsx`: matched on "OpenAI"-adjacent copy text in plan descriptions (marketing content), not a mock function.
- Nothing else in `src/` matched `TODO`/`mock`/`localStorage` beyond what's tabulated above (confirmed by full-repo grep).

---

## Part B — Proposed schema

All tables assume Postgres/Supabase with RLS. UUID primary keys (`gen_random_uuid()`) throughout instead of the current `req_${Date.now()}` / `law_${Date.now()}` string IDs.

### `profiles`
Backs `ClientUser` ([src/client/mock/myDocuments.ts:5-17](src/client/mock/myDocuments.ts:5)) and merges in the fields currently duplicated/diverged in `AdminClient` ([src/admin/mock/clients.ts:1-15](src/admin/mock/clients.ts:1)).

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK, FK → `auth.users.id` | 1:1 with Supabase Auth user |
| `name` | text | |
| `email` | text, unique | mirrors `auth.users.email`; kept for convenient joins/display |
| `company` | text, nullable | `AdminClient.company` is nullable; `ClientUser.company` currently is not — reconcile as nullable (matches account.tsx's editable-but-optional usage) |
| `primary_country` | text | named to avoid collision with `parties.party_a_country` etc. |
| `plan` | text (or enum: `essential`\|`business`\|`premium`\|`enterprise`) | `ClientUser.plan` is a capitalized string union (`'Essential'|'Business'|...`); normalize to lowercase enum matching `billing.tsx`'s `PlanKey` ([dashboard/billing.tsx:10](src/routes/dashboard/billing.tsx:10)), display-format at the UI layer |
| `plan_since` | timestamptz | currently only tracked in the disconnected `AdminClient` mock ([admin/mock/clients.ts:8](src/admin/mock/clients.ts:8)) — carry it over |
| `docs_used_standard` | int, default 0 | **Note:** nothing currently increments this (Part A) — schema should default new accounts to 0 and let the generation endpoint be the sole writer, not seed non-zero "used" values as the mock does |
| `docs_quota_standard` | int | |
| `docs_used_premium` | int, default 0 | |
| `docs_quota_premium` | int | |
| `role` | text/enum, default `'client'` | kept even though this table is client-only, for a uniform shape if lawyers/admins are ever folded in |
| `created_at` | timestamptz, default now() | |
| `last_activity_at` | timestamptz, nullable | backs `AdminClient.last_activity` ([admin/mock/clients.ts:14](src/admin/mock/clients.ts:14)), update on login/document submission |

RLS: client can `SELECT`/`UPDATE` only their own row (no `plan`/`docs_*` columns writable by the client — those change only via the billing/generation server paths); admin role can `SELECT`/`UPDATE`/soft-delete any row.

### `lawyers`
Directly matches [src/shared/types/document.ts:72-85](src/shared/types/document.ts:72).

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK, FK → `auth.users.id` | |
| `name` | text | |
| `email` | text, unique | |
| `specialization` | text[] | matches `Lawyer.specialization: string[]` |
| `jurisdictions` | text[] | |
| `languages` | text[] | |
| `active_cases` | int, computed or trigger-maintained | currently a static seed number ([shared/mock/lawyers.ts](src/shared/mock/lawyers.ts:14)); should become `count(*)` of `document_requests` where `assigned_lawyer_id = lawyers.id and status in ('in_review','escalated')`, either a view or a maintained counter |
| `avatar_initials` | text | cosmetic, keep as stored column (admin computes it client-side today — [admin/lawyers.tsx:66](src/routes/admin/lawyers.tsx:66) — fine to keep doing that at write time) |
| `status` | text/enum: `active`\|`inactive` | login already gates on this ([AuthContext.tsx:92](src/shared/context/AuthContext.tsx:92)) — must also be enforced server-side (RLS or a check in the auth flow), not just filtered client-side |
| `created_by` | text | currently a free-text label (`'admin_system'`) — consider FK to the admin's `id` once admin accounts are real, but keep as text if admin identity isn't modeled as its own table |
| `created_at` | timestamptz | |

RLS: lawyer can `SELECT` own row + `UPDATE` nothing (admin manages lawyer records); admin can `INSERT`/`UPDATE`/`SELECT` all.

### `document_requests`
Matches [src/shared/types/document.ts:39-70](src/shared/types/document.ts:39) closely — this is the widest table.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `status` | text/enum matching `DocStatus` ([document.ts:4-13](src/shared/types/document.ts:4)) — `received`\|`generating`\|`generated`\|`pending_review`\|`in_review`\|`approved`\|`rejected`\|`escalated`\|`delivered` | Note: `received`/`generating` are declared in the type but **never actually reached** by current code — `addDocument` jumps straight to `pending_review`/`generated` ([DocumentStoreContext.tsx:93,98-101](src/shared/context/DocumentStoreContext.tsx:93)) with an explicit TODO admitting this is a placeholder for when a real pipeline exists. The real backend should actually use `received` → `generating` → `generated`/`pending_review`, since Part C now gives it a real (if templated) generation step to run through. |
| `document_type` | text | |
| `language` | text | |
| `jurisdiction` | text | |
| `client_id` | uuid FK → `profiles.id` | replaces the denormalized `DocumentClient` snapshot ([document.ts:28-37](src/shared/types/document.ts:28)) embedded per-document; join to `profiles` instead — the current denormalization (which duplicates `docs_used_standard` etc. per-document, frozen at submit time — see e.g. [shared/mock/documents.ts:81-90](src/shared/mock/documents.ts:81)) is a symptom of there being no real join in the mock, not a deliberate design worth preserving |
| `party_a`, `party_a_country`, `party_b`, `party_b_country` | text, text, text nullable, text nullable | flattened from `parties` ([document.ts:47-52](src/shared/types/document.ts:47)); flattening (vs. a JSON column) is fine since the shape is fixed and never varies per document type |
| `effective_date`, `duration`, `amount`, `payment_terms` | date, text nullable, text nullable, text nullable | flattened from `terms` ([document.ts:53-58](src/shared/types/document.ts:53)) |
| `clauses` | text[] | matches `clauses: string[]` — a fixed small vocabulary ([constants/wizardOptions.ts:38-45](src/constants/wizardOptions.ts:38)), array is simpler than a join table here |
| `business_context` | text | |
| `objective` | text | present in the wizard `Form` type ([WizardSection.tsx:33](src/components/WizardSection.tsx:33)) and stored in `JurisDocument.objective` ([document.ts:61](src/shared/types/document.ts:61)) — this is one of the fields the old planning docs predate; confirmed live and required |
| `notes` | text | client-supplied notes |
| `review_type` | text/enum: `included`\|`extra_requested`\|`none` | matches `ReviewType` ([document.ts:18](src/shared/types/document.ts:18)) exactly |
| `generated_draft` | text | starts empty, filled by the Part C endpoint |
| `assigned_lawyer_id` | uuid FK → `lawyers.id`, nullable | |
| `review_notes` | text | |
| `reviewed_at` | timestamptz, nullable | |
| `delivered_at` | timestamptz, nullable | |
| `created_at` | timestamptz, default now() | |

RLS: client can `SELECT` own (`client_id = auth.uid()`) and `INSERT` (via the generation endpoint, not direct insert, so quota/validation isn't bypassable); lawyer can `SELECT`/`UPDATE` (draft, review_notes, status transitions) only rows where `assigned_lawyer_id = auth.uid()`; admin has full access.

### `status_history`
Matches [src/shared/types/document.ts:20-26](src/shared/types/document.ts:20) and the shape `StatusHistoryTimeline` renders ([shared/components/StatusHistoryTimeline.tsx:10-30](src/shared/components/StatusHistoryTimeline.tsx:10)).

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `document_id` | uuid FK → `document_requests.id` | |
| `status` | text/enum (same `DocStatus`) | |
| `by_user_id` | uuid, nullable FK | nullable because `by_role: 'system'` entries (initial submission) have no acting user — [document.ts:23](src/shared/types/document.ts:23) allows `'system'` alongside `'admin'`/`'lawyer'` |
| `by_role` | text/enum: `admin`\|`lawyer`\|`system` | |
| `by_name` | text | current mock stores a display name string directly (`by: string`, e.g. `'Sophie Martin'`, `'Admin'`) rather than resolving through a user id at render time — keep a denormalized `by_name` snapshot so history reads correctly even if the actor's name changes later, alongside `by_user_id` for real joins |
| `at` | timestamptz | |
| `note` | text, nullable | |

Every mutation in Part A (`assignDoc`, `approveDoc`, `rejectDoc`, `escalateDoc`, `deliverDoc`, the initial insert) writes exactly one `document_requests` status update + one `status_history` row — should be one transaction/RPC per action, matching the current `patchDoc` + `appendHistory` pairing done together in [DocumentStoreContext.tsx](src/shared/context/DocumentStoreContext.tsx:154-176).

### Billing / invoices
**Confirm from Part A: yes, this can wait.** The billing page is 100% inert mock data with no working buttons (Download, Add, Upgrade/Downgrade, Cancel plan all lack handlers — [dashboard/billing.tsx:98,184,209,239](src/routes/dashboard/billing.tsx:98)). There's no evidence Stripe keys exist yet (no `stripe` dependency in `package.json`, no `.env` files in the repo). Proposed `invoices` table (for later, once Stripe is confirmed):

| Column | Type |
|---|---|
| `id` | uuid PK |
| `client_id` | uuid FK → `profiles.id` |
| `stripe_invoice_id` | text |
| `amount_cents` | int |
| `currency` | text |
| `status` | text |
| `plan` | text |
| `issued_at` | timestamptz |
| `hosted_invoice_url` | text |

Populated entirely by Stripe webhook (`invoice.paid`, etc.) — not written by app code directly.

### Schema-level inconsistencies flagged (not silently reproduced)
1. **Quota is never incremented anywhere in the current code.** `docs_used_*` are static seed numbers on both `ClientUser` and `AdminClient`. A real schema must decide the increment point explicitly (see Part C — the generation endpoint is that point) rather than copying the mock's "quota that never moves."
2. **Two disconnected client records exist today** (`mockClientUsers` for auth/wizard vs. `mockClients` for the admin client list) with the same people but independently-edited data. The real schema collapses these into one `profiles` table — Admin's edit/delete actions must act on the same row a client logs in with, which is not true in the current mock.
3. **`DocumentClient` is denormalized per-document** ([document.ts:28-37](src/shared/types/document.ts:28)), freezing the client's plan/quota at submission time inside every document row. This isn't a deliberate audit trail; it's an artifact of there being no relational join available in mock data. Real schema uses a foreign key + join.
4. **`received`/`generating` statuses are declared but dead** in current code (Part A/B note above) — worth actually using once there's a real backend to drive the transition, per the TODO at [DocumentStoreContext.tsx:98-100](src/shared/context/DocumentStoreContext.tsx:98).
5. **`objective` and `review_type`** are fully threaded through the type, the mock data, the wizard form, and the client timeline ([ClientStatusTimeline.tsx](src/client/components/ClientStatusTimeline.tsx:41-72) branches display on `review_type`) — these are solid, not half-finished, and belong in the schema as first-class columns exactly as inventoried above.

---

## Part C — The AI seam

### Exact location
`buildPreview(form: Form, selectedClauses: string[], t: TFunction)` — [src/components/WizardSection.tsx:110-136](src/components/WizardSection.tsx:110).

```ts
function buildPreview(form: Form, selectedClauses: string[], t: TFunction) {
  const dash = (v: string) => v || "—";
  return `${(form.documentType || t("wizard.preview.document")).toUpperCase()}
...`;
}
```

It's a pure function: template-interpolates `form` fields (`documentType`, `partyA`/`partyACountry`/`partyB`/`partyBCountry`, `jurisdiction`, `language`, `relationshipType`, `businessContext`, `effectiveDate`, `duration`, `amount`, `paymentTerms`) plus `selectedClauses`, using `t()` for the surrounding scaffold text (headers like "BETWEEN", "MAIN PARAMETERS"). It does **not** read `objective` or `notes` — those are captured in the wizard form and stored on the document, but are not currently fed into the preview text. That's worth flagging for whoever wires the real prompt: the OpenAI call should almost certainly include `objective` and `notes`, even though the placeholder template omits them.

Called from exactly one place: [`handleGenerate`](src/components/WizardSection.tsx:166-180), after `checkAccess()` passes, on a `setTimeout` that simulates latency.

### Proposed real endpoint

`POST /api/document-requests/:id/generate`

1. **Input** — the same structured fields `buildPreview` already consumes, read from the just-created `document_requests` row (not re-sent by the client): `document_type`, `jurisdiction`, `language`, `party_a`/`party_a_country`/`party_b`/`party_b_country`, `effective_date`/`duration`/`amount`/`payment_terms`, `clauses`, `business_context`, `objective`, `notes`.
2. **Auth/authorization** — caller must be the owning client (or admin), document must be in `received`/`generating`/`pending_review` state.
3. **Behavior**:
   - Set `status = 'generating'`.
   - Call the draft producer (interface: `generateDraft(input) => Promise<string>`).
     - **Until the OpenAI key exists**: `generateDraft` is a server-side port of `buildPreview`'s exact template logic (same fields, same structure, same "PLACEHOLDER" framing where the real doc would need clause-specific legal language) — the feature keeps working end-to-end with the same placeholder-quality text it produces today, just generated server-side instead of client-side.
     - **Once the OpenAI key exists**: `generateDraft` is swapped to call OpenAI with the same structured input, returning real drafted legal text.
   - Write `generated_draft`, set `status = 'generated'` (or `'pending_review'` if `review_type !== 'none'`, mirroring the branch already in [DocumentStoreContext.tsx:93](src/shared/context/DocumentStoreContext.tsx:93)), insert the corresponding `status_history` row, and atomically increment `docs_used_standard`/`docs_used_premium` on `profiles` (the quota-increment point flagged as missing in Part A/B).
4. **Response** — the updated document (status + `generated_draft`), so the client can render the same "preview" screen it does today.

### Is the seam clean?

Yes, with one clarification. Tracing `handleGenerate`/`handleSubmitForReview` in [WizardSection.tsx:166-219](src/components/WizardSection.tsx:166):

- `handleGenerate` (lines 166-180) does two things: `checkAccess()` (a synchronous local check today, becomes a server-side quota check embedded in the generate endpoint per above) and `buildPreview()` (the AI seam). Neither needs anything else in the pipeline to change.
- `handleSubmitForReview` (lines 182-219) calls `addDocument()` — this is a **separate** call from generation, and today it happens **after** the preview step, not before. This means the current flow order is: build a preview client-side first (no persistence) → user reviews it → only on "submit for review" does a document get created in the store at all, already carrying `generated_draft: ''` (empty — [DocumentStoreContext.tsx:114](src/shared/context/DocumentStoreContext.tsx:114)), since the previewed text is never actually attached to the created document today.
  - This is itself a small pre-existing gap worth surfacing: even in the current mock, the text shown in the "preview" step is **not** the same string that ends up in `doc.generated_draft` after submission (submission stores an empty string; only the seeded demo documents in `mockDocuments` have non-empty `generated_draft`). Real backend sequencing should fix this rather than reproduce it: create the `document_requests` row first (status `received`), call `/generate` to populate `generated_draft` and move to `generating`→`generated`/`pending_review`, and have the "preview" screen simply display that stored draft — collapsing today's two-step (ephemeral preview, then separate empty-draft submission) into the one real pipeline.
- Nothing else in `WizardSection.tsx` — the quota gate states (`gate_login`, `gate_no_plan`, `gate_quota`), the summary screen, the clause checklist, the confirm checkbox — reads or depends on `generated_draft`'s content. They all key off `genState` and `access`, which are wizard-local UI state untouched by where the draft text comes from.

**Conclusion:** the seam is clean. When the OpenAI key arrives, only the internals of `generateDraft()` change (template → real API call). No other endpoint, no other status transition, no other frontend file needs to change — provided the create/generate sequencing above is fixed once, up front, rather than ported as-is from the wizard's current two-step quirk.

---

## Part D — Build order (no OpenAI required)

Priority-ordered; each item has zero AI dependency and can be fully built and tested today.

1. **Auth (Supabase Auth)** — replace `AuthContext`'s hardcoded-password/`localStorage` login with real signup/login/session/password-change. Highest priority: every other portal depends on `role`/`isAuthed`.
2. **`profiles` + `lawyers` tables with RLS** — collapse the two disconnected client mocks (Part B, inconsistency #2) into one table; migrate `mockLawyers` into a real table with real accounts (fixes the "no credential created" gap flagged in `admin/lawyers.tsx`).
3. **`document_requests` + `status_history` CRUD and status-transition endpoints** — `assignDoc`/`approveDoc`/`rejectDoc`/`escalateDoc`/`deliverDoc`/`updateDraft`/`updateReviewNotes`, each as a transactional endpoint (or Postgres RPC) that updates the row and appends history atomically, exactly mirroring `DocumentStoreContext.tsx`'s existing pairing of `patchDoc` + `appendHistory`.
4. **The `/generate` endpoint with template fallback (Part C)** — build the whole pipeline now (validation, persistence, status transitions, quota increment) with the AI call swapped for ported `buildPreview` logic. This is the one item that both unblocks the wizard end-to-end today and requires zero rework later.
5. **Role-based access control via RLS** — client/lawyer/admin scoping is currently done by client-side array filtering only (e.g. `ClientContext.tsx` filtering `documents` by `d.client.id === user.id`, `LawyerContext.tsx` filtering by `assigned_to === lawyer.id`) — trivially bypassable since nothing stops a client from calling another client's mutation directly. This must move server-side as the tables above are created, not bolted on after.
6. **Quota tracking and enforcement** — server-side `checkAccess()` equivalent inside the `/generate` endpoint, plus the increment step Part A found missing entirely.
7. **Admin lawyer CRUD** — `addLawyer`/`updateLawyer`/`setLawyerStatus`, including real credential creation via Supabase Admin API (currently explicitly stubbed, [admin/lawyers.tsx:71-73](src/routes/admin/lawyers.tsx:71)).
8. **Admin client management** — once `profiles` is the single source of truth, `updateClient`/`deleteClient` become real (likely soft-delete/deactivate given the existing UI copy about preserving document history — [admin/clients.tsx:206](src/routes/admin/clients.tsx:206)).
9. **Client profile self-edit** — wire up `account.tsx`'s currently-inert company/country save ([dashboard/account.tsx:32-37](src/routes/dashboard/account.tsx:32)) to a `profiles` update.
10. **Billing/invoice display** — **deferred**, pending Stripe key confirmation (see below). Not needed to make the rest of the product function; the billing page can keep rendering static/empty state until Stripe is in scope.

---

## Confirmed blockers

- **OpenAI**: confirmed absent by the user. Fully walled off per Part C — nothing else in the build order depends on it.
- **Supabase**: **not yet confirmed one way or the other in this codebase.** No `@supabase/*` dependency in `package.json`, no `.env`/`.env.*` file in the repo, no Supabase client instantiation anywhere in `src/`. Treat as **not yet provisioned** — confirm project URL/anon key/service-role key before starting Part D item 1.
- **Stripe**: **not yet confirmed.** No `stripe` dependency in `package.json`, no `.env` file, no webhook handler or Stripe client anywhere in `src/`. The billing page ([dashboard/billing.tsx](src/routes/dashboard/billing.tsx)) is 100% static mock with no working buttons, so nothing currently depends on Stripe existing. Confirm keys are needed before starting Part D item 10 — everything else in this audit is independent of Stripe.
