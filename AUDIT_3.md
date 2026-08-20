# JurisWoo — Client-Side Audit vs. New Prototype

> **⚠️ Superseded, 2026-08-20.** The client explicitly reversed two of the locked decisions this audit was checking against ("JurisWoo — Client Flow: Build Per Prototype (Supersedes Prior Locked Decisions)"). As of that prompt:
> - **Skip-review is now a real, supported choice** — the wizard's Verification step has 3 real choices, including "no verification requested" (`review_type: 'none'`). This is no longer a violation to flag.
> - **An external local-professional + separate-billing concept is now a real thing to build** (frontend/messaging only, per the project's "frontend only this phase" scope) — the prototype's "professionnel local" / "deux relations, deux facturations" language is now the source of truth for this flow, not something to avoid.
>
> The findings below (Part A/B/C) describe the codebase **before** that reversal and remain accurate as a historical snapshot. Future audits should **not** re-flag `review_type: 'none'`, the local-professional/billing copy, or the 5-step wizard restructure as violations — check them against the newer build prompt instead.

**Scope:** Read-only comparison of the current client-facing codebase against two reference prototypes sent by the client (via Abdullah, 2026-08-19): `JurisWoo_plateforme_prototype.html` (dashboard shell) and `JurisWoo_plateforme_document_questionnaire.html` (5-step wizard). No code was changed for this audit.

**Note on the prototypes:** the questionnaire prototype's step 4 ("Vérification locale") and its "Transparence — deux relations, deux facturations" notice describe an **external local-professional review with separate billing** ("Les honoraires du professionnel local sont indépendants..."), including a literal "Pas de vérification locale demandée" (no local verification requested) radio option. Per the locked decisions for this project, none of that is meant to be built as-is — "local verification" in the real product is the existing *internal* legal-team review, and no opt-out of that review is allowed. This audit checks the current code against the **locked decisions**, not against the prototype's literal external-professional/billing language.

---

## Part A — Wizard review-explanation status

Source: `src/components/WizardSection.tsx` (615 lines, read in full), `src/constants/wizardOptions.ts`, `src/locales/fr.json`. No `src/components/wizard/` subdirectory exists — the entire wizard is one file.

- [x] **⚠️ Step count:** The wizard has **4 steps**, not 5. [`src/constants/wizardOptions.ts:49`](src/constants/wizardOptions.ts:49):
  ```js
  export const WIZARD_STEPS = ["1. Context", "2. Parties", "3. Clauses", "4. Review"];
  ```
  Pane titles per `fr.json`: "Contexte principal", "Parties concernées", "Clauses et paramètres", then step 4 branches internally between review → preview → submitted states rather than being a single named step. There is no distinct "Besoin", "Vérification locale," or "Récapitulatif et validation" step matching the prototype's 5-step layout.

- [x] **✅ Mandatory internal review is explained before submit.** In the preview state (shown before the submit action), [`WizardSection.tsx:487`](src/components/WizardSection.tsx:487) renders (`fr.json:246`):
  > "Ceci est un brouillon généré par IA. Vérifiez-le, puis soumettez-le — notre équipe juridique le contrôlera avant de vous livrer le document final."

  The generated draft text itself also states this (`fr.json:295`, rendered at [`WizardSection.tsx:492`](src/components/WizardSection.tsx:492)):
  > "Il sera révisé par l'équipe juridique de JurisWoo avant livraison — aucun brouillon IA ne vous parvient sans vérification."

  Both appear pre-submit. (The confirmation screen repeats similar copy post-submit at `fr.json:237`/`WizardSection.tsx:449`, which doesn't count toward "prior to submit" but reinforces the same message afterward.)

- [x] **❌ No `objective` field exists.** `Form` type at [`WizardSection.tsx:28-43`](src/components/WizardSection.tsx:28) has no `objective` key. Step 1 instead collects `businessContext` — label "Contexte de l'activité", placeholder "Exemple : mission de conseil, vente de biens, partenariat commercial, distribution, etc." (`fr.json:210-211`, rendered [`WizardSection.tsx:308-316`](src/components/WizardSection.tsx:308)). This asks about business context, not "what are you trying to formalize" in the prototype's `objective` textarea wording — same slot in the flow, different framing.

- [x] **✅ No "skip review" option exists — confirmed absent.** Grep for `skip|no.?review|self.?cert|waive|opt.?out` across `src/` returns only unrelated hits in `shared/mock/documents.ts` and `shared/context/DocumentStoreContext.tsx` (document-status plumbing, not wizard UI). There is also no "Vérification locale" step at all in the current wizard, so there's no included/extra/none radio choice to opt out of in the first place — every submission goes through `handleSubmitForReview` ([`WizardSection.tsx:166-200`](src/components/WizardSection.tsx:166)) unconditionally.

- [x] **⚠️ Summary step is incomplete relative to fields collected.** The summary array ([`WizardSection.tsx:202-212`](src/components/WizardSection.tsx:202)) shows: documentType, jurisdiction, language, parties (partyA/partyB names only), durationAndDate, **amount**, **paymentTerms**, clauses, context (businessContext). Since `objective` doesn't exist (see above), it's correctly absent. But three collected fields are silently dropped from the summary: `relationshipType`, `partyACountry`, `partyBCountry`, and `notes` — all exist in `Form` (lines 28-43) and are filled in during steps 1-3, but none render in the final review.

- [x] **❌ No post-submit status timeline exists.** The submitted screen ([`WizardSection.tsx:443-470`](src/components/WizardSection.tsx:443)) shows a checkmark icon, a title/body, an estimated-delivery row, and one static text line (`fr.json:241`, rendered `WizardSection.tsx:456-457`):
  > "Révision juridique → document final → envoi par email"

  This is plain text with arrow characters — not a stepper component, no done/current/pending states. Nothing resembling the prototype's 4-node timeline (Questionnaire reçu → Génération technique → Vérification locale → Validation finale) exists in this file or elsewhere client-facing.

---

## Part B — Track/detail view status

Source: `src/routes/dashboard/index.tsx` (full read), `src/shared/components/StatusHistoryTimeline.tsx`, `src/client/components/ClientSidebar.tsx`, and a repo-wide grep for `StatusHistoryTimeline`.

- [x] **❌ No "Open & Track" button anywhere; the (i) icon is the only per-document affordance, and only on two statuses.** Actions column ([`dashboard/index.tsx:232-237`](src/routes/dashboard/index.tsx:232)):
  ```tsx
  <td>
    {canDownload(doc.status)
      ? <DownloadButtons doc={doc} />
      : <span className="clt-status-desc">{cfg.desc}</span>
    }
  </td>
  ```
  `canDownload` ([`index.tsx:109-110`](src/routes/dashboard/index.tsx:109)) is true only for `approved`/`delivered`. For every other status (`received`, `generating`, `pending_review`, `in_review`, `escalated`) the Actions cell is plain static text — no button, no link, no click handler. The (i) icon ([`index.tsx:227-229`](src/routes/dashboard/index.tsx:227)) only renders when `doc.review_notes` exists **and** status is `rejected` or `escalated` — it does not appear for `pending_review`, `in_review`, `received`, or `generating`.

- [x] **❌ The (i) icon is dead UI — a native browser tooltip, not a modal.** [`dashboard/index.tsx:227-229`](src/routes/dashboard/index.tsx:227):
  ```tsx
  {doc.review_notes && (doc.status === 'rejected' || doc.status === 'escalated') && (
    <span className="clt-status-note" title={doc.review_notes}>ⓘ</span>
  )}
  ```
  It's a bare `<span>` with an HTML `title` attribute (browser hover tooltip). No `onClick`, no state, no modal component referenced.

- [x] **❌ No per-document progress-bar/percentage visual exists.** The only `width: %`-style code in dashboard-adjacent files is `QuotaBar` ([`dashboard/index.tsx:37-48`](src/routes/dashboard/index.tsx:37)), which renders **subscription quota usage** (docs used vs. quota cap), not a per-document status-completion bar. Other `progress` hits (`src/components/ui/progress.tsx`, `src/components/Hero.tsx`, `WizardSection.tsx`, `error-page.ts`, `documentExport.ts`) are unrelated. No 3-step breakdown or "what happens next" notice exists anywhere client-facing.

- [x] **⚠️ `StatusHistoryTimeline` exists but is admin/lawyer-only — confirmed zero client reuse.** Grep for `StatusHistoryTimeline` across all of `src/` returns exactly 3 files:
  - `src/routes/admin/queue/$id.tsx` — admin-facing, imports and renders it
  - `src/routes/lawyer/queue/$id.tsx` — lawyer-facing, imports and renders it
  - `src/shared/components/StatusHistoryTimeline.tsx` — the component itself, commented "Read-only in both admin and lawyer views — this is an audit trail, not an editable field."

  No file under `src/routes/dashboard/` or `src/client/` imports it. This confirms it's admin/lawyer-only, exactly as built for Fix 10 of the prior flow-fixes pass — there is zero client-facing reuse currently.

- [x] **✅ Real sidebar nav, verbatim from code — 4 items, does not match the prototype's 5.** [`src/client/components/ClientSidebar.tsx:5-10`](src/client/components/ClientSidebar.tsx:5):
  ```tsx
  const navItems = [
    { to: '/dashboard',          label: 'dashboard.sidebar.myDocuments', icon: '📄', exact: true  },
    { to: '/dashboard/new',      label: 'dashboard.sidebar.newDocument', icon: '✦',  exact: false },
    { to: '/dashboard/billing',  label: 'dashboard.sidebar.billing',     icon: '💳', exact: false },
    { to: '/dashboard/account',  label: 'dashboard.sidebar.account',     icon: '⚙',  exact: false },
  ];
  ```
  Resolved labels (`src/locales/fr.json:806-811`): "Mes documents", "Nouveau document", "Facturation", "Mon compte". In order: **My documents → New document → Billing → Account**. There is no standalone "Dashboard" landing item (My documents *is* the dashboard root) and no "Local verification" nav item — instead there's a "Billing" item the prototype's sidebar never had.

---

## Part C — Cross-check against locked decisions

Source: repo-wide grep of `src/` for external-professional/billing language, `WizardSection.tsx` gate logic, `dashboard/index.tsx` and `dashboard/billing.tsx`, and `AUDIT.md`/`AUDIT_2.md`.

- [x] **✅ No external "local professional" billing/invoicing concept exists in client-facing code.** Case-insensitive grep across `src/` for `professionnel local|local professional|external.*fee|distinct.*fee|second.*billing|avocat local|notaire local` returns **zero hits**. The only "invoice" references are the platform's ordinary subscription billing history — `src/routes/dashboard/billing.tsx:31-34` (`MOCK_INVOICES`, e.g. `{ id: 'INV-2026-008', ... plan: 'Business' }`) and locale key `"invoices": "Invoice history"` (`src/locales/en.json:859`) — unrelated to a second, external-professional fee construct. The review workflow (`src/routes/lawyer/queue/$id.tsx`, `src/routes/admin/queue/$id.tsx`) uses only internal lawyer/admin roles, consistent with the locked decision.

- [x] **✅ Billing/quota UI is correctly scoped — not duplicated in the wizard.** `WizardSection.tsx` shows no persistent quota bar, plan badge, or upgrade widget. It only performs an access gate check (`checkAccess()`, [`WizardSection.tsx:90-99`](src/components/WizardSection.tsx:90)) and, when blocked, a one-time dismissible message with a link to `/pricing` ([`WizardSection.tsx:519-529`](src/components/WizardSection.tsx:519)) or an add-on link when quota is exceeded ([`WizardSection.tsx:532-547`](src/components/WizardSection.tsx:532)) — no quota numbers or plan name shown as a standing widget. The real quota/plan/upgrade UI lives correctly on:
  - [`dashboard/index.tsx:116-153`](src/routes/dashboard/index.tsx:116) — `clt-quota-section` with `QuotaBar` for standard/premium, a plan tag (line 146), and an "Upgrade →" link to `/pricing` (line 148)
  - `dashboard/billing.tsx:82-197` — full plan-management section (current plan badge, quota cards, plan comparison grid)

- [x] **⚠️ Cannot verify theme/CSS drift — the prior audit docs never recorded baseline color values.** `AUDIT.md` and `AUDIT_2.md` were grepped for `--[a-z-]+`, hex codes, "navy"/"gold", `:root`, and "css variable" — neither cites a specific CSS custom-property name or hex value to diff against (`AUDIT_2.md:53,56` reference class names and missing rules, not colors). The current theme root (`src/juriswoo.css:5-24`) defines `--jw-*`-prefixed tokens (e.g. `--jw-primary: #0d3b5a`, `--jw-accent: #22b388`, `--jw-bg: #f5fbf9`) — note this naming is unrelated to the prototype's own `--navy`/`--gold` variables, which are just the prototype's internal styling and were never meant to be adopted. Since neither prior audit recorded a baseline, "unchanged vs. drifted" isn't something this audit can confirm from repo content alone — treat as unverified rather than as a violation.

---

## Summary

Both flagged gaps are real and match what was suspected in conversation. **(1) The wizard already tells clients their document will be reviewed by the internal legal team before delivery** — that notice exists, twice, pre-submit ([`WizardSection.tsx:487`](src/components/WizardSection.tsx:487), `WizardSection.tsx:492`) — but the wizard is still 4 steps (not 5), has no `objective` field, and drops several collected fields from the final summary. **(2) The per-document Track/progress detail view is confirmed absent, not partial** — there is no button, no progress bar, and no 3-step breakdown anywhere in client code; the only component that could power it (`StatusHistoryTimeline`) exists but is wired exclusively into admin/lawyer queue pages. The client dashboard instead substitutes a static status description string and, for escalated/rejected rows only, a dead `title`-attribute tooltip icon.

## Recommended next step

Without `juriswoo-client-flow-restructure-prompt.md` present in this repo (it was not found — confirm whether it lives elsewhere or hasn't been created yet), the concrete adjustments implied by these findings are:

1. **Wizard review-explanation fix is largely unnecessary as a "build the notice" task** — it already exists. Any prior draft fix that assumed the notice was missing should be dropped or rescoped to smaller cleanups: restoring `relationshipType`/`partyACountry`/`partyBCountry`/`notes` to the summary step, and optionally replacing the static "Révision juridique → document final → envoi par email" line with a real stepper component if a richer post-submit view is still wanted.
2. **Track/detail view still needs to be built as originally scoped** — nothing here should be adjusted downward. `StatusHistoryTimeline` is a reasonable component to reuse/adapt for the client-facing version rather than building a new one from scratch, since it already renders exactly this kind of audit-trail/progress data for admin and lawyer.
3. **A dedicated "Review status" nav page is likely still needed, not made redundant by current inline notes** — the existing `(i)` tooltip only fires on 2 of 5+ statuses and shows raw `review_notes` text, not a structured timeline; it doesn't cover the "in progress, here's what's next" case the prototype's Track view targets for `pending_review`/`in_review`/`generating` documents.
4. No changes needed regarding local-verification billing or wizard/billing separation — both are already compliant with the locked decisions.
