# JurisWoo — Backend Implementation Plan (Phased)

## Why phased, not one prompt

Each phase must be built, tested, and confirmed working before the
next one starts. Auth has to exist before RLS policies can be
written against real users. Tables have to exist before the
`/generate` endpoint can write to them. Doing this in one pass
means if something breaks, there's no clear checkpoint to roll
back to — phased means every phase ends with a working, testable
increment of the real product.

**Workflow per phase:** I give you that phase's prompt → you run
it in Claude Code → you test the "After finishing" checklist at
the bottom of that prompt → come back here with results (or an
audit if something's unclear) → I give you the next phase's prompt.
Do not start Phase N+1 until Phase N's checklist passes.

---

## Phase overview

| Phase | What it delivers | Depends on | Blocks |
|---|---|---|---|
| **0** | Supabase project wired into the codebase, env vars, client setup, no schema yet | Supabase credentials (have) | Everything else |
| **1** | Real Auth — signup/login/logout/password-change via Supabase Auth, replacing the mocked `AuthContext` | Phase 0 | Phase 2+ (need real `auth.users` to attach roles to) |
| **2** | `profiles` + `lawyers` tables, RLS policies, collapsing the two disconnected client mocks into one | Phase 1 | Phase 3 (documents need a real `client_id`/`assigned_lawyer_id` to point to) |
| **3** | `document_requests` + `status_history` tables, RLS policies | Phase 2 | Phase 4, 5 |
| **4** | Status-transition endpoints: assign / approve / reject / escalate / deliver / updateDraft / updateReviewNotes | Phase 3 | Admin/lawyer portals becoming real |
| **5** | The `/generate` endpoint — AI seam with template fallback, quota check + increment, model routing (standard→Luna, premium→Terra) already decided | Phase 3, 4 | Wizard becoming fully real end-to-end |
| **6** | Admin: real lawyer CRUD with actual Supabase-created credentials | Phase 2 | Lawyers being able to log in at all |
| **7** | Admin: real client management (soft-delete/deactivate) | Phase 2 | Admin's client list being trustworthy |
| **8** | Client profile self-edit (company/country actually persisting) | Phase 2 | — (small, standalone) |
| **9** | Billing/Stripe | Stripe keys (not ready) | **Deferred — not scheduled yet** |

Phases 6, 7, 8 can technically run in parallel with 4/5 once Phase
2 is done, if you want to move faster — but recommend still doing
them one at a time so each has a clean test checkpoint.

---

## What "done" looks like per phase (quick reference)

- **Phase 0:** `supabase.auth.getSession()` returns null cleanly,
  no errors, project connects.
- **Phase 1:** Can sign up a new client, log in, log out, change
  password — all through real Supabase Auth, zero hardcoded
  passwords left in the code.
- **Phase 2:** A signed-up user has exactly one `profiles` row;
  admin's client list and that user's own dashboard read the same
  row (test: edit something as admin, confirm it shows on the
  client's own account page).
- **Phase 3:** Tables exist, RLS policies block cross-role access
  when tested directly (not just hidden in UI).
- **Phase 4:** A lawyer can approve/reject/escalate only their own
  assigned document, verified by trying to hit another lawyer's
  document directly and getting rejected.
- **Phase 5:** Submitting the wizard creates a real row, runs
  through the full status pipeline, quota actually increments,
  and a client at quota gets blocked server-side even if they
  bypass the UI check.
- **Phase 6:** A lawyer created by admin can actually log in with
  real credentials.
- **Phase 7:** Deleting a client from admin doesn't orphan their
  existing documents.
- **Phase 8:** Refresh the account page after saving — company
  name persists.

---

## Sequencing note on Phase 5's model routing

Per the earlier decision: standard documents → GPT-5.6 Luna,
premium documents → GPT-5.6 Terra. This routing logic gets built
into Phase 5's endpoint, decided by the same
`DOCUMENT_TYPE_IS_PREMIUM` flag already used client-side for quota
checks — no new classification logic needed, just reuse it
server-side.

---

**Next: Phase 0 + Phase 1 prompt below (combined, since Phase 0 is
small setup with nothing to test on its own — Phase 1 is the first
real testable increment).**
