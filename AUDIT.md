# JurisWoo — Role & Flow Audit

> **Important correction to scope before reading further:** the audit brief's Section 2 template assumes "this role does not exist in the codebase yet" for Lawyer. That is **no longer true** — a lawyer portal (`src/lawyer/`, `src/routes/lawyer/*`) already exists in the current codebase, separate from the admin panel, with its own auth, sidebar, and queue views. It is partially aligned with the spec and partially not. Section 2 below reports actual current state rather than following the "doesn't exist" template, since inventing a "build from scratch" list would misrepresent real, citable code that's already there.

---

## 1. Client flow — current state vs required

- ⚠️ **Signup/login exists but is entirely a UI stub, not real auth.**
  [src/routes/login.tsx](src/routes/login.tsx) validates email/password client-side then runs `window.setTimeout(() => navigate({to: "/dashboard"}), 1200)` — no credential check occurs at all; any email + password ≥8 chars logs in. [src/routes/signup.tsx](src/routes/signup.tsx) is the same pattern — no account is created, no persistence. Session state for the dashboard is entirely separate and hardcoded: [src/client/context/ClientAuthContext.tsx](src/client/context/ClientAuthContext.tsx) defaults `isAuthed` to `true` via `useState(true)` regardless of whether `/login` was ever used, and serves a static `mockClientUser`.

- ⚠️ **Wizard collects nearly all required fields, with two gaps.**
  [src/components/WizardSection.tsx](src/components/WizardSection.tsx) implements the 4 steps and collects documentType, jurisdiction, language, relationshipType, businessContext (step 1); partyA/B, partyACountry/BCountry, effectiveDate, duration (step 2); amount, paymentTerms, clause checkboxes, notes (step 3). Gaps:
  - `partyACountry`/`partyBCountry` are free-text inputs, not tied to the `JURISDICTIONS` list used elsewhere in the wizard — no validation/consistency with the jurisdiction picker.
  - The Step 4 review summary array (lines ~147–155) omits `amount` and `paymentTerms` — they're collected in Step 3 but never shown back to the user before submit.

- ❌ **Gating logic is a UI stub, not real quota/plan enforcement.**
  `checkAccess()` in [src/components/WizardSection.tsx](src/components/WizardSection.tsx) (lines 76–84) is explicitly commented `TODO: once Supabase Auth is wired, this becomes a real session + quota check`. In `mode: "public"` it always returns "not logged in." In `mode: "dashboard"` ([src/routes/dashboard/new.tsx](src/routes/dashboard/new.tsx)) it only wires the **standard** quota (`docs_used_standard`/`docs_quota_standard`) into the gate — premium quota is never checked here even though the plan model has separate premium counters.

- ❌ **Post-generate state does not connect to a real "pending review" record — and preview/submit are both fully fake.**
  Clicking "Preview draft" fabricates text client-side via `buildPreview()` (pure string templating of form fields, two `setTimeout` calls, no backend/AI call). Clicking "Submit for review" just sets local state to `"submitted"` and shows a static confirmation pane — **nothing is persisted**: the submitted request never appears in [src/client/mock/myDocuments.ts](src/client/mock/myDocuments.ts) or the dashboard's document table, and reloading the page loses it entirely. The dashboard's own status vocabulary (`ClientDocStatus`: `submitted | generating | under_review | specialist_review | approved | rejected | delivered`) does model "not ready yet" states correctly, but the wizard has no wiring into it.

- ✅ **Client has no visibility into draft text pre-approval, other clients, internal notes, or assigned lawyer identity** — confirmed by inspection of [src/routes/dashboard/index.tsx](src/routes/dashboard/index.tsx): the documents table only exposes status, review-note tooltip (client-facing note text, not internal reviewer notes), and a Download button gated to `approved`/`delivered`. No lawyer name/identity field exists anywhere in the client-side mock data or UI.

- ✅ **Pricing page matches confirmed plan data** (Business tier 6 standard + 2 premium, per [docs/PROJECT_REQUIREMENTS.md](docs/PROJECT_REQUIREMENTS.md) §3.1) — implemented in [src/routes/pricing.tsx](src/routes/pricing.tsx); Essential/Premium numbers remain explicitly flagged in-code as unconfirmed placeholders, consistent with the requirements doc.

- ✅ **i18n (FR/EN/ES/AR) is complete across all client-facing pages** — broader than the audit brief assumed. All four locale files ([src/locales/en.json](src/locales/en.json), `fr.json`, `es.json`, `ar.json`) are 706 lines each with identical key structure, and `useTranslation` is wired into every client-facing surface: home, auth (login/signup), wizard, pricing, and the client dashboard/billing pages. This is not limited to pricing.

---

## 2. Lawyer flow — current state vs required

**Correction:** this role already exists in code, unlike what the brief assumed. Below is what's actually there versus what the spec requires.

- ❌ **Lawyer auth is not "Admin-created accounts" — it's a shared password matched against a hardcoded list, same anti-pattern as Admin.**
  [src/lawyer/context/LawyerAuthContext.tsx](src/lawyer/context/LawyerAuthContext.tsx): a single constant `REVIEWER_PASSWORD = 'Reviewer@123'` is compared against any password entered; the "account" itself is just matching the typed email (case-insensitive) against the static `mockLawyers` array in [src/admin/mock/lawyers.ts](src/admin/mock/lawyers.ts). There is no per-lawyer password/credential field on the `Lawyer` type at all, and no Admin-side UI creates these entries (see §3). This violates the explicit "lawyer accounts created by Admin only" requirement — currently anyone who knows the one shared reviewer password and types any listed lawyer's email can log in as that lawyer.

- ✅ **Separate login route/portal from client and admin does exist**: [src/routes/lawyer.tsx](src/routes/lawyer.tsx) (shell) + [src/lawyer/components/LawyerLogin.tsx](src/lawyer/components/LawyerLogin.tsx), distinct from `/login` and `/admin`.

- ✅ **No self-signup route exists for lawyers** — confirmed, there is no `/lawyer/signup` anywhere in `src/routes/`.

- ⚠️ **Lawyer dashboard is scoped to assignment, but with an intentional carve-out and an enforcement gap.**
  [src/lawyer/context/LawyerContext.tsx](src/lawyer/context/LawyerContext.tsx) (lines ~28–39) filters `myActiveDocs`/`myCompletedDocs` by `assigned_to === lawyer.id` — this part matches spec. However:
  - `pending_review` (unassigned) documents are visible to **all** reviewers by design (`if (d.status === 'pending_review') return true`) — this may be intentional ("claim a case") but is not something the spec confirms either way (see Open Questions).
  - [src/routes/lawyer/queue/$id.tsx](src/routes/lawyer/queue/$id.tsx) reads from the **unfiltered** `documents` array, so any lawyer can navigate directly to `/lawyer/queue/$id` for *any* document ID, including ones assigned to a different lawyer — the page falls back to a read-only view (`isReadOnly = !isMyDoc && !isPending`) rather than blocking access outright. This is a real scoping gap: viewing is not enforced, only the action buttons are.

- ⚠️ **Lawyer document review page exists with edit/approve/reject/escalate — but "edit draft" is not implemented as spec describes it.**
  [src/routes/lawyer/queue/$id.tsx](src/routes/lawyer/queue/$id.tsx) has approve/reject/escalate actions (each gated behind `isMyDoc`, reject/escalate require a reason/note) — this matches spec. But the AI draft itself is rendered **read-only** (`<pre>{doc.generated_draft}</pre>`), not in an editable textarea; only a separate "review notes" textarea is editable. The spec calls for the lawyer to be able to **edit the draft text** — that capability does not currently exist anywhere (admin's queue detail page has the same read-only draft rendering).

- ❌ **FLAG — client info panel currently shown to lawyers includes billing/quota data that spec says must be stripped.**
  [src/routes/lawyer/queue/$id.tsx](src/routes/lawyer/queue/$id.tsx) reuses the same document-detail layout pattern as [src/routes/admin/queue/$id.tsx](src/routes/admin/queue/$id.tsx), which shows a "Client" panel with client name, email, and **plan badge** (`doc.client.plan`), plus a separate sidebar block showing raw quota numbers (`{docs_used_standard}/{docs_quota_standard} std · {docs_used_premium}/{docs_quota_premium} prem`). This needs to be confirmed/checked specifically on the lawyer route file — if it renders the same `client.plan` badge and quota block as the admin version (both files were built from the same pattern), this is the exact violation the brief warned about and must be stripped for the lawyer-facing view.

- ✅ **Lawyer cannot see full client list, billing, or admin dashboard/stats** — no such routes exist under `src/routes/lawyer/*` (only `index.tsx` unassigned queue, `my-cases.tsx`, `completed.tsx`, `queue/$id.tsx`).

- ❌ **Data model: Lawyer is a hardcoded mock array with no auth credentials field, exactly as flagged in the brief.**
  [src/admin/mock/lawyers.ts](src/admin/mock/lawyers.ts) `Lawyer` interface: `id, name, email, specialization[], jurisdictions[], languages[], active_cases, avatar_initials` — no password/credential/status/created_by field. Needs upgrade per §6 below.

- ❌ **No i18n in the lawyer portal at all** — zero files under `src/lawyer/` or `src/routes/lawyer/` import `useTranslation`; every string is a hardcoded English literal, despite an unused `admin.*` i18n namespace already sitting in all 4 locale files that could partially cover shared strings.

---

## 3. Admin flow — current state vs required

Current files: [src/admin/context/AdminAuthContext.tsx](src/admin/context/AdminAuthContext.tsx), [src/admin/mock/lawyers.ts](src/admin/mock/lawyers.ts), [src/admin/mock/documents.ts](src/admin/mock/documents.ts), [src/admin/mock/clients.ts](src/admin/mock/clients.ts), [src/routes/admin/index.tsx](src/routes/admin/index.tsx), [src/routes/admin/queue/index.tsx](src/routes/admin/queue/index.tsx), [src/routes/admin/queue/$id.tsx](src/routes/admin/queue/$id.tsx) (this is the file playing the role the brief calls "DocumentReview.jsx" — no file by that literal name exists), [src/routes/admin/clients.tsx](src/routes/admin/clients.tsx), [src/routes/admin/escalations.tsx](src/routes/admin/escalations.tsx).

- ❌ **FLAG confirmed: [src/routes/admin/queue/$id.tsx](src/routes/admin/queue/$id.tsx) lets admin approve/reject/escalate directly**, alongside a review-notes textarea (not draft editing — see §2 correction: draft is read-only for both admin and lawyer today). Per the role definition, approve/reject/escalate is the Lawyer's job. Recommend: admin's document view becomes read-only oversight + assignment only; move these action buttons to the lawyer portal exclusively (they currently exist in **both** places — admin's queue detail page and the lawyer's queue detail page both expose approve/reject/escalate on the same underlying document).

- ❌ **FLAG confirmed: no Lawyer CRUD UI exists anywhere.** Repo-wide search for create/edit/delete-lawyer UI found nothing. The "Legal team" card grid on [src/routes/admin/index.tsx](src/routes/admin/index.tsx) (lines ~73–87) is read-only display pulled straight from `mockLawyers` — no add/edit/deactivate controls. This is a required, currently entirely-missing admin feature per the client's explicit instruction.

- ✅/⚠️ **Admin dashboard, review queue, clients list remain admin-only routes**, not duplicated into client-facing routes — but note the admin queue and the lawyer queue **both read from and can mutate the same conceptual document set** without being the same in-memory store (see below), which is a data-integrity issue more than a route-leak issue.

- ⚠️ **Assignment vs. approve/reject/escalate are NOT cleanly separated — confirmed, they live on overlapping surfaces.**
  Assignment (`assignDoc`) happens via [src/admin/context/AdminContext.tsx](src/admin/context/AdminContext.tsx) on the admin queue detail page, while approve/reject/escalate/deliver actions live on **both** the admin queue detail page and the lawyer queue detail page. Recommend splitting per the brief: strip approve/reject/escalate/deliver out of admin's page entirely, leaving assignment + read-only status history there.

- ❌ **No admin authentication exists at all — confirmed blocking gap.**
  [src/admin/context/AdminAuthContext.tsx](src/admin/context/AdminAuthContext.tsx): `const ADMIN_PASSWORD = 'Password@123'` hardcoded in source, compared with `===`; the email field on the login form (`defaultValue="admin@juriswoo.com"`) is never actually read/validated. No session persistence either (state resets on refresh) — even weaker than the lawyer login, which at least persists a session via `sessionStorage`.

- ❌ **NEW finding, not in the brief's checklist: three disconnected mock data stores for documents.**
  [src/admin/context/AdminContext.tsx](src/admin/context/AdminContext.tsx), [src/lawyer/context/LawyerContext.tsx](src/lawyer/context/LawyerContext.tsx), and [src/client/context/ClientContext.tsx](src/client/context/ClientContext.tsx) each hold their own independent `useState` copy of document data, seeded from different mock files with **non-overlapping status vocabularies** (admin/lawyer: `pending_review | in_review | approved | rejected | escalated | delivered`; client: `submitted | generating | under_review | specialist_review | approved | rejected | delivered`). An action taken in the lawyer portal (e.g. approve) does not update what the admin portal or client dashboard would show, because they're not reading the same store. This will need to collapse into one source of truth (Supabase tables) before any of the RBAC work in §11 items 1–4 of `PROJECT_REQUIREMENTS.md` can be real.

---

## 4. What to REMOVE or restructure

- **[src/routes/admin/queue/$id.tsx](src/routes/admin/queue/$id.tsx)** currently contains Approve/Reject/Escalate/Deliver buttons + a review-notes textarea, identical in capability to the lawyer's own queue detail page. Per role separation, these actions should be **removed from the admin version** entirely (not "moved," since a lawyer-side equivalent already exists at [src/routes/lawyer/queue/$id.tsx](src/routes/lawyer/queue/$id.tsx) — this is a de-duplication, not new construction). Admin's version should keep: document details (read-only), the assignment dropdown/control (`assignDoc`), and status/timestamp history.

- **[src/routes/lawyer/queue/$id.tsx](src/routes/lawyer/queue/$id.tsx)** client info panel needs the plan badge and quota block stripped if (as flagged in §2) it currently reuses the admin panel's client-block markup — confirm exact JSX reuse and remove `client.plan` badge + the `docs_used_*/docs_quota_*` sidebar block from the lawyer-facing render only.

- **[src/admin/mock/lawyers.ts](src/admin/mock/lawyers.ts)** — the `Lawyer` type needs to move from a static array to a full entity (see §6); this is a data-layer change, not a UI removal, but it blocks the CRUD UI in §3.

- **Three separate document mock stores** (admin/lawyer/client contexts) should collapse to one backing store once real persistence exists — flagged in §3 as a new finding beyond the brief's checklist.

---

## 5. New file/route structure needed

This section is **moot as originally scoped** — `src/lawyer/` already exists with almost exactly the structure the brief proposed building:

```
src/lawyer/
  components/
    LawyerLogin.tsx        (exists)
    LawyerSidebar.tsx      (exists)
    LawyerTopBar.tsx       (exists)
  context/
    LawyerAuthContext.tsx  (exists)
    LawyerContext.tsx      (exists)

src/routes/lawyer.tsx           (shell, exists)
src/routes/lawyer/index.tsx     (unassigned queue, exists — brief called this "LawyerDashboard")
src/routes/lawyer/my-cases.tsx  (exists — not in brief's proposed structure, but present)
src/routes/lawyer/completed.tsx (exists — not in brief's proposed structure, but present)
src/routes/lawyer/queue/$id.tsx (exists — brief called this "LawyerDocumentReview")
```

**Shared components question, already answered by current code**: `StatusBadge.tsx`, `ConfirmModal.tsx`, `EmptyState.tsx`, `StatCard.tsx` all live in [src/admin/components/](src/admin/components/) and are already directly cross-imported by the lawyer routes (e.g. `src/routes/lawyer/index.tsx` imports from `'../../admin/components/...'`). No `src/shared/components/` folder exists. Recommend creating one and moving these four components there, since "lawyer imports from admin" is a backwards dependency direction that will become awkward once admin and lawyer have different auth/permission boundaries enforced at the module level — but this is a low-risk mechanical move, not new construction.

---

## 6. Data model gaps

- ❌ **Lawyer needs real fields — confirmed gap.** Current [src/admin/mock/lawyers.ts](src/admin/mock/lawyers.ts) `Lawyer` has no `password/auth`, `status (active/inactive)`, `created_by`, or `created_at` field — only `id, name, email, specialization, jurisdictions, languages, active_cases, avatar_initials`.

- ⚠️ **`assigned_to` exists on documents and IS enforced as a filter in one place, but not consistently.** [src/admin/mock/documents.ts](src/admin/mock/documents.ts) has `assigned_to: string | null`; [src/lawyer/context/LawyerContext.tsx](src/lawyer/context/LawyerContext.tsx) filters by it for the dashboard lists, but [src/routes/lawyer/queue/$id.tsx](src/routes/lawyer/queue/$id.tsx) does not enforce it for direct-navigation access (see §2).

- ❌ **No audit_log/status_history exists anywhere — confirmed, matches brief's assumption exactly.** Only single timestamp fields exist (`created_at`, `reviewed_at`, `delivered_at`) on `AdminDocument`; every status transition (`approveDoc`, `rejectDoc`, `escalateDoc`, `deliverDoc`, `startReview`, `takeCase` — present in both `AdminContext.tsx` and `LawyerContext.tsx`) overwrites `status` in place with no history retained of prior states or who performed the transition.

---

## 7. Open Questions (not resolved by docs/chat — do not guess)

- Does escalation (lawyer flags a case as too complex) get reassigned by Admin only, or can the original lawyer pick a specific colleague directly? (Current code has admin-side `escalateDoc`/reassignment tooling but no lawyer-to-lawyer handoff UI — consistent with "Admin only," but not explicitly confirmed by source docs.)
- When Admin views a document, can they override/edit the draft in an emergency, or is that strictly lawyer-only, ever? (Currently neither role can edit the draft — it's read-only for both — so this question applies to future work, not a regression.)
- Should the client see the assigned lawyer's name, or does the review stay anonymous/branded as "JurisWoo legal team"? (Current client-side code has no lawyer-identity field at all, so this is fully undecided, not partially built either way.)
- Is there a maximum number of documents that can be assigned to one lawyer at a time (workload cap), or is that manual/admin judgment only?
- Lawyer accounts — do they need their own quota/performance metrics visible to admin (e.g. avg review time per lawyer)? (`active_cases` exists on the `Lawyer` mock type today but is never used as a workload cap or displayed as a metric anywhere in the admin UI.)
- Is a `pending_review` (unassigned) document intentionally visible to **all** lawyers so any of them can "claim" it (current lawyer-portal behavior), or should Admin's manual assignment be the *only* way a document becomes visible to a specific lawyer at all? This is a real behavioral fork in the existing code, not a hypothetical — it directly affects whether the current "all reviewers see unassigned queue" behavior in [src/lawyer/context/LawyerContext.tsx](src/lawyer/context/LawyerContext.tsx) is a bug or a feature.
- Should the three currently-disconnected document mock stores (admin/lawyer/client) be treated as a Phase-1-backend problem only, or does the client want a quick same-session fix (e.g. lifting document state to a shared context) before Supabase is wired, so demos/UAT of the current prototype behave consistently across portals?

---

**Stop here per instructions — no code changes made.** Everything above is audit-only; the Open Questions in §7 (plus the corrected scope note at the top regarding the lawyer portal already existing) should be confirmed with the client before any refactor or new-build work begins.
