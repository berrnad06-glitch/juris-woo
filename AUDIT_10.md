# Audit 10 — R3's Current Partial State

Read-only audit. No code or data changes made in this pass. All findings below are verified directly against the current file contents in the repo and live queries against the Supabase project (`japtrcoxhdzgpsfqhxck`) at the time of this audit.

## 1. Schema — migration file vs. live database

Migration file: [`supabase/migrations/20260828140000_phase13_review_fee_columns_and_transition_rpc.sql`](supabase/migrations/20260828140000_phase13_review_fee_columns_and_transition_rpc.sql) exists and adds:

```sql
alter table public.document_requests
  add column review_fee_paid_cents int,
  add column review_fee_stripe_session_id text,
  add column lawyer_payout_status text not null default 'unpaid' check (lawyer_payout_status in ('unpaid', 'paid')),
  add column lawyer_payout_at timestamptz;
```

Live database — confirmed via `information_schema.columns` on `public.document_requests`:

| Column | In migration file | Live in DB |
|---|---|---|
| `review_fee_paid_cents` (int, nullable) | ✅ | ✅ |
| `review_fee_stripe_session_id` (text, nullable) | ✅ | ✅ |
| `lawyer_payout_status` (text, not null, default `'unpaid'`) | ✅ | ✅ |
| `lawyer_payout_at` (timestamptz, nullable) | ✅ | ✅ |

**No mismatch** — the migration file and live schema agree exactly, including the `not null default 'unpaid'` constraint on `lawyer_payout_status`.

The R1-era columns the brief said "already exist" were also confirmed live: `review_fee_cents`, `review_requested_at`, `review_decision`, `review_decision_at` — all present.

`apply_document_transition` was also confirmed extended live (`pg_get_functiondef`) with the exact two new trailing params the migration adds:

```sql
CREATE OR REPLACE FUNCTION public.apply_document_transition(
  p_document_id uuid, p_to_status text, p_changed_by uuid, p_note text DEFAULT NULL,
  p_set_assigned_lawyer boolean DEFAULT false, p_assigned_lawyer_id uuid DEFAULT NULL,
  p_set_draft boolean DEFAULT false, p_draft_text text DEFAULT NULL,
  p_set_review_notes boolean DEFAULT false, p_review_notes text DEFAULT NULL,
  p_set_model_used boolean DEFAULT false, p_model_used text DEFAULT NULL,
  p_set_lawyer_payout boolean DEFAULT false, p_lawyer_payout_status text DEFAULT NULL
) RETURNS document_requests ...
```
Body sets `lawyer_payout_status = case when p_set_lawyer_payout then p_lawyer_payout_status else lawyer_payout_status end` and `lawyer_payout_at = case when p_set_lawyer_payout then now() else lawyer_payout_at end` — matches the file exactly. The old 12-param overload is gone live (the migration's `drop function` ran).

**Verdict: schema work is fully applied, migration file is accurate, live matches file exactly.**

## 2. `document-transition` — actions present

Read directly from [`supabase/functions/document-transition/index.ts`](supabase/functions/document-transition/index.ts) (267 lines). All four new actions are present and implemented, not stubs:

**`requestReview`** — client-only, ownership-checked, requires `doc.catalog_id`'s `document_catalog.professional_review_available = true`:
```ts
} else if (action === "requestReview" || action === "declineReview") {
  if (role !== "client") return json({ error: "Forbidden — client only" }, 403);
  if (doc.client_id !== caller.id) return json({ error: "Forbidden — not your document" }, 403);
}
...
if (action === "requestReview") {
  const catalogRow = doc.catalog_id
    ? (await admin.from("document_catalog").select("professional_review_available").eq("id", doc.catalog_id).maybeSingle()).data
    : null;
  if (!catalogRow?.professional_review_available) {
    return json({ error: "Professional review is not available for this document." }, 409);
  }
}
```
Transition: `TRANSITIONS.requestReview = { from: ["generated"], to: "review_requested" }`. Sets `review_requested_at` via a plain `update` before the `apply_document_transition` RPC call.

**`setReviewFee`** — lawyer-only, ownership-checked via `callerIsAssignedLawyer()`, requires `payload.feeCents` to be a positive integer:
```ts
} else if (action === "setReviewFee") {
  if (role !== "lawyer") return json({ error: "Forbidden — lawyer only" }, 403);
  if (!(await callerIsAssignedLawyer())) {
    return json({ error: "Forbidden — not the assigned lawyer for this document" }, 403);
  }
  if (!Number.isInteger(payload.feeCents) || (payload.feeCents as number) <= 0) {
    return json({ error: "payload.feeCents must be a positive integer" }, 400);
  }
}
```
Transition: `{ from: ["review_requested"], to: "review_priced" }`. Sets `review_fee_cents = payload.feeCents` via plain update.

**`declineReview`** — client-only, same auth branch as `requestReview`. Transition: `{ from: ["review_priced"], to: "review_declined" }`. Sets `review_decision: "declined"`, `review_decision_at: now()` via plain update.

**`markPayout`** — admin-only, not a real transition (`toStatus = doc.status`), requires `review_decision === "accepted" && review_fee_paid_cents !== null`:
```ts
if (action === "markPayout") {
  if (doc.review_decision !== "accepted" || doc.review_fee_paid_cents === null) {
    return json({ error: "This document has no accepted, paid review to mark as paid out." }, 409);
  }
}
```
Calls the RPC with `p_set_lawyer_payout: true, p_lawyer_payout_status: "paid"`.

**`assign`'s `from` set** — confirmed widened:
```ts
const ASSIGN_FROM = ["submitted", "escalated", "review_requested"];
...
if (action === "assign") {
  if (!ASSIGN_FROM.includes(doc.status)) { ...409... }
  toStatus = doc.status === "review_requested" ? "review_requested" : "in_review";
}
```
Assigning onto a `review_requested` document keeps status at `review_requested` (per the brief's "keep it simple" instruction) rather than jumping to `in_review`.

**Deployed status**: `list_edge_functions` shows `document-transition` at version 19, `verify_jwt: true`, sha `25cbf2aa2bb1...` — this **matches** the local file's content (confirmed by redeploying it produced the identical sha in this same session). The live function is the R3 version, not a stale pre-R3 one.

## 3. New edge functions

**`create-review-fee-checkout`** — exists at [`supabase/functions/create-review-fee-checkout/index.ts`](supabase/functions/create-review-fee-checkout/index.ts), fully implemented (not a stub): validates `status === 'review_priced'` and `review_fee_cents` is set, creates/reuses a Stripe customer, builds a Checkout Session with an ad-hoc `price_data` line item (no pre-created Stripe price needed), metadata `{ kind: 'review_fee_payment', document_id, client_id }`.

**Deployed**: confirmed via `list_edge_functions` — present, version 1, `verify_jwt: true`, sha `a158dafb44ac...`, created in this session.

**`stripe-webhook`** — has the `metadata.kind === 'review_fee_payment'` branch. Exact code:
```ts
if (session.mode === "payment" && session.metadata?.["kind"] === "review_fee_payment") {
  const documentId = session.metadata?.["document_id"];
  const clientId = session.metadata?.["client_id"];
  if (!documentId || !clientId) { ...error, break... }

  const { data: reviewDoc, error: reviewDocError } = await admin
    .from("document_requests")
    .select("id, client_id, status, review_decision")
    .eq("id", documentId)
    .maybeSingle();
  if (reviewDocError || !reviewDoc) { ...error, break... }
  if (reviewDoc.client_id !== clientId) { ...error, break... }
  // Idempotency guards
  if (reviewDoc.review_decision === "accepted") { ...warn, break... }
  if (reviewDoc.status !== "review_priced") { ...warn, break... }

  await admin.from("document_requests").update({
    review_fee_paid_cents: session.amount_total ?? null,
    review_fee_stripe_session_id: session.id,
    review_decision: "accepted",
    review_decision_at: new Date().toISOString(),
  }).eq("id", documentId);

  await admin.rpc("apply_document_transition", {
    p_document_id: documentId,
    p_to_status: "in_review",
    p_changed_by: null,
    p_note: "Review fee paid via Stripe checkout — handed off to the assigned lawyer",
  });
  break;
}
```
This branch transitions `review_priced → in_review` and explicitly does not touch the existing lawyer pipeline logic beyond that.

**Deployed**: `list_edge_functions` shows `stripe-webhook` at version 4, `verify_jwt: false`, sha `1a0c6aab9e3e...` — this sha was produced by deploying the exact file containing the above branch in this same session, so the **live webhook has the R3 branch active**, not a pre-R3 version.

## 4. Frontend — UI changes

**Client-side** — [`src/routes/dashboard/documents.tsx`](src/routes/dashboard/documents.tsx) (389 lines). Complete, not scaffolding:
- `STATUS_CONFIG` has entries for `review_requested`, `review_priced`, `review_declined` (lines ~44-47).
- `rowAction()` routes `review_requested` → `'review_waiting'`, `review_priced` → `'review_priced'`, and `review_declined` joins `'open'` (still viewable/downloadable).
- `OpenAction` (used for `generated` status) conditionally renders a "Request professional review" button when `doc.status === 'generated' && doc.professional_review_available`, calling `callDocumentTransition(doc.id, 'requestReview')` (line 123).
- `ReviewPricedActions` component (line 159) renders the fee, an "Accept & pay" button calling `callCreateReviewFeeCheckout` (redirects to Stripe), and a "Decline" button calling `callDocumentTransition(doc.id, 'declineReview')`.
- Supporting type/lib plumbing all present: `JurisDocument.professional_review_available`/`review_fee_cents`/`review_decision`/etc. in [`src/shared/types/document.ts`](src/shared/types/document.ts); `DocumentRequestRow` extended + `document_catalog` embed mapping in [`src/shared/lib/dbRows.ts`](src/shared/lib/dbRows.ts); `ClientContext.tsx`'s `REQUEST_COLUMNS` selects the new columns plus `document_catalog!catalog_id(professional_review_available)`; new lib [`src/shared/lib/reviewFeeCheckout.ts`](src/shared/lib/reviewFeeCheckout.ts) (17 lines, complete) wraps `create-review-fee-checkout`.

**Lawyer-side** — [`src/routes/lawyer/queue/$id.tsx`](src/routes/lawyer/queue/$id.tsx) (387 lines). Complete fee-input form, not a stub:
```ts
const canSetFee = doc.status === 'review_requested';
async function handleSetFee() {
  const cents = Math.round(Number.parseFloat(feeInput) * 100);
  ...
  const result = await setReviewFee(docId, cents);
  ...
}
```
Rendered conditionally (`canSetFee &&`) as a numeric input + "Set fee (€)" button (line ~224), plus a separate read-only card shown when `doc.status === 'review_priced'` displaying the proposed fee and "waiting for the client" copy (line ~250). [`src/lawyer/context/LawyerContext.tsx`](src/lawyer/context/LawyerContext.tsx) has a `setReviewFee` context function wrapping `callDocumentTransition(docId, 'setReviewFee', { feeCents })`, and `myActiveDocs` was widened to include `review_requested`/`review_priced` alongside `in_review`/`escalated`.

**Admin-side** — [`src/routes/admin/lawyer-earnings.tsx`](src/routes/admin/lawyer-earnings.tsx) (184 lines). Complete, not a stub: fetches `document_requests` filtered to `review_decision = 'accepted'` with an embedded `lawyers!assigned_lawyer_id(id, name)` relation, groups by lawyer client-side, computes total earned / paid out / pending per lawyer, renders an expandable table with a "Mark as paid" button per unpaid row calling `callDocumentTransition(docId, 'markPayout')`. Registered in the router (appears in `src/routeTree.gen.ts`) and linked from the sidebar (`src/admin/components/Sidebar.tsx` has a `{ to: '/admin/lawyer-earnings', label: 'Lawyer Earnings', icon: '💰' }` entry). Also: `src/routes/admin/queue/index.tsx`'s `STATUS_FILTERS` includes `review_requested`/`review_priced`/`review_declined`; `src/routes/admin/queue/$id.tsx`'s `canAssign` was widened to include `doc.status === 'review_requested'`.

**i18n**: all four locale files (`en/fr/es/ar.json`) have matching `dashboard.status.review_requested/review_priced/review_declined` and `dashboard.documents.requestReview/reviewFeeLabel/reviewAccept/reviewDecline` keys — not English-only stubs.

**Verdict: frontend is fully implemented across client, lawyer, and admin surfaces — not scaffolding.**

## 5. Live data — test artifacts left over

**Document rows**: a targeted query for any `document_requests` row with `review_fee_cents`, `review_requested_at`, `review_decision` set, or `status like 'review%'` returned **zero rows** — no review-flow state has ever been written to a real document. However, two SQL-created test fixtures do exist, both still sitting at plain `status = 'generated'` (never progressed into the review flow, because the first live test call failed — see below):

| id | client_id | status | catalog_id | generated_draft |
|---|---|---|---|---|
| `1ccb2193-c796-42d6-ab4d-2cc0a9281ce2` | `10126ccb-0831-4784-a947-240cc29d9fbd` | `generated` | `nda_confidentiality` | `"DUMMY TEST FIXTURE DRAFT — decline path."` |
| `d4a220df-ff1a-4a88-a54a-a2ea6b9ce456` | `10126ccb-0831-4784-a947-240cc29d9fbd` | `generated` | `nda_confidentiality` | `"DUMMY TEST FIXTURE DRAFT — accept/pay path."` |

**Stripe**: no review-fee Checkout Session was ever created — the only live test attempted was a `requestReview` call via curl against the deployed `document-transition` function, which returned `{"error":"Unknown action"}` / HTTP 400 (the function hadn't been redeployed yet at that moment in the session). Testing was interrupted immediately after that single failed call, before any retry or further steps, and before the edge functions were redeployed. (Note: functions WERE deployed later in this same session, confirmed live in §2/§3 above — but no test call was made against them after redeployment.) No Stripe API/dashboard check was performed in this audit pass since there is nothing to find — no session metadata (`kind: 'review_fee_payment'`) was ever produced.

**Leftover test accounts** (created this session, never cleaned up):

`auth.users`:
| email | role |
|---|---|
| `r3.admin.test@juriswoo-test.com` | admin |
| `r3.client.test@juriswoo-test.com` | client |
| `r3.lawyer.test@juriswoo-test.com` | lawyer |
| `r3.other.lawyer.test@juriswoo-test.com` | lawyer |

`public.lawyers` (both reference the auth users above):
| id | name | email | auth_user_id |
|---|---|---|---|
| `d02e3d30-6e9d-4ced-9813-63f51a410c52` | R3 Lawyer Test | r3.lawyer.test@juriswoo-test.com | `2321904c-...` |
| `628497b5-8d93-48b7-82bd-92f32934bfe6` | R3 Other Lawyer (no auth) | r3.other.lawyer.test@juriswoo-test.com | `15ce838c-...` (note: name is stale — it says "no auth" but an auth user was attached to it later in the session for the "unassigned lawyer" rejection test) |

Plus the `r3.client.test` profile row (auto-created by the existing signup trigger) and the two `generated`-status document fixtures listed above.

**None of this was cleaned up before the session was interrupted.**

## 6. Overall state summary

**R3 is schema-complete, backend-complete, and frontend-complete, but has zero verified end-to-end test coverage.** More precisely:

- **Database**: fully migrated, live matches the migration file exactly. Not in question.
- **Edge functions**: `document-transition`'s four new actions and widened `assign`, the new `create-review-fee-checkout` function, and `stripe-webhook`'s new branch are all written *and currently deployed live* with matching content (verified by sha match against a same-session redeploy).
- **Frontend**: client, lawyer, and admin surfaces are all wired — not stubs. Every action the brief describes has a concrete UI entry point calling the corresponding edge function action.
- **Testing**: the "after finishing" test plan (13 items) was **not completed** — only test fixtures/accounts were prepared, and the single first API call made against the live stack failed with "Unknown action" because the redeploy hadn't happened yet at that point in the session. No test in the list (request review, assign, set fee, decline, accept+pay, in_review handoff, ownership rejection, availability rejection, earnings page, mark payout, payout rejection) has been confirmed working against the live system. Zero OpenAI calls were made (consistent with the hard rule — nothing in this phase's work touched generation).
- **Live data**: no real document has ever entered the review-request flow. The only trace of R3 in the live database is unused test scaffolding (2 fixture documents, 4 test auth accounts, 2 test lawyer rows) that was never exercised and never cleaned up.

For the next prompt: this is not a "some of it exists, check carefully" situation — it is a complete, deployed implementation of the review-request/price/accept-decline/payout feature exactly as R3 specified it, sitting untested, with the pricing-model assumption (`review_fee_cents` as a lawyer-set price) now reportedly superseded by "review is free/included." Anything that assumed a paid, priced review — `setReviewFee`, `review_priced` status, `create-review-fee-checkout`, the Accept & pay / Decline UI, the Lawyer Earnings payout tracking, `markPayout`, the `lawyer_payout_*` columns — is built on the premise the client has now reversed. `requestReview` and the `review_requested` status entry point are the only pieces that don't inherently assume a fee. The leftover test accounts/fixtures listed in §5 should also be cleaned up regardless of which direction the simplification takes.
