# JurisWoo — Master Project Requirements Document

> Consolidated from: `basic-requirement.md`, `juriswoo-technical-specification-bilingual.md`, `juriswoo-backend-api-handoff-bilingual (1).md`, `juriswoo-landing-page(-en).html`, `juriswoo-pricing-page-bilingual (1).html`, and a review of the current codebase (`src/`).
>
> This is the single source of truth for scope. Where source documents conflicted or left gaps, it is noted under **Open Questions**.

---

## 1. Project Summary

**JurisWoo** is a legaltech platform that lets SMEs (and eventually larger companies) **generate legal documents in a few guided steps using AI**, with a **human legal team validating every document before final delivery**.

Core promise to the client: *"Describe your situation, answer a short guided wizard, and receive a legal document adapted to your country/language — checked by a real legal professional before you get the final, usable file."*

Key product pillars:
1. **AI-assisted drafting** — a multi-step wizard collects structured legal context (document type, jurisdiction, parties, terms, clauses) and an AI pipeline drafts the document.
2. **Human-in-the-loop review** — every AI-generated document is checked by JurisWoo's internal legal team before the client receives the final, downloadable version (PDF, and DOCX for internal/expert use).
3. **Subscription-based access** — document generation is **not** a separate product. It is a **quota included inside each subscription plan** (Essential / Business / Premium / Enterprise). Going over quota or needing more complex handling is sold as **add-ons**, never as a second mandatory subscription.
4. **Cross-border / multilingual positioning** — French is the default site language; the platform (site UI and generated documents) also supports English, Spanish, and Arabic, and documents can target multiple jurisdictions.

### Current state of the repository
- A React 19 + TanStack Start/Router + Tailwind v4 front-end already exists (`src/`) implementing:
  - Marketing site (Hero, Why, How-it-works, Documents, International, CTA, Footer) — `src/components/*`
  - A 4-step wizard (`WizardSection.tsx`) matching the spec's step structure
  - A bilingual/multilingual pricing page (`src/routes/pricing.tsx`) already wired to the plan structure below, with i18n content in `src/locales/{fr,en,es,ar}.json`
  - Auth shell scaffolding (`src/components/auth/AuthShell.tsx`, `/login`, `/signup` routes) — **no real backend auth yet**
  - An internal **Admin panel prototype** (`src/admin/*`, `src/routes/admin/*`) with clients, a document review **queue**, escalations, and mock lawyer/document data (`src/admin/mock/*`) — **entirely mock data, no backend**
- **No backend exists yet.** The wizard currently ends in a front-end-only "submitted" state; there is no API, database, AI integration, PDF/DOCX export, payments, or real authentication.
- Code comments in `pricing.tsx` explicitly flag: Essential/Premium document quotas are **unconfirmed** with the client (only Business's 6 standard + 2 premium is confirmed), add-on prices are from an internal prototype and unconfirmed, and **Stripe/payment is not wired** — all plan CTAs currently route to `/signup`.

This document's job is to turn the above prototype + the requirement docs into one build plan.

---

## 2. Roles & Actors

| Role | Description | Where it lives today |
|---|---|---|
| **Visitor** | Anonymous user browsing the marketing site and pricing page. | `/`, `/pricing` |
| **Client (end user / SME)** | Signs up, subscribes to a plan, runs the wizard, submits document requests, tracks status, downloads final approved documents, can request expert review/add-ons. | `/login`, `/signup`, wizard, (future) client dashboard |
| **Legal Reviewer (in-house lawyer)** | Reviews AI-generated drafts assigned to them, approves/rejects/edits, can escalate complex or out-of-scope cases to a specialized partner. | Modeled in `src/admin/mock/lawyers.ts`, not yet a distinct login role |
| **Admin / Operations** | Manages clients, subscriptions, document queue, escalations, partner assignment, and platform configuration (templates, jurisdictions, pricing). | `src/admin/*` (prototype, single shared password, no role separation yet) |
| **External Partner (local expert)** | Receives escalated cases requiring local legal adaptation in a specific jurisdiction; not a platform user in v1, likely an email/manual handoff initially. | Referenced conceptually in tech spec (`partners` table) |
| **AI Generation Service** | System actor: prompt builder + drafting model that turns structured wizard data into a legal draft. | Not implemented; see §7 |
| **System (backend)** | Orchestrates validation, persistence, generation, export, and status transitions. | Not implemented; see §6–§8 |

**Open question:** Admin panel currently has one shared password and no distinction between "Admin" and "Lawyer/Reviewer" roles or permissions. Production needs at least two roles: **Admin** (full access: clients, pricing, templates, all documents) and **Reviewer** (sees only assigned/queued documents, can approve/reject/escalate, cannot manage billing or users).

---

## 3. Business Model / Packaging (confirmed direction)

Per `basic-requirement.md`, the explicit, confirmed strategic decision is:

- **One subscription = one complete offer.** Document generation is a feature *inside* the subscription, not a second product or second subscription.
- Each plan includes: monitoring/alerts, support level, audits, appointments, applicable languages/jurisdictions, and **a monthly quota of AI documents** (split into *standard* and *premium* document counts).
- Going beyond the quota, or needing something the plan doesn't cover, is sold as **add-ons** (never a second mandatory subscription):
  - Extra standard/premium documents (single or packs)
  - Bilingual output, additional jurisdiction, advanced clause customization, express processing
  - Human expertise: expert review, cross-border review, full local adaptation, 30-minute expert call
- **Every document, regardless of plan, goes through legal-team validation before the client receives the final, usable file.** (Confirmed by user in this session: *"before he gets his document this one will be checked by our legal team and in final he gets his document ready to use."*)
- Explicitly **out of scope** for AI-generated documents at any tier: litigation, pleadings/representation, and reserved regulatory formalities.
- No "unlimited" messaging on any plan — the strategic note in the pricing mockup is deliberate: *"included with a volume adapted to your usage"*, not "unlimited."

### 3.1 Plan structure (as currently reflected in the pricing mockup / `pricing.tsx`)

| | Essential | Business ✅confirmed | Premium | Enterprise |
|---|---|---|---|---|
| Price | €49/mo | €149/mo | €349/mo | Custom |
| Standard docs/mo | 2 | 6 | 12 | Custom |
| Premium docs/mo | 0 | 2 | 8 | Custom |
| Jurisdictions | 1 | 2 | 6 | Custom |
| Languages | 1 | 2 | 3 + bilingual | Custom |
| Expert review | Add-on only | Add-on only | 1/month included | Packaged |
| Risk summary | Basic | Yes | Advanced | Advanced |

**⚠️ Only the Business tier's quota (6 standard + 2 premium) is client-confirmed.** Essential and Premium numbers, and all add-on prices, are internal-prototype placeholders pending client sign-off (see §11 Open Questions).

### 3.2 Add-ons (placeholder pricing, needs confirmation)
- Additional standard document (€19), additional premium document (€49), 5-standard pack (€79), 3-premium pack (€129)
- Additional bilingual version (€15), additional jurisdiction (€25), advanced clause customization (€29), express processing (€39)
- Standard expert review (€90), cross-border expert review (€190), full local adaptation (from €250), 30-min expert call (€120)

---

## 4. Functional Requirements

### 4.1 Marketing site
- Responsive landing page: hero, document categories, value proposition, "how it works", international/cross-border positioning, CTA block, footer.
- Mobile-first navigation, animated sections (already implemented via `useFadeUp` hook).
- Pricing page with plan cards, feature comparison table, add-ons, FAQ, and final CTA — bilingual/multilingual, matching the HTML mockup's structure and tone.
- Default language: **French**. Language switcher to English, Spanish, Arabic (Arabic implies **RTL support** must be verified/implemented across the whole UI, not just the pricing mockup which only had FR/EN toggle logic).

### 4.2 Authentication
- Client signup/login (currently UI-only, `AuthShell`, `/login`, `/signup`).
- Must be connected to real backend auth (email/password at minimum; consider magic link or OAuth later).
- Session/account tied to an active subscription and its usage quota.
- Separate authenticated area for Admin/Reviewer roles with proper RBAC (see §2).

### 4.3 Wizard (document request flow)
Matches the 4-step structure already built in `WizardSection.tsx` and specified in both the tech spec and backend handoff:
1. **Context** — document type, jurisdiction, language, relationship type (B2B/B2C/mixed), business context/description.
2. **Parties** — party A/B names and countries, effective date, duration.
3. **Clauses & parameters** — amount, payment terms, clause selection (confidentiality, termination, GDPR, IP, arbitration, exclusivity, etc.), free-text notes.
4. **Review & generate** — dynamic summary of all previous steps, submit action.

Functional rules:
- Validation before advancing between steps.
- Step state must persist across navigation (don't lose data on back/forward).
- On submit: check the user's remaining quota (standard/premium) for their plan **before** allowing generation; block or upsell an add-on if quota is exhausted.
- On submit: create a `document_request`, call the generation pipeline, and show loading → success (preview) → error states (replacing today's front-end-only "submitted" placeholder).
- After AI generation, request enters the **legal review queue** — the client sees a "pending review" status, not an immediate final download.
- Once approved, client can download the final document (PDF; DOCX for internal/expert use per handoff doc).
- Client can request expert review / add-ons directly from the flow if quota is exceeded or the case is complex/multi-jurisdiction.

### 4.4 AI document generation pipeline
Per the backend handoff, the pipeline is:
1. Normalize the submitted wizard payload.
2. Map request → document template + jurisdiction-specific logic.
3. Select relevant clauses.
4. Build a structured AI prompt (document type, legal context, clauses, parties, economic terms, jurisdiction, language, notes).
5. Call the AI drafting service, receive the draft.
6. Post-process (clean formatting, insert headings, mark placeholders, build preview).
7. Store the generated text; hand off to the export layer.

### 4.5 Legal review & escalation workflow
This is the differentiator confirmed by the client and already partially scaffolded in the Admin prototype (`queue`, `escalations`, `mock/lawyers.ts`):
- Every generated document lands in a **review queue** with status `pending_review`.
- A reviewer (in-house lawyer) opens the document, can: **approve** (→ client can download), **reject/request changes** (→ regenerate or manual edit), or **escalate** to a specialized/local partner if the case needs jurisdiction expertise the in-house team doesn't have (matched by lawyer specialization/jurisdiction/language, as modeled in `mockLawyers`).
- Admin can see all clients, their plan, quota usage (`docs_used_standard/premium` vs `docs_quota_standard/premium`), and all documents across every status.
- Status model (from backend handoff, extended with admin states already implied by the mock data):
  `draft → received → validating → generating → generated → pending_review → in_review → approved/rejected/escalated → export_ready → delivered` (or `failed` at any stage).

### 4.6 Export
- PDF export is mandatory for the client-facing final document (explicit client requirement: *"Legal documents should be in PDF for the user"*).
- DOCX export needed internally for lawyer editing/redlining before approval.
- Optional bilingual export for plans that include it (Premium and above).

### 4.7 Admin panel (build-out of current prototype)
- Client management (list, plan, usage, status).
- Document queue (filterable by status, jurisdiction, plan, reviewer).
- Escalation management (assign to partner/specialist lawyer).
- Reporting: usage per plan, conversion, add-on revenue (Enterprise tier explicitly asks for "reporting + SLA").
- Template/clause library management so new document types/jurisdictions can be added without a code deploy (tech spec explicitly calls for "easy template expansion" and "easy jurisdiction expansion").

### 4.8 Billing
- Subscription billing (recurring, plan-based) + one-off add-on purchases (extra documents, expert review, etc.).
- Quota reset logic per billing cycle; quota carry-over policy needs a decision (see Open Questions).
- Payment provider not yet chosen/wired (Stripe is implied by the "Stripe" TODO comment in `pricing.tsx` but not confirmed).

---

## 5. Non-Functional Requirements

- **Security:** validate/sanitize all inputs server-side; rate-limit the submission endpoint; never expose internal prompt/template logic; secure, access-controlled file delivery for generated documents (they contain confidential business data).
- **Privacy/GDPR:** GDPR-aware architecture end-to-end — documents and wizard answers contain personal and commercial data (party names, countries, amounts); data retention and deletion policy needed.
- **Localization:** French default; English, Spanish, Arabic supported at the UI layer (already in `src/locales`). Arabic requires RTL layout verification. Generated *documents* must support at minimum French/English, with bilingual output as a paid feature for higher tiers.
- **Modularity:** clause engine and jurisdiction logic must be data-driven/config-driven, not hardcoded per document type, so new document types and countries can be added without redeploying core logic.
- **Performance:** good mobile performance for the marketing site and wizard; generation pipeline should give the client fast feedback (loading state) even though actual legal review adds a human delay.
- **Auditability:** generation logs, review actions (approve/reject/escalate), and version history must be tracked (Premium+ tiers explicitly advertise "version history").
- **Reliability:** MVP should favor a **small, reliable set of document types** over broad, unreliable coverage (explicit recommendation in both the backend handoff and tech spec MVP sections).

---

## 6. Data Model (recommended entities)

Combining the tech spec's and backend handoff's suggested tables with what the admin mocks already model. All tables below live in **Supabase Postgres**, with RLS policies scoping `document_requests`/`generated_documents`/etc. to their owning client, and to reviewers only for rows assigned/escalated to them:

- `users` — clients, with role (`client` / `admin` / `reviewer`), plan reference, locale.
- `subscriptions` / `plans` — plan definitions (Essential/Business/Premium/Enterprise), quotas, price, included languages/jurisdictions.
- `document_types` — catalog of supported documents (service agreement, sales agreement, partnership agreement, NDA, T&Cs, freelance agreement for MVP).
- `jurisdictions` — supported countries and their legal-template mappings.
- `document_requests` — one per wizard submission (status, client, plan snapshot, timestamps).
- `document_request_parties` — party A/B details.
- `document_request_terms` — effective date, duration, amount, payment terms.
- `document_request_clauses` — selected clauses per request.
- `clauses` — clause library (confidentiality, termination, GDPR, IP, arbitration, exclusivity, …).
- `generated_documents` — AI output, version, preview text, file references (PDF/DOCX URLs).
- `generation_logs` — pipeline execution/audit trail, errors.
- `review_requests` / review actions — reviewer assignment, approve/reject/escalate history, comments.
- `partners` — external local-expert partners for escalation (jurisdiction, specialization, languages).
- `usage_counters` — per-client, per-cycle standard/premium document counts vs quota (mocked today as `docs_used_*` / `docs_quota_*` on the client object; should become its own table tied to billing cycle).

---

## 7. Suggested API Surface (from backend handoff, mapped onto Supabase)

With Supabase as the backend, most of this is **not** a hand-written REST API — reads/writes to `document_requests`, `generated_documents`, etc. go through the Supabase client SDK directly (governed by RLS), and only the steps that need privileged logic or the OpenAI key become **Edge Functions**:

- `document-requests-create` (Edge Function) *or* direct insert via Supabase client — create a request (payload: document_type, jurisdiction, language, relationship_type, business_context, parties, terms, clauses, notes). An Edge Function is preferable here if quota-check logic (§4.3) must run atomically with creation.
- `generate-document` (Edge Function) — equivalent to `POST /api/document-requests/{id}/generate`: runs the AI pipeline (§4.4), calls OpenAI, writes the draft back. This one **must** be a server-side function since it holds the OpenAI key.
- Request details/status/preview (`GET` equivalents) — plain Supabase client reads against `document_requests` / `generated_documents`, scoped by RLS.
- File URLs — Supabase Storage signed URLs for DOCX/PDF, issued only once a request reaches `approved`/`export_ready`.
- `review-requests-create` (Edge Function or direct insert) — expert review / add-on request.
- Admin/reviewer actions (approve/reject/escalate) — Edge Functions or Postgres RPC functions so status transitions and audit logging (`generation_logs`) happen consistently, not just an ad-hoc client-side update.
- Auth — **Supabase Auth** (email/password to start; magic link/OAuth can follow), with a `role` claim or a `profiles` table distinguishing client/admin/reviewer for RLS and route guards.
- Billing — payment-provider webhook (still needs a receiver — either a Supabase Edge Function or the existing `api/index.js`) that updates `subscriptions`/`usage_counters` on successful payment/renewal; provider itself still unconfirmed (see §11).

---

## 8. Recommended Stack (confirmed)

- **Front end (existing, keep):** React 19, TanStack Start/Router, Tailwind v4, i18next — already built, no migration needed (source docs suggested plain HTML/JS or a later React migration; the repo has already made and moved past that decision).
- **Backend: Supabase (confirmed).** Supabase Postgres for persistence, Supabase Auth for client/admin/reviewer authentication, Supabase Storage for generated PDF/DOCX files, and Supabase Edge Functions (Deno) as the server-side layer that owns validation, the generation pipeline, and the OpenAI call.
  - All entities in §6 become Postgres tables with **Row Level Security (RLS)** policies — this replaces a hand-rolled auth/permissions layer and is the natural place to enforce "client can only see their own requests" and "reviewer can only see assigned/queued documents."
  - The existing `api/index.js` + `vercel.json` front-door can stay as a thin proxy/webhook receiver (e.g. for payment webhooks) if useful, but core backend logic moves into Supabase (Edge Functions + Postgres functions/triggers), not a separate Node server.
- **AI layer: OpenAI API (confirmed).** The prompt-builder/orchestration logic (§4.4) calls the OpenAI API from a Supabase Edge Function — **never from the client** — so the API key stays server-side only (security requirement already noted in §5). Model choice (e.g. GPT-4.1/5-class model for drafting quality vs. cost) is an implementation detail to finalize once the MVP document set is locked (§9).
- **Export tooling:** PDF/DOCX generation — since generation now happens in a Deno Edge Function, prefer libraries with Deno/edge compatibility (e.g. call an HTML→PDF service, or generate DOCX via `docx`-equivalent and render PDF via a headless-Chrome function/service) — needs a concrete choice during Phase 4, as most Node PDF/DOCX libraries (`puppeteer`, `pdf-lib`) assume a Node runtime, not Supabase's Edge Function runtime. A dedicated small Node service (e.g. on Vercel, matching the existing `api/index.js`) purely for export rendering is a reasonable fallback if Edge Functions prove too limited for PDF rendering.
- **Database:** Supabase Postgres (managed), per the entity list in §6.

---

## 9. MVP Scope

**Document types (MVP-confirmed list, do not exceed initially):**
Service agreement, Sales agreement, Partnership agreement, NDA, Terms & Conditions, Freelance agreement.

**MVP must include:**
- Real backend replacing the current front-end-only wizard submission.
- Request validation, persistence, and status tracking.
- AI generation pipeline (even if using a small clause/template set).
- Legal review queue with approve/reject (escalation can follow shortly after).
- PDF export of the approved document.
- One working subscription flow with real quota enforcement for **at least the Business plan** (the only fully confirmed tier) — Essential/Premium can follow once confirmed.

**MVP explicitly excludes:** litigation-type documents, reserved regulatory formalities, white-label/Enterprise custom framework, multi-user team accounts, full partner self-service portal.

---

## 10. Phased Development Plan

### Phase 0 — Alignment (before writing backend code)
1. Resolve all items in §11 Open Questions with the client (pricing quotas, payment provider, admin roles, RTL scope, quota reset/rollover policy).
2. Lock the MVP document-type list and clause library content (legal content itself must come from/be validated by the legal team, not engineering).

### Phase 1 — Backend foundation (Supabase)
1. Provision the Supabase project; create the database schema from the entity list in §6 with RLS policies (client sees own data only; reviewer sees assigned/queue data only; admin sees all).
2. Implement auth via **Supabase Auth** (client signup/login; admin/reviewer login with real roles via a `profiles.role` column or custom claim, replacing the hardcoded admin password in `AdminAuthContext.tsx`).
3. Implement `document_requests` table + insert flow + validation rules (§4.3's quota check belongs here, ideally as a Postgres function/RPC or the `document-requests-create` Edge Function so it's atomic).
4. Wire the existing wizard's submit action to Supabase (client SDK insert, or the Edge Function) instead of the current front-end-only placeholder, with loading/success/error states as specified in §4.3.

### Phase 2 — Generation pipeline (OpenAI via Edge Function)
1. Build the prompt builder + clause selection logic for the MVP document types.
2. Implement the `generate-document` Supabase Edge Function that calls the **OpenAI API** with the built prompt (API key stored as a Supabase secret, never exposed to the client).
3. Implement post-processing and preview generation, writing results to `generated_documents`.
4. Add generation logging (`generation_logs`) for auditability, including OpenAI errors/timeouts.

### Phase 3 — Review workflow
1. Turn the current admin mock queue (`src/admin/mock/documents.ts`, `lawyers.ts`) into real, database-backed screens.
2. Implement approve/reject/escalate actions with status transitions and audit trail.
3. Implement reviewer assignment (manual first; auto-matching by jurisdiction/language/specialization later, mirroring `mockLawyers` fields).

### Phase 4 — Export & delivery
1. PDF export (mandatory) and DOCX export (internal).
2. Secure, access-controlled download for the client once `approved`.
3. Bilingual export for eligible plans.

### Phase 5 — Billing & quotas
1. Integrate payment provider (confirm choice — see Open Questions) for subscriptions.
2. Implement per-cycle usage counters enforcing standard/premium quotas per plan.
3. Implement add-on purchase flow (extra documents, expert review, bilingual, jurisdiction, express processing).

### Phase 6 — Hardening & launch readiness
1. Security pass: input sanitization, rate limiting, secure file delivery, prompt-logic isolation.
2. GDPR review: data retention/deletion, consent, data processed by the AI layer.
3. Monitoring/error handling/logging across generation and review pipelines.
4. Load/perf pass on marketing site + wizard; verify RTL (Arabic) across the full UI, not just pricing.
5. Admin capability to edit templates/clauses/jurisdictions without a deploy.

---

## 11. Open Questions (need client confirmation before/while building)

1. **Essential and Premium plan document quotas** are unconfirmed placeholders — only Business (6 standard + 2 premium) is client-confirmed. Must be confirmed before billing/quota logic is built.
2. **All add-on prices** (extra documents, bilingual, jurisdiction, express, expert review tiers) are internal-prototype numbers — need client sign-off.
3. **Payment provider** — Stripe is implied by a code comment but not confirmed as the chosen provider. (Backend is now confirmed as Supabase and AI as OpenAI — see §8 — but billing/payments is still open.)
4. **Admin/reviewer role separation** — today it's one shared admin password with no distinction between full Admin and a Reviewer/Lawyer role with restricted access. With Supabase Auth this becomes a `role` column + RLS policy design decision.
5. **Quota rollover/reset policy** — do unused standard/premium documents roll over to the next billing cycle, or reset to zero?
6. **Escalation-to-partner mechanics** — is this a manual/email handoff in v1, or does the partner get platform access? Not specified in source docs.
7. **OpenAI model choice & cost control** — which model (drafting quality vs. cost), and whether usage is metered/limited beyond the document quota itself (e.g. token-length caps per document type) to control OpenAI spend.
8. **PDF/DOCX rendering approach under Supabase Edge Functions** — Edge Functions run on Deno, so the Node-oriented libraries named in the handoff doc (`puppeteer`, `pdf-lib`, `docx`) may not run there directly; needs a concrete choice (a rendering microservice, a third-party HTML-to-PDF API, or keeping export in a small Node service) before Phase 4.
9. **Arabic RTL scope** — locale file exists (`ar.json`) but only the pricing mockup demonstrates a language toggle (FR/EN only, no RTL handling shown). Confirm whether Arabic is launch-scope or a later addition.
10. **Document retention/expiry** — how long are generated drafts and final PDFs stored in Supabase Storage, and what's the deletion policy for GDPR purposes?
11. **Enterprise tier** is described only as "custom" everywhere (quota, pricing, features) — needs a real sales/scoping process defined outside the self-serve flow.

---

## 12. Source Documents Reference

| File | Content |
|---|---|
| `docs/basic-requirement.md` | Client's packaging/business-model reasoning: one subscription with included document quota, not a stacked second subscription; confirms human legal-team review before final delivery. |
| `docs/juriswoo-technical-specification-bilingual.md` | Project overview, objectives, current deliverables, recommended stacks, core modules, DB entities, functional/non-functional requirements, MVP scope — bilingual FR/EN. |
| `docs/juriswoo-backend-api-handoff-bilingual (1).md` | Concrete API endpoints, payload shapes, status model, validation rules, AI pipeline steps, export/security recommendations — bilingual FR/EN. |
| `docs/juriswoo-landing-page.html` / `-en.html` | Visual/theme mockup for the marketing site (French/English variants) — used as the design reference already implemented in `src/components/*`. |
| `docs/juriswoo-pricing-page-bilingual (1).html` | Visual/theme + copy mockup for the pricing page, including the plan grid, comparison table, add-ons, FAQ — largely already implemented in `src/routes/pricing.tsx`. |
