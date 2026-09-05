# Audit 13 — Per-Document Information Requirements

Read-only audit. No code, no schema, no UI changes. Purpose: before building a dynamic per-document questionnaire system, catalog exactly what each catalog entry actually needs to be a correct, complete legal document — as opposed to what the current one-size-fits-all wizard collects.

---

## 0. Current state — what the wizard actually collects today

Confirmed by reading [WizardSection.tsx](src/components/WizardSection.tsx) and [wizardOptions.ts](src/constants/wizardOptions.ts): **every one of the 23 catalog entries goes through the identical generic form.** There is no per-type branching anywhere in the wizard, and `document_catalog.question_schema` / `clause_mapping` / `eligibility_criteria` (jsonb columns that already exist in the schema) are empty (`[]`/`{}`) on every row — they were added for exactly this purpose but never populated.

The generic fields, all optional/required exactly the same way regardless of `documentType`:

| Field | Shape | Notes |
|---|---|---|
| `jurisdiction` | one of France/Algeria/Spain/Italy/UAE (card grid) | document's primary jurisdiction |
| `objective` | free text | required |
| `language` | French/English/Arabic/Spanish/Italian | |
| `relationshipType` | B2B / B2C / Mixed partnership | optional |
| `businessContext` | free text | optional — the only "describe your situation" field |
| `partyA` name + country | text + dropdown | required |
| `hasSecondParty` | boolean | gates Party B |
| `partyB` name + country | text + dropdown | required only if `hasSecondParty` |
| `effectiveDate` | date | optional |
| `duration` | free text | optional |
| `amount` | free text → parsed numeric | optional |
| `paymentTerms` | free text | optional |
| `notes` | free text | optional |
| `clauses` | 6 generic checkboxes: Confidentiality, Termination, GDPR, Intellectual property, Arbitration, Exclusivity | same 6 for every document type |

23 catalog entries, 5 categories (`document_catalog.category`): **Creation** (4), **Commercial** (8), **Employment** (3), **Compliance** (5), **International** (3).

The client's complaint is literally correct: this shape assumes every document is "a contract between Party A and Party B, for some amount, with some payment terms" — which is roughly true for maybe a third of the catalog and wrong or badly insufficient for the rest.

---

## 1. Création & société (Creation) — 4 types

### 1.1 Articles of Association — `statuts_de_societe`
**Real need:** company name, legal form (SARL/SAS/SA/EURL/SASU etc. — form determines almost everything else structurally), share capital amount and how it's split, founders/associates (**a list, not a pair** — 1 to N people or entities, each with identity, nationality/address, number of shares, nature of contribution — cash/in-kind/industry), registered office address, corporate purpose (*objet social*), duration (near-universally 99 years by default), management structure (gérant/président — name + powers), fiscal year end, decision/majority rules for ordinary vs. extraordinary resolutions.
**Party A/B:** wrong shape entirely — this isn't a two-party contract, it's a constitutive act among N founders. `hasSecondParty`'s binary toggle can't represent 3+ founders.
**Missing:** company name, legal form, capital amount/split, founders list (multi-entry), registered address, management appointment, fiscal year, governance/majority rules.

### 1.2 Shareholders' Agreement — `pacte_associes`
**Real need:** company identification, list of shareholders with their %/shareholding (2+), governance rights (board seats, veto items), share-transfer restrictions (pre-emption, *agrément*/approval clauses), exit mechanisms (drag-along/tag-along, put/call options), non-compete, deadlock resolution, funding obligations, information rights, term.
**Party A/B:** insufficient — needs N shareholders, not 2, plus their respective %.
**Missing:** company identification, shareholder list with %, governance/transfer-restriction/exit clauses.

### 1.3 Share Transfer Agreement — `cession_parts_actions`
**Real need:** this one genuinely fits a two-party shape — transferor (*cédant*) and transferee (*cessionnaire*). Needs: company being transferred (name, registration number), number/class of shares, price per share and total, payment schedule, representations & warranties (*garantie d'actif et de passif*), conditions precedent (other shareholders' approval/pre-emption waiver), effective date, share-register update obligation.
**Party A/B:** relevant (seller/buyer). `amount`/`paymentTerms`: relevant (price).
**Missing:** company being transferred, share class/quantity, warranty clause, approval/pre-emption confirmation.

### 1.4 Meeting Minutes — `pv_assemblee`
**Real need:** not a contract at all — a unilateral corporate record. Company name, meeting type (ordinary/extraordinary), date/time/place, attendee list + quorum, agenda items, resolutions with vote results (for/against/abstain), chair/secretary signatures.
**Party A/B:** completely irrelevant — no counterparty structure exists.
**Missing:** essentially everything structured (meeting metadata, agenda, resolutions, voting). This is one of the clearest total mismatches with the generic form — `objective`/`businessContext`/`clauses` map to nothing real here.

---

## 2. Commercial — 8 types

### 2.1 Service Agreement — `service_agreement`
**Real need:** provider & client (fits). Scope of services/deliverables (structured, not one free-text field), pricing (fixed fee vs. time-and-materials), payment schedule, term, termination conditions, liability cap, IP ownership of deliverables, confidentiality, SLA if relevant.
**Fits:** Party A/B, `amount`, `paymentTerms`, `duration`.
**Missing:** structured scope-of-work/deliverables, liability cap amount, IP-assignment specifics.

### 2.2 Sales Agreement — `sales_agreement`
**Real need:** seller & buyer (fits). Goods/products description + quantity, price, delivery terms (Incoterm if cross-border), payment terms, transfer of title/risk, warranties, retention-of-title option.
**Fits:** Party A/B, `amount`, `paymentTerms`.
**Missing:** goods description/quantity (structured), delivery/Incoterm, retention-of-title clause, warranty period.

### 2.3 Supplier Agreement — `contrat_fournisseur`
**Real need:** buyer & supplier (fits). Products/services supplied, volume commitments, pricing/payment terms, delivery schedule, quality standards/SLA, late-delivery penalties, termination for breach, exclusivity.
**Fits:** Party A/B.
**Missing:** supply scope/volume commitments, SLA/quality specs, penalty clauses.

### 2.4 NDA – Confidentiality — `nda_confidentiality`
**Real need:** disclosing & receiving party (fits, though should clarify unilateral vs. mutual). Definition of confidential information, purpose of disclosure, duration of the confidentiality obligation (commonly survives the underlying relationship — often 2–5 years, distinct from any contract term), permitted-disclosure exceptions, return/destruction obligation, governing law.
**Fits:** Party A/B, `duration` (as the confidentiality period, not a contract term).
**Missing:** unilateral-vs-mutual toggle, purpose/context of disclosure (structured), survival-period concept distinct from generic duration.

### 2.5 Freelance Agreement — `freelance_agreement`
**Real need:** client & freelancer (fits). Scope/deliverables, payment (fixed/hourly), **independent-contractor-status clause** (real legal risk in France — avoiding *requalification en contrat de travail*, i.e. the relationship being reclassified as disguised employment), IP assignment, expenses, termination notice.
**Fits:** Party A/B, `amount`, `paymentTerms`.
**Missing:** independent-contractor-status safeguard clause, IP assignment, deliverables/milestones.

### 2.6 Partnership Agreement — `partnership_agreement`
**Real need:** 2+ partners (commonly 2, but genuinely N for multi-party alliances), objective of the partnership/joint venture, respective contributions (capital, resources, expertise), profit/loss sharing formula, decision-making, term, exit/termination, non-compete, IP ownership of joint outputs, liability allocation.
**Fits:** Party A/B for the 2-partner case; `duration`.
**Missing:** contribution details, profit-sharing formula, governance rules, joint-IP allocation.

### 2.7 IT Development Agreement — `it_development_agreement`
**Real need:** client & developer/agency (fits). Technical specification and milestones/sprints, acceptance-testing criteria, **IP ownership of code** (assignment vs. licence — the single most important clause in this document type), source-code escrow, milestone payments, post-delivery maintenance/support, defect liability, confidentiality.
**Fits:** Party A/B, `amount`/`paymentTerms` (milestones).
**Missing:** technical spec/milestone structure, IP assignment, acceptance-testing criteria, maintenance/warranty period.

### 2.8 General Terms and Conditions of Sale — `cgv` ("CGV")
**Real need:** **not a bilateral negotiated contract** — a unilateral document a business publishes to govern *all* its sales to an unlimited set of future customers (B2B or B2C), not one named counterparty. Needs: seller's legal identity (company name, SIREN/SIRET or equivalent registration), product/service categories, pricing conditions, payment terms and **mandatory late-payment penalties** (French law fixes a statutory rate + a mandatory €40 flat recovery indemnity — *indemnité forfaitaire de recouvrement*), delivery terms, **right of withdrawal** (mandatory 14-day EU/French consumer right if B2C), legal warranties (*garantie légale de conformité*, *garantie des vices cachés*), liability limitation, mandatory consumer-mediator clause (France, B2C), governing law.
**Party A/B:** wrong shape — there is exactly one real party (the seller); "Party B" doesn't exist as a fixed identity.
**Missing:** seller registration details, B2C-vs-B2B distinction (drives which mandatory clauses apply), late-payment penalty clause, statutory warranty clauses, mediator clause.

---

## 3. Travail / Employment — 3 types

### 3.1 Employment Contract — `contrat_travail`
**Real need — and this varies materially by jurisdiction** (French Code du travail vs. Algerian labour code vs. Spanish Estatuto de los Trabajadores vs. Italian Codice civile/CCNL vs. UAE Federal Labour Law are all structurally different): employer & employee identity, job title/classification, **contract type** (indefinite/CDI vs. fixed-term/CDD — this is a legal category, not free text), trial period duration, salary + payment frequency, working hours/schedule, workplace location, start date, applicable collective bargaining agreement (*convention collective* — France/Italy CCNL), notice period, non-compete clause (in France, **must be compensated** or it's void), statutory benefits (paid leave entitlement, health insurance where mandatory e.g. UAE).
**Fits:** Party A/B (should really be labelled Employer/Employee), `amount` (salary).
**Wrong/irrelevant:** `relationshipType` (B2B/B2C/Mixed partnership) has no meaning for an employment relationship at all.
**Missing:** job title/classification, contract type (indefinite/fixed-term), trial period, working hours, workplace, applicable collective agreement, notice period, jurisdiction-specific mandatory clauses.

### 3.2 Remote Work Agreement — `accord_teletravail`
**Real need:** normally an **addendum to an existing employment contract**, not standalone. Needs: reference to the underlying employment contract, remote-work schedule (days/week), equipment provided, **expense reimbursement** (French law requires the employer to cover remote-work costs), right to disconnect, data-security obligations, reversibility clause (conditions for returning to on-site work), home-workspace health & safety.
**Fits:** Party A/B as employer/employee.
**Missing:** underlying-contract reference, remote schedule, equipment/expense terms, reversibility clause, right-to-disconnect clause.

### 3.3 Internal Regulations — `reglement_interieur`
**Real need:** **not a bilateral contract** — a unilateral internal policy document, mandatory in France for companies above a headcount threshold. Needs: company identity, scope (which employees/sites it applies to), health & safety rules, disciplinary procedure and sanctions scale, mandatory harassment/discrimination-prevention provisions, IT/equipment-use rules, alcohol/drugs policy.
**Party A/B:** completely irrelevant, same as Meeting Minutes and Legal Notice — no counterparty structure.
**Missing:** essentially everything (scope, disciplinary scale, safety rules, harassment-policy content).

---

## 4. RGPD & conformité (Compliance) — 5 types

All five of these are **unilateral disclosure/policy documents**, not contracts — this whole category shares the same fundamental mismatch with a "Party A / Party B" form.

### 4.1 Privacy Policy — `politique_confidentialite`
**Real need (GDPR Art. 13/14, or UAE PDPL):** data-controller identity, categories of personal data collected, purposes of processing, legal basis (consent/contract/legitimate interest), retention periods, data-subject rights procedure (access/rectification/erasure/portability), international-transfer disclosure, DPO contact where applicable.
**Party A/B:** irrelevant.
**Missing:** controller identity, data categories/purposes, legal basis, retention periods, rights procedure/contact, transfer mechanism.

### 4.2 Cookie Policy — `politique_cookies`
**Real need:** website/app identity, cookie categories (essential/analytics/marketing), third-party cookie providers (e.g. Google Analytics) named individually, consent-mechanism description, retention period per cookie, opt-out instructions, cross-reference to the Privacy Policy.
**Party A/B:** irrelevant.
**Missing:** cookie categories, named third parties, consent-banner mechanism, per-cookie retention.

### 4.3 Terms & Conditions — `terms_and_conditions` (platform/service usage terms — distinct from CGV, which is specifically sales terms)
**Real need:** service/platform description, user eligibility, acceptable-use policy, IP ownership of platform content, user-generated-content licence, liability limitation, availability disclaimers, suspension/termination rights, governing law, notice-of-changes process.
**Party A/B:** irrelevant.
**Missing:** service description, acceptable-use rules, IP/UGC clauses, liability disclaimers, termination rights.

### 4.4 Legal Notice — `mentions_legales`
**Real need:** mandatory website disclosure under French law (LCEN Art. 6-III) and equivalents elsewhere. Company legal name, legal form, share capital, registered address, company registration number (RCS/SIRET/VAT-equivalent), publication director's name, hosting-provider identity and address, contact details.
**Party A/B:** irrelevant.
**Missing:** every one of the above — none is collected by the current form at all.

### 4.5 Data Processing Agreement — `accord_sous_traitance_donnees`
**Real need (GDPR Art. 28, a genuinely mandatory-content contract):** identification of controller and processor (this one *does* fit a two-party shape — controller/processor), subject-matter/duration/nature/purpose of processing, categories of data subjects and data types, processor obligations (confidentiality, Art. 32 security measures, sub-processor authorization rules, assistance with data-subject requests, breach-notification timeline, deletion/return of data at contract end, audit rights), international-transfer mechanism if applicable, liability allocation.
**Fits:** Party A/B (relabel as Controller/Processor), `duration`.
**Missing:** processing details (Art. 28(3) *requires* these be spelled out — subject matter, purpose, data categories, data-subject categories), security-measures list, sub-processor rules, breach-notification SLA, audit rights, end-of-contract deletion obligation.

---

## 5. International — 3 types

### 5.1 International Commercial Contract — `contrat_commercial_international`
**Real need:** this is the type the generic form fits **best** — two parties in different countries, which the form already partly supports via `partyACountry`/`partyBCountry`. Still needs: explicit **governing-law clause** (which country's law applies — a deliberate choice, not implied by `jurisdiction`), dispute-resolution mechanism (arbitration institution — ICC etc. — or litigation + court-of-jurisdiction clause), payment currency, Incoterms (if goods), force majeure, export-control/sanctions compliance, withholding-tax considerations.
**Fits:** Party A/B + countries, `language`.
**Missing:** governing-law clause, dispute-forum/arbitration clause, currency, Incoterms.

### 5.2 Distribution Agreement — `contrat_distribution`
**Real need:** supplier/principal & distributor (fits). Territory of distribution (exclusive/non-exclusive), product scope, minimum purchase commitments, pricing/discount structure, marketing obligations, term & renewal, **termination notice + compensation** (many jurisdictions — notably French/EU commercial-agent statute — mandate statutory indemnity on termination of a distribution/agency relationship), post-termination non-compete, trademark licence to the distributor.
**Fits:** Party A/B, `duration`.
**Missing:** territory/exclusivity definition, minimum purchase targets, termination-compensation clause (legally significant, easy to omit and get badly wrong), trademark-licence terms.

### 5.3 International NDA — `nda_international`
**Real need:** same substance as the domestic NDA (2.4) plus cross-border considerations — governing law and dispute forum (like 5.1), and multi-regime data-protection awareness if personal data is disclosed (GDPR vs. other regimes at the counterparty's location).
**Fits:** Party A/B + countries, `duration`.
**Missing:** everything flagged as missing for the domestic NDA, plus governing-law/dispute-forum clause.

---

## 6. Overlap analysis — where a shared field set is genuinely defensible

| Group | Members | Shared base | What still needs its own field(s) |
|---|---|---|---|
| **Commercial contracts (bilateral, arm's-length)** | Service Agreement, Sales Agreement, Supplier Agreement, Freelance Agreement, IT Development Agreement | Party A/B, structured scope-of-work, price, payment terms, term, termination, liability cap | Sales/Supplier: goods & delivery/Incoterms, volume commitments. Freelance: independent-contractor-status clause. IT Development: IP/code-ownership + acceptance testing + escrow |
| **NDAs** | NDA – Confidentiality, International NDA | Disclosing/receiving party, definition of confidential info, unilateral-vs-mutual, survival period, permitted exceptions | International NDA adds: governing law + dispute forum |
| **Company-formation core** | Articles of Association, Shareholders' Agreement | Company identity, founders/shareholders list (N, not 2), capital/shareholding split | Articles: legal form, management, fiscal year, governance majorities. Shareholders' Agreement: transfer restrictions, exit mechanisms (drag/tag/put/call) |
| **Share transaction** | Share Transfer Agreement | (Closer to a Sales Agreement in shape than to Articles/Shareholders') — buyer/seller, price, warranties | Company/shares being transferred, approval/pre-emption condition |
| **Corporate record** | Meeting Minutes | *(no useful overlap with anything else in the catalog — genuinely unique shape: agenda + resolutions + votes, no parties at all)* | |
| **Employment core** | Employment Contract, Remote Work Agreement | Employer/employee, contract-type context, workplace | Employment Contract: job title/classification, trial period, salary, notice period, collective-agreement reference. Remote Work: parent-contract reference, schedule, expense reimbursement, reversibility |
| **Internal workplace policy** | Internal Regulations | *(shares "employer" identity with Employment group but otherwise unique — unilateral policy content, no counterparty)* | |
| **Unilateral disclosure/policy documents** | Privacy Policy, Cookie Policy, Terms & Conditions, Legal Notice | Company/website identity, no "parties" concept at all | Privacy Policy: data categories/purposes/legal basis/retention. Cookie Policy: cookie categories/third parties. Terms & Conditions: acceptable-use/IP/UGC. Legal Notice: registration numbers, hosting provider — all fairly distinct once past the shared identity block |
| **Data Processing Agreement** | (alone) | *(GDPR Art. 28 forces very specific structured content unlike anything else in the catalog — controller/processor fits the bilateral shape, but the required content doesn't overlap meaningfully with the Commercial group)* | |
| **Partnership Agreement** | (alone) | *(shares "N parties + contributions" flavor with Shareholders' Agreement, but is a commercial alliance, not an equity/corporate structure — profit-sharing and joint-IP concerns are distinct enough to keep separate)* | |
| **International wrapper** | International Commercial Contract, Distribution Agreement (partially), International NDA | Governing law, dispute forum/arbitration, currency | Distribution Agreement is really "Commercial group + territory/exclusivity + statutory termination compensation," with the International wrapper's governing-law fields layered on top |
| **CGV (Sales T&Cs)** | (alone, but content-adjacent to Sales Agreement) | Pricing/payment/warranty concepts overlap with Sales Agreement | Procedurally unilateral like the Compliance group (no fixed counterparty), but its *content* — price, delivery, warranty, late-payment penalty — is closest to Sales Agreement. Doesn't cleanly join either group |

**Reading this table for the next phase:** the cleanest win is one shared "Commercial contract" question set (5 types) and one shared "NDA" question set (2 types) — those seven cover nearly a third of the catalog with real, defensible overlap. The Compliance category (5 types) shares the "no parties, unilateral disclosure" shape but needs distinct content per type, so a shared *shell* (skip Party A/B entirely, ask for company/website identity instead) still saves real wizard-branching work even without sharing the substantive fields. Everything else (Creation's 4, Employment's 3, the 3 International types, DPA, Partnership, CGV) is either standalone or only partially overlapping — plan for a dedicated field set per type there, not a shared template.

---

## 7. Summary table — all 23 types

| # | Document type | Catalog `id` | Category | Party A/B fits? | Needs N parties? | Has a real "no parties" shape? | Headline missing field(s) |
|---|---|---|---|---|---|---|---|
| 1 | Articles of Association | `statuts_de_societe` | Creation | No | Yes | — | Legal form, capital split, founders list, governance |
| 2 | Shareholders' Agreement | `pacte_associes` | Creation | Partial | Yes | — | Shareholder list w/ %, transfer/exit clauses |
| 3 | Share Transfer Agreement | `cession_parts_actions` | Creation | Yes | — | — | Company/shares transferred, warranty clause |
| 4 | Meeting Minutes | `pv_assemblee` | Creation | No | — | Yes | Agenda, resolutions, vote results |
| 5 | Service Agreement | `service_agreement` | Commercial | Yes | — | — | Structured scope/deliverables, liability cap |
| 6 | Sales Agreement | `sales_agreement` | Commercial | Yes | — | — | Goods/quantity, delivery/Incoterms |
| 7 | Supplier Agreement | `contrat_fournisseur` | Commercial | Yes | — | — | Volume commitments, SLA |
| 8 | NDA – Confidentiality | `nda_confidentiality` | Commercial | Yes | — | — | Unilateral/mutual, survival period |
| 9 | Freelance Agreement | `freelance_agreement` | Commercial | Yes | — | — | Independent-contractor-status clause |
| 10 | Partnership Agreement | `partnership_agreement` | Commercial | Partial | Sometimes | — | Contributions, profit-sharing formula |
| 11 | IT Development Agreement | `it_development_agreement` | Commercial | Yes | — | — | IP/code ownership, acceptance testing |
| 12 | General T&Cs of Sale (CGV) | `cgv` | Commercial | No | — | Yes | Seller registration, B2C withdrawal right, late-payment penalty |
| 13 | Employment Contract | `contrat_travail` | Employment | Yes | — | — | Contract type (CDI/CDD), trial period, notice period |
| 14 | Remote Work Agreement | `accord_teletravail` | Employment | Yes | — | — | Parent-contract reference, expense reimbursement |
| 15 | Internal Regulations | `reglement_interieur` | Employment | No | — | Yes | Disciplinary scale, safety rules |
| 16 | Privacy Policy | `politique_confidentialite` | Compliance | No | — | Yes | Data categories/purposes/legal basis |
| 17 | Cookie Policy | `politique_cookies` | Compliance | No | — | Yes | Cookie categories, named third parties |
| 18 | Terms & Conditions | `terms_and_conditions` | Compliance | No | — | Yes | Acceptable use, IP/UGC clauses |
| 19 | Legal Notice | `mentions_legales` | Compliance | No | — | Yes | Registration numbers, hosting provider |
| 20 | Data Processing Agreement | `accord_sous_traitance_donnees` | Compliance | Yes (relabel) | — | — | Processing purpose/categories, security measures |
| 21 | International Commercial Contract | `contrat_commercial_international` | International | Yes (best fit) | — | — | Governing law, dispute forum |
| 22 | Distribution Agreement | `contrat_distribution` | International | Yes | — | — | Territory/exclusivity, termination compensation |
| 23 | International NDA | `nda_international` | International | Yes | — | — | Governing law, dispute forum |

**Tally:** 12 of 23 fit the current Party A/B shape reasonably (though all 12 are still missing type-specific fields); 2 are partial fits needing N parties instead of 2; **9 have no real "parties" concept at all** and are actively misrepresented by the current form (4 Compliance types, Meeting Minutes, Internal Regulations, CGV, plus Articles of Association and Shareholders' Agreement leaning that direction too).

---

## 8. What this means for the next phase

This audit only catalogs the *need* — it deliberately doesn't propose a schema, UI, or migration (out of scope here). Handoff points for that build prompt:

- `document_catalog.question_schema` already exists as an empty jsonb column on every row — it was clearly designed for exactly this and never populated. The next phase's natural home for "list of fields this document type asks for" is filling that column in, not inventing a new one.
- The 9 "no real parties" types need the wizard to be able to **skip** the Party A/B step entirely for a document type, not just relabel it — that's a structural wizard change, not a copy change.
- 2 types (Articles of Association, Shareholders' Agreement) need a **repeatable** party/founder entry, not a fixed pair — also structural.
- The overlap table in §6 is the basis for however many distinct question-sets the next phase decides to build; it is *not* a recommendation to build 23 fully bespoke forms, but it's also not a recommendation to force everything into 2–3 templates — several types (Meeting Minutes, Internal Regulations, DPA, CGV, Partnership Agreement) are genuinely one-off.
