# Audit 12 — Design System Inventory + Company Incorporation Structure

Read-only audit. No code, no schema, no new components. Source for the incorporation feature: `JurisWoo_Creation_Entreprise_FINAL_v2_corrige_1.html` (provided, found at `C:\Users\user\Downloads\JurisWoo_Creation_Entreprise_FINAL_v2_corrige_1.html` — not part of this repo).

---

## Part 1 — Current design system inventory

The app's real design system lives in one file, [src/juriswoo.css](src/juriswoo.css) (~5600+ lines, one global stylesheet, `jw-`/`clt-`/`adm-`/`lwy-` prefixed classes by area), plus a handful of shared React components. Nothing is a component library (no `.module.css`, no styled-components) — it's class-name convention + one CSS file, consistently reused across the client wizard, dashboards, and auth pages.

### 1.1 Color tokens / CSS variables

Defined once at [juriswoo.css:5-23](src/juriswoo.css#L5-L23), used everywhere via `var(--jw-*)`:

```css
--jw-bg: #f5fbf9;            --jw-bg-soft: #eef7f4;
--jw-white: #ffffff;         --jw-text: #0f172a;         --jw-muted: #64748b;
--jw-border: #d9e5e1;
--jw-primary: #0d3b5a;       --jw-primary-2: #135376;    /* navy */
--jw-accent: #22b388;        --jw-accent-2: #6ed2b7;     --jw-accent-soft: #dff7ef;  /* teal/green */
--jw-success-soft: #e8fbf5;
--jw-shadow-sm / --jw-shadow-md;
--jw-radius: 22px;  --jw-radius-md: 18px;  --jw-radius-sm: 12px;
--jw-gradient: linear-gradient(135deg, #0d3b5a 0%, #135376 50%, #22b388 130%);
```

**Important for the build prompt:** the mockup's own `:root` (`--blue:#1f4b99`, plain navy/blue, no teal) is a *different, unrelated palette*. The mockup must **not** be restyled 1:1 — every screen it defines needs to be rebuilt against `--jw-primary`/`--jw-accent`/the gradient above, the same way the wizard and dashboards already are.

### 1.2 Buttons

[juriswoo.css:52-110](src/juriswoo.css#L52-L110):
- `.jw-btn` — base (padding, radius, flex, transition)
- `.jw-btn-primary` — gradient background + shadow, lifts 1px on hover, `:disabled` → 0.75 opacity, no lift
- `.jw-btn-outline` — white bg, bordered, primary-colored text
- `.jw-btn-ghost` — transparent, primary-colored text
- `.jw-btn-sm` — compact sizing modifier
- `.jw-btn-text` — plain link-styled button (used for "← Edit and regenerate", "← Start a new document" in [WizardSection.tsx](src/components/WizardSection.tsx))

The mockup's `.primary`/`.back` buttons map directly to `.jw-btn-primary`/`.jw-btn-outline`.

### 1.3 Form fields

[juriswoo.css:517-546](src/juriswoo.css#L517-L546), used throughout `WizardSection.tsx`:
- `.jw-field` (+ `.jw-field.full` for full-width grid cells), `.jw-label`
- `.jw-input`, `.jw-select`, `.jw-textarea` — shared border/radius/focus-ring styling
- `.jw-input-icon-wrap` / `.jw-input--with-icon` ([juriswoo.css:1480-1503](src/juriswoo.css#L1480-L1503)) — icon-prefixed inputs, used on auth pages ([signup.tsx](src/routes/signup.tsx))
- `.jw-field-error` ([juriswoo.css:1532-1537](src/juriswoo.css#L1532-L1537)) — the required-field error pattern (red, 12px, 500 weight), first built for auth pages, just extended to the wizard in the previous phase (`stepErrors` in [WizardSection.tsx](src/components/WizardSection.tsx))

### 1.4 Card-grid patterns (directly reusable for incorporation's country/form-choice screens)

- `.jw-juris-card` / `.jw-juris-card__flag` / `.jw-juris-card__name` / `.jw-juris-card__cta` ([juriswoo.css:930-969](src/juriswoo.css#L930-L969)) — the wizard's jurisdiction-picker cards (flag + name + CTA, `.on` = selected state). This is the exact shape of the mockup's country-choice cards (`#frChoice`/`#dzChoice`) and legal-form choice cards (`choiceHtml()` in the mockup).
- `.jw-doctype-card` / `__name` / `__desc` / `__price` ([juriswoo.css:971-1010](src/juriswoo.css#L971-L1010)) — the document-catalog browse cards (name, description, price, `.on` = selected). Same shape needed for a legal-form picker card with a description line (SASU/SAS/EURL/etc.).
- `.jw-doc-category` / `__title` ([juriswoo.css:1034-1043](src/juriswoo.css#L1034-L1043)) — grouped-heading-over-card-grid layout, used for the catalog's 5 categories; same mechanic the incorporation flow would need to group legal forms or documents if grouping is ever wanted.

### 1.5 Step indicator + progress bar

[WizardSection.tsx:475-496](src/components/WizardSection.tsx#L475-L496) + [juriswoo.css:705-757](src/juriswoo.css#L705-L757):
- `.jw-wizard-layout` (sidebar + card two-column layout), `.jw-aside` (sidebar wrapper)
- `.jw-step-pills` / `.jw-step-pill` (`.on` = current) — the numbered/labeled step list in the left rail, clickable to jump (now validation-gated, see the previous phase's work)
- `.jw-progress` / `.jw-progress.lg` with `i`/`i.on` dot segments ([juriswoo.css:477-496](src/juriswoo.css#L477-L496)) — the small dot-progress bar under the wizard card title (`[0,1,2,3,4].map(...)` in WizardSection)

This is functionally equivalent to the mockup's own `.steps`/`.step`/`.num` left rail + `.progress`/`.track`/`.fill` percentage bar — but the mockup's version is **static-length** (hardcoded arrays), while incorporation needs a **variable-length** step list per country+legal-form (see Part 3).

### 1.6 Checklist / status-pill patterns

- `.jw-check-list` / `.jw-check` ([juriswoo.css:792-813](src/juriswoo.css#L792-L813)) — currently just a checkbox+label row (used for the wizard's clause checkboxes), **not** a name+status-pill row like the mockup's `.check` (label/description on the left, colored status badge on the right, optional action button). Reusable as a base row/border pattern, but the "status pill" part needs pulling from §1.7 below, not from `.jw-check` itself.
- `.clt-status` / `.clt-status--submitted` / `--generating` / `--under-review` / `--specialist` / `--approved` / `--rejected` / `--delivered` / `--generated` ([juriswoo.css:5333-5420](src/juriswoo.css#L5333-L5420)) — the client dashboard's colored status-badge component (dot + label), driven by `StatusBadge` in [dashboard/documents.tsx](src/routes/dashboard/documents.tsx#L84-L92). This is the **direct existing equivalent** of the mockup's `doc-included`/`doc-client`/`doc-created`/`doc-obtain`/`doc-uploaded` pill styles — same visual language (colored pill, not a full badge component swap), just needs new status keys added for the incorporation doc categories rather than a new pill mechanism invented from scratch.
- `.jw-summary` / `.jw-summary-row` ([juriswoo.css:815-843](src/juriswoo.css#L815-L843)) — the wizard's final review/label-value list (used in the Validation step). Direct equivalent of the mockup's Paiement/Finalisation `.notice` recap blocks.
- `.jw-notice` ([juriswoo.css:874-884](src/juriswoo.css#L874-L884)) — info callout box, same visual role as the mockup's `.notice` (used everywhere in the mockup for "JurisWoo prépare..." explanatory text).
- `.jw-gate` ([juriswoo.css:1145-1163](src/juriswoo.css#L1145-L1163)) — the wizard's login/no-plan/quota gating panel, reusable if incorporation needs a similar "you must be logged in / on a plan to continue" gate.

### 1.7 Tiered pricing cards (directly reusable for France's 3-tier Formule step)

`.jwp-plan` / `.featured` / `.jwp-reco` / `.jwp-cta-primary` / `.jwp-cta-secondary`, defined and used in [PricingSection.tsx](src/components/PricingSection.tsx#L57-L95), reused again in [routes/pricing.tsx](src/routes/pricing.tsx) and [dashboard/billing.tsx](src/routes/dashboard/billing.tsx). This is a ready-made 3-tier-with-one-recommended card layout — exactly the shape of the mockup's France "Formule" step (Essentiel 79€ / Accompagné 149€ / Premium 229€, one implicitly featured). No need to build the mockup's own `.plans`/`.plan`/`.plan.featured`/`.tag` styling from scratch.

### 1.8 Sidebar nav (collapsible) — confirmed output of the recent UI-improvement work

- `useSidebarCollapse(storageKey)` — [shared/lib/useSidebarCollapse.ts](src/shared/lib/useSidebarCollapse.ts) — a small shared hook: reads/writes a `localStorage` boolean per portal (`jw-sidebar-collapsed-client`, etc.), defaults to collapsed under 1280px via `matchMedia`. **Genuinely shared** — confirmed in use by all three portal sidebars:
  - [client/components/ClientSidebar.tsx:33](src/client/components/ClientSidebar.tsx#L33)
  - `admin/components/Sidebar.tsx`
  - `lawyer/components/LawyerSidebar.tsx`
- Nav-item structure ([ClientSidebar.tsx:72-92](src/client/components/ClientSidebar.tsx#L72-L92)): `.clt-sidebar__nav` → `.clt-sidebar__link` (+ `.clt-sidebar__link--active` via TanStack Router's `activeProps`), each with a `lucide-react` icon in `.clt-sidebar__link-icon` + label. Same pattern (different prefix, `adm-`/`lwy-`) on the other two sidebars.
- Collapse toggle button: `.clt-sidebar__collapse-toggle` with an inline chevron SVG, `title`/`aria-label` swapping between "collapse"/"expand" translation keys.
- If "Créer mon entreprise" gets its own top-level nav entry (the mockup shows it as a sidebar link, `＋ Créer mon entreprise`), it's a one-line addition to the existing `navItems` array in `ClientSidebar.tsx` — no new sidebar mechanism needed.

### 1.9 Language switcher — confirmed output of the recent UI-improvement work

[shared/components/LanguageSwitcher.tsx](src/shared/components/LanguageSwitcher.tsx) — a single shared component (`.jw-lang-switch` / `.jw-lang-pill`, `.on` = active), reads/writes `i18n` + `localStorage['jw-lang']`, applies `dir="rtl"` for Arabic via `applyDocumentDirection`. Confirmed used in **six** places: `ClientTopBar.tsx`, `admin/components/TopBar.tsx`, `lawyer/components/LawyerTopBar.tsx`, the public `Navbar.tsx` (twice — desktop + mobile), and `AuthShell.tsx`. Any new incorporation screen reachable from the client dashboard already gets this for free via `ClientTopBar` — nothing to build.

### 1.10 Responsive patterns worth reusing

- `.adm-table--cards` ([juriswoo.css:3900-3924](src/juriswoo.css#L3900-L3924)) and `.clt-table--cards` ([juriswoo.css:5569-5603](src/juriswoo.css#L5569-L5603)) — both collapse a `<table>` into stacked label/value "cards" below a breakpoint via `td[data-label]::before`. Used today in the client documents table and admin queue tables. Relevant if the incorporation "Documents" step's checklist is ever rendered as a table rather than the `.jw-doctype-card`-style rows suggested above.
- Global media query at [juriswoo.css](src/juriswoo.css) — the wizard's own `.jw-wizard-layout` collapses from the two-column (sidebar + card) layout to stacked on mobile (mirrors the mockup's own `@media(max-width:900px){.steps{grid-template-columns:repeat(3,1fr)}}` intent, but via the app's existing breakpoint conventions, not new ones).

### 1.11 Existing multi-stage timeline precedent (not a wizard, but relevant)

[client/components/VerificationDetail.tsx](src/client/components/VerificationDetail.tsx) builds a real 5-stage `done`/`current`/`upcoming` timeline from actual document status history (not a fixed step array) — the closest existing precedent in the app for "a progress UI driven by dynamic state" rather than a fixed step list. Worth a look if incorporation's per-form step count needs to be computed rather than hardcoded (see Part 3).

---

## Part 2 — Structural inventory of the company-incorporation feature

Source: `JurisWoo_Creation_Entreprise_FINAL_v2_corrige_1.html`, single-file prototype, all logic in one inline `<script>`, state kept in a plain JS object `D` persisted to `localStorage['jw_company']` (no backend at all).

### 2.1 `FORM_WORKFLOWS` — transcribed exactly

**France** (`forms=["SASU","SAS","EURL","SARL","EI"]` when picking a form at step 2):

| Form | Label | Steps (in order) |
|---|---|---|
| `SASU` | SASU | Projet → Forme juridique → Dénomination & siège → Président → Capital & apports → Statuts → Annonce légale → Documents → Mandat JurisWoo → Formule → Paiement → Dépôt → Finalisation *(13 steps)* |
| `SAS` | SAS | Projet → Forme juridique → Dénomination & siège → Associés & président → Capital & apports → Statuts → Annonce légale → Documents → Mandat JurisWoo → Formule → Paiement → Dépôt → Finalisation *(13 steps)* |
| `EURL` | EURL | Projet → Forme juridique → Dénomination & siège → Gérant → Capital & apports → Statuts → Annonce légale → Documents → Mandat JurisWoo → Formule → Paiement → Dépôt → Finalisation *(13 steps)* |
| `SARL` | SARL | Projet → Forme juridique → Dénomination & siège → Associés & gérant(s) → Capital & apports → Statuts → Annonce légale → Documents → Mandat JurisWoo → Formule → Paiement → Dépôt → Finalisation *(13 steps)* |
| `EI` | Entreprise individuelle | Projet → Forme juridique → Identité & activité → Domiciliation → Activité réglementée → Documents → Mandat JurisWoo → Formule → Paiement → Guichet unique → Finalisation *(11 steps — no Capital/Statuts/Annonce légale, no "Dépôt" — uses "Guichet unique" instead)* |

**Algérie** (`forms=["EURL","SARL","SNC","SPA"]` when picking a form at step 2):

| Form | Label | Steps (in order) |
|---|---|---|
| `EURL` | EURL | Projet → Forme juridique → Dénomination → Siège & local → Associé unique & gérant → Capital → Statuts & notaire → Publication → Documents → Dossier CNRC → Pack Algérie → Paiement → Finalisation *(13 steps)* |
| `SARL` | SARL | Projet → Forme juridique → Dénomination → Siège & local → Associés & gérant(s) → Capital → Statuts & notaire → Publication → Documents → Dossier CNRC → Pack Algérie → Paiement → Finalisation *(13 steps)* |
| `SNC` | SNC | Projet → Forme juridique → Dénomination → Siège & local → Associés & gérance → Capital → Statuts & notaire → Publication → Documents → Dossier CNRC → Pack Algérie → Paiement → Finalisation *(13 steps)* |
| `SPA` | SPA | Projet → Forme juridique → Dénomination → Siège & local → **Actionnaires** → Capital → **Organes de gestion** → Statuts & notaire → Publication → Documents → Dossier CNRC → Pack Algérie → Paiement → Finalisation *(14 steps — the only Algeria form with an extra "Organes de gestion" step)* |

Note: a separate, shorter `STEPS` object (France: 11 generic entries, Algérie: 11 generic entries, each `[title, subtitle]`) also exists in the script but is **dead code** — `S` is immediately overwritten by `renderSteps()`/`render()` from `currentWorkflow().steps` every time. The real, live step list is always `FORM_WORKFLOWS[country][form].steps`. Don't transcribe `STEPS` into a build prompt as if it were used.

### 2.2 Document checklist structure

Each `docs` entry is a 3-tuple: `[name, providedBy, statusText]`. `providedBy` is either `"Client"` or `"JurisWoo"` (Algeria adds `"JurisWoo + notaire"` for Statuts rows). The actual **displayed** status category is derived, not stored directly — `docCategory(d)` in the mockup ([line 141-147](#)):

```
if providedBy === "Client"          → { key: "client",   label: "À télécharger" }        (blue pill, doc-client)
else if statusText includes "Préparation" → { key: "created",  label: "Créé par JurisWoo" }   (purple pill, doc-created)
else if statusText includes "Obtention"   → { key: "obtained", label: "Obtenu par JurisWoo" }  (orange pill, doc-obtain)
else                                  → { key: "included", label: "Compris dans le service" }  (green pill, doc-included)
```

So the *raw* third field (`"Obligatoire"`, `"Selon le cas"`, `"Si activité réglementée"`, etc.) is just descriptive sub-text shown under the doc name — it is **not** the category driver. Only `providedBy` + whether the raw text contains the literal substrings `"Préparation"` or `"Obtention"` decide the pill. A 5th visual state, `doc-uploaded` ("Téléchargé ✓", green), appears once `D.uploadedDocs[n]` is true — i.e. once the client has "uploaded" (in the prototype: just clicked a button that flips a boolean, no real file).

Full per-form document lists (name / who / raw status text) — France:

- **SASU** (9 docs): Pièce d'identité du président (Client/Obligatoire) · Justificatif du siège social (Client/Obligatoire) · Déclaration de non-condamnation + filiation (Client/Obligatoire) · Statuts SASU (JurisWoo/Préparation) · Attestation de dépôt des fonds (JurisWoo/Selon le cas) · Attestation de parution (JurisWoo/Obtention) · Mandat de formalités (Client/Si JurisWoo dépose) · Autorisation / qualification (Client/Si activité réglementée) · Déclaration des bénéficiaires effectifs (JurisWoo/Préparation)
- **SAS** (10 docs): same shape as SASU plus "Pièces d'identité des associés concernés" (Client/Selon dossier) and "Rapport du commissaire aux apports" (JurisWoo/Si apports concernés) instead of the SASU-specific wording; "Déclarations..." pluralized "Pour dirigeants concernés"
- **EURL** (10 docs): same family as SASU, with "Rapport du commissaire aux apports" (JurisWoo/Si nécessaire) added
- **SARL** (11 docs): same family as SAS, gérant(s) plural throughout
- **EI** (6 docs): Pièce d'identité de l'entrepreneur (Client/Obligatoire) · Justificatif de domiciliation (Client/Obligatoire) · Déclaration de non-condamnation + filiation (Client/Obligatoire) · Justificatif du local / domiciliation (Client/Selon situation) · Autorisation / diplôme / qualification (Client/Si activité réglementée) · Mandat de formalités (Client/Si JurisWoo dépose) — notably **no JurisWoo-provided docs at all** for EI

Algeria — every form adds Algeria-specific documents not present in the France lists: Extrait d'acte de naissance, Extrait de casier judiciaire, Justificatif du local / contrat de location notarié, Certificat / réservation de dénomination (JurisWoo/Obtention), Statuts (`JurisWoo + notaire`/Préparation), Preuve de publication BOAL + quotidien (JurisWoo/Obtention), Quittance droits de timbre (JurisWoo/Contrôle — a 3rd raw-status word not used in France), Reçu droits d'immatriculation RC (JurisWoo/Contrôle), Agrément / autorisation (Client/Si activité réglementée). SPA additionally has "Documents de capital / souscription" (`JurisWoo + notaire`/Selon montage).

### 2.3 Pricing structure

- **France** — presented at the **"Formule"** step (always second-to-last before Paiement): 3 flat tiers, no per-form price variation — Essentiel 79€ HT / Accompagné 149€ HT / Premium 229€ HT, selection stored as `D.plan` (string `"79"|"149"|"229"`), no tier is marked visually "featured" in the mockup's own markup (unlike the app's real `PricingSection.tsx` which does mark one `.featured` — worth deciding deliberately, not copying blindly).
- **Algeria** — presented at the **"Pack Algérie"** step (same position, second-to-last before Paiement): single flat price, **€2,490**, no tier choice — it's a pre-selected `.choice.selected` card with no `onclick`.
- **Paiement** step reads back whichever was chosen: `country==="Algérie" ? "2 490 €" : (D.plan ? D.plan+" € HT" : "À sélectionner")`, alongside a recap of the chosen form and company name. This is the only screen that actually triggers `pay()` (which just flips `D.paid=true` in localStorage — no real Stripe call in the prototype).

### 2.4 Other structural mechanics

- **Progress bar math**: `Étape {i+1} sur {W.steps.length}`, percentage `= round((i+1)/W.steps.length*100)`, fill width same value — purely index-over-length, recalculated every render since `W` (and therefore `steps.length`) changes whenever country or form changes.
- **Country switch behavior**: `setCountry(v)` **hard-resets** `i=0, D.form="", D.plan="", D.paid=false` — i.e. switching country at any point throws away form selection, chosen plan, and payment state (but *not* the rest of `D`'s collected field values — those persist across a country switch, which is arguably a mockup bug/oversight worth a deliberate decision rather than silent replication).
- **Step-content dispatch is by step *name string***, not by index — `render()` branches on `step===` / `.includes()` checks against the current step's label (e.g. any step literally named "Président", "Gérant", "Associé unique & gérant", etc. all render the same "director" form fields block). This means the mapping from step-name → screen-content is a second, separate table implicitly encoded in a long if/else chain (documented above under §2.1/§2.2 rendering, plus the generic fallback block for any step name not otherwise matched at [line 277-278]).
- **Two steps hide the bottom Next/Back bar entirely** (`bottomActions.style.display = (i===0||i===1) ? "none" : "flex"`) — Projet and Forme juridique each have their own inline "Suivant →" button instead, and the legal-form step's inline Next is disabled until `D.form` is set (`${D.form?"":"disabled"}`) — i.e. there already *is* a same-page required-selection gate in the mockup for step 2, just not for any other step (no required-field validation exists anywhere else in the prototype — every text field is fully optional, `save()` just dumps whatever's present into localStorage).
- **Step 1 (index 1, "Forme juridique") never shows a visible Next in the main bottom bar** either way (`next` button hidden whenever `i===1`) — only the inline one described above.
- Global "toast" notification (`#toast`, `.toast`) — a small fixed-position "Progression enregistrée" confirmation flashed for 1.2s after every save/upload/pay action.

---

## Part 3 — Gap analysis

### 3.1 Genuinely new infrastructure — nothing today covers this

- **Variable-length, per-country-and-per-legal-form step workflows.** The current wizard ([WizardSection.tsx](src/components/WizardSection.tsx)) has exactly 5 fixed steps (`WIZARD_STEP_KEYS`) regardless of what document type is chosen — the step *list itself* never changes shape. Incorporation needs a step list that's 6–14 items long depending on country (2) × legal form (5 in France, 4 in Algeria) — that's a real branching-workflow engine, not a config tweak to the existing wizard.
- **Schema-less / highly variable per-step data.** The mockup's `D` object accumulates completely different fields depending on which step-name is active (director info, capital splits, notary coordination fields, CNRC dossier fields...). `document_requests` (and its typed `Form` shape in `WizardSection.tsx`) is a flat, fixed-column table — nothing like this exists. A `company_incorporation_requests` table (or similar) would need a flexible answers column (`jsonb`) plus `country`, `legal_form`, `current_step`, `status` columns — genuinely new schema, no migration to lean on.
- **Document upload + storage.** Confirmed via repo-wide search: **zero** file-upload UI, zero Supabase Storage bucket, zero storage RLS policy exists anywhere in this codebase today (`supabase/config.toml` only has Supabase's default storage config, no app buckets). The mockup's `downloadDoc()` is a placeholder that just flips a boolean — a real "client uploads their ID, we store it, staff can retrieve it" flow is 100% new: a Storage bucket + policies, an upload component, a way to list/download what's been uploaded, and per-document status tracking (uploaded vs. not, reviewed vs. not).
- **A checklist row component with a status pill + conditional action button.** `.jw-check`/`.jw-check-list` today is only a checkbox-and-label row (wizard clauses) — nothing renders "name + description ↔ colored status pill ↔ optional upload button" as a single reusable row. Needs building, though it can compose from existing primitives (§1.6/§1.4) rather than starting from the mockup's own CSS.
- **Country-triggered workflow/plan reset semantics.** Nothing in the app today has a "changing this earlier choice invalidates several later choices" interaction — worth a deliberate design decision (what exactly should reset) rather than porting the mockup's own reset list verbatim.
- **Notary / CNRC / BOAL-style third-party coordination tracking** (Algeria path: "Statuts & notaire", "Dossier CNRC", "Publication" steps) — these represent JurisWoo *staff* doing external-world tasks and marking them done, which is conceptually adjacent to the admin/lawyer review queue (§3.2) but the specific "external body coordination" tracking (BOAL publication proof, CNRC receipt, notary sign-off) has no existing analog.

### 3.2 Could reasonably reuse existing infrastructure

- **Payment gating.** [supabase/functions/create-document-checkout](supabase/functions/create-document-checkout/index.ts) already implements exactly the pattern incorporation's "Paiement" step needs: create/reuse a Stripe customer, start a one-time `mode: 'payment'` Checkout Session priced off a catalog-style row with a `stripe_price_id`. France's 3 flat tiers and Algeria's flat €2,490 pack both fit this shape directly — likely just new catalog-style rows (or a small dedicated `incorporation_plans` table mirroring `document_catalog`'s pricing columns) rather than a new payment mechanism.
- **3-tier pricing UI.** `.jwp-plan`/`.featured`/`.jwp-reco` from [PricingSection.tsx](src/components/PricingSection.tsx) is a ready-made "3 tiers, one recommended" card layout for France's Formule step — no new pricing-card CSS needed.
- **Admin/lawyer assignment + queue.** `document_requests.assigned_lawyer_id` plus the `admin/queue/*` routes are the existing precedent for "a human on staff picks this up and works it." Any incorporation step that needs actual JurisWoo staff action (preparing Statuts, obtaining an "Attestation de parution," coordinating a notary, assembling the CNRC dossier) maps conceptually onto this same assignment/queue idea rather than needing an entirely separate staff-facing concept invented from scratch — though the *data* being tracked (which external document/step is done) is new (see §3.1).
- **Status-badge visual language.** `.clt-status--*` ([juriswoo.css:5333-5420](src/juriswoo.css#L5333-L5420)) is the existing colored-pill mechanism; the incorporation checklist's `doc-included`/`doc-client`/`doc-created`/`doc-obtain`/`doc-uploaded` states are new *keys* but the same pill *mechanism* — no new visual system needed, just new modifier classes/colors added to the existing family.
- **Collapsible sidebar + language switcher + i18n.** Both fully shared and portal-wide already (§1.8/§1.9) — a new "Créer mon entreprise" section reachable from the client dashboard gets both for free, and all its copy needs to go through the same 4-locale (`en/fr/es/ar`) i18n setup the wizard and catalog already use — not a new pattern, just more keys.
- **Card-grid selection pattern.** `.jw-juris-card` (§1.4) is directly reusable for both the country-choice screen and the legal-form-choice screen — same interaction shape (grid of cards, one selected, click advances).
- **Wizard-level required-field validation pattern.** The `Record<string,string>` errors + `.jw-field-error` + validate-on-attempt-not-on-keystroke pattern built for the main wizard in the previous phase is the house standard now (see memory: `feedback_wizard_validation_pattern`) — worth applying to incorporation's per-step fields too, rather than the mockup's own approach of zero validation anywhere.

---

## Summary for the eventual build prompt

Point directly at: `.jw-juris-card` (country/form pickers), `.jw-doctype-card` (form picker w/ description), `.jw-step-pills`/`.jw-progress` (rebuilt to support variable length), `.jwp-plan` family (France pricing), `.clt-status--*` family (extend with new doc-status keys), `useSidebarCollapse` + `LanguageSwitcher` (free, already wired), `create-document-checkout` (payment pattern to mirror), `document_requests.assigned_lawyer_id` + admin queue (staff-handling pattern to mirror). Build new: the branching step-workflow engine itself, a jsonb-backed incorporation-request table, real file upload/storage, and a name+status-pill+action checklist row component.
