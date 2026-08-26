# JurisWoo — Audit 7: Current Invoice Implementation

**Date:** 2026-08-26
**Scope:** Read-only audit. No code changes, no edge functions, no OpenAI calls made in this pass.

---

## 1. Where `MOCK_INVOICES` lives

**File:** [src/routes/dashboard/billing.tsx:50-54](src/routes/dashboard/billing.tsx:50)

```ts
const MOCK_INVOICES = [
  { id: 'INV-2026-008', date: '2026-08-01', amount: '€149.00', status: 'Paid', plan: 'Business' },
  { id: 'INV-2026-007', date: '2026-07-01', amount: '€149.00', status: 'Paid', plan: 'Business' },
  { id: 'INV-2026-006', date: '2026-06-01', amount: '€149.00', status: 'Paid', plan: 'Business' },
];
```

**Shape:** `{ id: string; date: string (ISO date); amount: string (pre-formatted with € symbol and 2 decimals); status: string; plan: string }` — 5 fields, all plain strings, no numeric `amount_cents`-style field, no currency field separate from the symbol baked into `amount`.

**Is it real or derived?** Literally hardcoded static data, defined once at module scope, with a comment immediately above it ([billing.tsx:47-49](src/routes/dashboard/billing.tsx:47)):

```
// Invoice history stays mock for this phase — Stripe's own Billing Portal
// (wired below via "Manage subscription") already covers viewing/
// downloading real invoices, so a local invoice list isn't built here.
```

It does not read from `profiles`, `document_requests`, or any Stripe data — it is the same 3 rows regardless of which client is logged in, regardless of their real plan/subscription state, and regardless of whether they have ever completed a real Checkout. Confirmed by reading the full file: `MOCK_INVOICES` is referenced exactly once, at the `.map()` call in the render (§2), with no filtering or transformation based on `user`.

---

## 2. Where it's rendered

**Single consumer:** [src/routes/dashboard/billing.tsx:343-376](src/routes/dashboard/billing.tsx:343), the "Invoice history" section of the client Billing page (`/dashboard/billing`). No other file imports or references `MOCK_INVOICES` (confirmed via repo-wide grep — only `billing.tsx` and the 4 locale JSON files match `invoice`, and the locale matches are a single label, see below).

**Exact rendering, field by field:**
- `inv.id` → rendered inside `<code>` at 12px font, no link, not clickable ([billing.tsx:361](src/routes/dashboard/billing.tsx:361))
- `inv.date` → passed through `new Date(inv.date).toLocaleDateString()` — the only field that goes through any formatting logic ([billing.tsx:362](src/routes/dashboard/billing.tsx:362))
- `inv.plan` → rendered as plain text, no styling ([billing.tsx:363](src/routes/dashboard/billing.tsx:363))
- `inv.amount` → rendered in `<strong>`, no currency formatting applied (the € and decimals are already baked into the mock string itself) ([billing.tsx:364](src/routes/dashboard/billing.tsx:364))
- `inv.status` → rendered inside `<span className="clt-status clt-status--delivered">`. **Note:** the CSS class is a hardcoded literal (`clt-status--delivered`), not derived from `inv.status`'s actual value — all rows get the same "delivered-style" badge color regardless of what `status` text says. This happens not to be visible with the current mock data (all 3 rows are `"Paid"`), but the badge class itself carries no per-status branching logic today ([billing.tsx:365](src/routes/dashboard/billing.tsx:365))
- **Actions column** → a "Download" button with `className="jw-btn jw-btn-outline jw-btn-sm"`, **no `onClick` handler at all** — clicking it does nothing ([billing.tsx:366-369](src/routes/dashboard/billing.tsx:366))

**Structure:** a flat, unpaginated HTML `<table>` inside a `.clt-table-wrap` scroll container. Confirmed absent: no filter control, no date-range picker, no pagination, no sort, no empty-state handling (if `MOCK_INVOICES` were `[]`, the table would render with a header row and zero body rows — no "no invoices yet" message exists). No loading state either — the array is a static module-level constant, not fetched.

**Section title:** `{t('dashboard.billing.invoices')}` → locale key resolves to `"Invoice history"` in `en.json` ([src/locales/en.json:957](src/locales/en.json:957)); equivalent single-string keys exist in `fr.json`/`es.json`/`ar.json` (confirmed via grep, no additional invoice-related keys in any of the 4 locale files beyond this one label).

---

## 3. Other invoice-adjacent hardcoded data

- **"Billing period" label** — [billing.tsx:218](src/routes/dashboard/billing.tsx:218): `<p className="clt-billing-section__sub">Billing period: August 2026</p>`, in the "Usage this cycle" section, directly above the (real, Phase 8/9-wired) quota bars. This is a plain hardcoded string, not derived from `user.current_period_end` or any other real date field, and does not update per logged-in client.
- **No tax/VAT display anywhere** — confirmed via grep across `src/` for `tax`/`VAT`/`vat` (case-insensitive); the only matches were false positives on the substring "vat" inside "avatar" (`ClientSidebar.tsx`, `account.tsx`, `TopBar.tsx`). No tax line, no tax rate, no "excl./incl. VAT" copy exists anywhere in the current UI.
- **No "next invoice"/"upcoming charge" preview anywhere** — confirmed via grep for `due`, `upcoming`, `next invoice` (case-insensitive) across `src/`; no matches beyond the false positives above.
- **Currency symbol:** `€` appears hardcoded inside the `MOCK_INVOICES.amount` strings themselves (e.g. `'€149.00'`), and separately as a literal `€` prefix character in the (real) plan-price rendering built in Phase 10 (`` `€${priceFor(plan.key)}` ``, [billing.tsx:269](src/routes/dashboard/billing.tsx:269) and similar) — two different hardcoding styles for the same symbol, in the same file, for two different features (mock invoices vs. real Phase 10 plan pricing).
- **Add-ons ("Additional standard document" etc., [billing.tsx:36-45](src/routes/dashboard/billing.tsx:36))** sit in the same file and page section order (Plans → Add-ons → Invoices) but are a separate hardcoded array with their own "Add" buttons (also with no `onClick` handlers) — not part of the invoice feature, listed here only because they're immediately adjacent in the file and in the rendered page.

**Admin side:** confirmed via grep across `src/admin/**` for `invoice`/`Invoice`/`tax`/`VAT` (case-insensitive) — **zero real matches**. The 3 files that matched (`Sidebar.tsx`, `AdminContext.tsx`, `TopBar.tsx`) were all false positives on the substring "vat" inside "avatar"/"avatar_initials", or unrelated words containing "activate" (`reactivate`/`deactivate`). No admin screen references invoices in any form — not a stub, not a placeholder, not a disabled nav item. Confirmed separately: the admin sidebar ([src/admin/components/Sidebar.tsx](src/admin/components/Sidebar.tsx)) currently lists Dashboard, Review Queue, Clients, Lawyers, Escalations, Enterprise Inquiries, Plans, Settings — no Invoices/Billing entry exists.

---

## 4. Stripe account state

**Real invoices already exist** in the connected Stripe test-mode account for every profile that has completed a real test Checkout so far (confirmed live via the Stripe API, not assumed):

| Client | `stripe_customer_id` | Real invoice(s) found |
|---|---|---|
| Sara Delacroix | `cus_V8sE254kqgwSoM` | 1 — `in_1U8bagR9zg2xXfrLyKNdumSU`, status `paid`, €149.00 (Business) |
| Priya Nair | `cus_V8rvfsDd0e7ims` | 2 — `in_1U8aFvR9zg2xXfrL2FqThp3c` (€149.00, initial Business Checkout) and `in_1U8aQkR9zg2xXfrLWblUnzke` (€1.00, the Phase 9 testing "simulate renewal" one-time invoice) |
| Karim Haddad | `cus_V8sFvgIMdfgw0K` | 1 — `in_1U8aUZR9zg2xXfrLhaM8UbyQ`, status `paid`, €999.00 (Enterprise placeholder price) |
| Anais Girard | `cus_V8sFTg08Fna505` | 1 — `in_1U8aV1R9zg2xXfrLL2HNVb7X`, status `paid`, €999.00 (Enterprise placeholder price) |

Every real invoice found carries a working `hosted_invoice_url` and `invoice_pdf` link (both real Stripe-hosted URLs), `amount_paid`/`amount_due`, `currency`, `created` timestamp, and `period_start`/`period_end` — all directly usable once a real invoices feature reads from the Stripe API or a webhook-synced table.

**`profiles.stripe_customer_id` population — confirmed, not assumed:** queried `public.profiles` directly; **6 rows** currently have a non-null `stripe_customer_id` (Sara Delacroix, Priya Nair, Karim Haddad, Anais Girard, Shaun Martin, Tom Fresher) — all real test subscribers from Phase 9/10 testing, all also carrying a populated `stripe_subscription_id` and a real `subscription_status` (`active` for 5 of them, `canceled` for Priya Nair specifically, matching the Phase 9 cancellation test performed on her account).

**Conclusion:** real test data already exists and does not need to be generated fresh — at minimum Sara Delacroix and Priya Nair (both named in the prompt) have real, retrievable invoices right now.

---

## 5. Add-ons — existing scope check

**Existing hardcoded data:** [src/routes/dashboard/billing.tsx:36-45](src/routes/dashboard/billing.tsx:36), the `ADDONS` constant:

```ts
const ADDONS = [
  { label: 'Additional standard document', price: '€19', icon: '📄' },
  { label: 'Additional premium document', price: '€49', icon: '⭐' },
  { label: '5-standard document pack', price: '€79', icon: '📦' },
  { label: '3-premium document pack', price: '€129', icon: '💎' },
  { label: 'Expert review', price: '€90', icon: '⚖' },
  { label: 'Express processing', price: '€39', icon: '⚡' },
  { label: 'Additional jurisdiction', price: '€25', icon: '🌍' },
  { label: 'Bilingual output', price: '€15', icon: '🌐' },
];
```

Rendered at [billing.tsx:324-341](src/routes/dashboard/billing.tsx:324) as a grid of cards (icon, label, price, an "Add" button with no `onClick` handler — clicking does nothing, same pattern as the invoice "Download" button). This is the only add-ons-related code anywhere in the repo (confirmed via grep for `addon`/`add-on`/`Add-on` case-insensitive across `src/` — no matches outside this one file/section, and no backend table, edge function, or Stripe price exists for any of these 8 items). Same locale-string pattern also exists for add-on copy in `pricing.tsx` (`pricing.addons.*` keys — cards/items/never-list/note, all static marketing text, no prices tied to real Stripe objects). Nothing beyond static marketing copy + one disconnected hardcoded array exists today; this is a genuinely new feature to build, not a mock-to-real swap like invoices.

---

## Files touched by this audit

None — read-only, as instructed. `AUDIT_7.md` is the only file created.
