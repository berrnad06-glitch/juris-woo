# JurisWoo Backend — Phase 0 + 1: Supabase Setup + Real Auth

## Scope of this phase only

Do NOT create any tables beyond what Supabase Auth manages
internally (`auth.users`). Do NOT touch `DocumentStoreContext.tsx`,
`AdminContext.tsx`, or `LawyerContext.tsx` yet — those stay on
their current mock data until Phase 2/3. This phase is scoped
strictly to authentication.

---

## Phase 0 — Supabase project setup

1. Install `@supabase/supabase-js`.
2. Create `src/lib/supabaseClient.ts`:
   ```ts
   import { createClient } from '@supabase/supabase-js';

   const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
   const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

   export const supabase = createClient(supabaseUrl, supabaseAnonKey);
   ```
3. Add `.env.local` (confirm it's git-ignored) with:
   ```
   VITE_SUPABASE_URL=<ask user for this if not already provided>
   VITE_SUPABASE_ANON_KEY=<ask user for this if not already provided>
   ```
   Prompt me (the person running this session) directly for these
   values if they're not already in the environment — don't guess
   or leave placeholders in committed code.
4. Confirm connection works: a simple `supabase.auth.getSession()`
   call on app load should resolve without error (session will be
   null, that's expected — just confirming the client connects).

---

## Phase 1 — Real Auth

**File: `src/shared/context/AuthContext.tsx`**

Replace the current mock implementation entirely:

### `login(email, password)`
Replace the current array-scanning + shared-password comparison
with:
```ts
const { data, error } = await supabase.auth.signInWithPassword({ email, password });
```
Role resolution: for this phase only, since `profiles`/`lawyers`
tables don't exist yet (Phase 2), store role as **user metadata**
at signup time (`auth.users.user_metadata.role`) so login can read
`data.user.user_metadata.role` immediately without needing the
tables. This is a deliberate, temporary approach for this phase —
Phase 2 will move role resolution to a real table join, and this
metadata approach should be treated as replaceable then, not as
the permanent design.

### `signup(email, password, name, role)`
New function (client signup only for this phase — lawyer/admin
account creation via invite comes in Phase 6, don't build that
here):
```ts
const { data, error } = await supabase.auth.signUp({
  email,
  password,
  options: { data: { name, role: 'client' } }
});
```

### `logout()`
```ts
await supabase.auth.signOut();
```

### `changePassword(currentPassword, newPassword)`
Require re-authentication first (re-call `signInWithPassword` with
the current password to confirm it's correct), then:
```ts
const { error } = await supabase.auth.updateUser({ password: newPassword });
```

### Session persistence
Replace the `localStorage` `jw_auth_session` read/write entirely
with:
```ts
useEffect(() => {
  supabase.auth.getSession().then(({ data: { session } }) => {
    setSession(session);
  });
  const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
    setSession(session);
  });
  return () => listener.subscription.unsubscribe();
}, []);
```

### Keep the existing hook interface
`useClientAuth()` / `useLawyerAuth()` / `useAdminAuth()` should
keep working for whatever components already consume them —
derive `role` from `session.user.user_metadata.role` internally,
don't change what components importing these hooks receive.

**Note for this phase:** since `lawyers`/`admins` don't have real
Supabase accounts yet (that's Phase 6), lawyer and admin login
will not work through this new flow until then. For this phase,
it's acceptable that only client signup/login is fully live —
leave lawyer/admin login pointing at whatever minimal stub keeps
those portals from crashing (e.g. still checking metadata role if
you manually set it via the Supabase dashboard for a test admin
account), but don't spend time building lawyer/admin invite flows
now — that's explicitly Phase 6.

---

## Remove dead mock code

Once the above works, remove:
- The three hardcoded passwords (`Client@123`, `Reviewer@123`,
  `Password@123`)
- The `jw_password_overrides` localStorage map
- The `jw_auth_session` localStorage read/write
- The commented-out dead demo-credentials block in `login.tsx`
  (flagged in the earlier audit as leftover dead code)

---

## After finishing — test before moving to Phase 2

1. Sign up a brand-new client account through `/signup` — confirm
   it creates a real user in the Supabase dashboard's Auth section
2. Log out, log back in with that same email/password — works
3. Log in with a wrong password — fails cleanly, shows an error
4. Change password while logged in — works, can log in with the
   new password afterward
5. Refresh the page while logged in — session persists (no logout
   on refresh)
6. Confirm no hardcoded passwords remain anywhere in the codebase
   (grep for `Client@123`, `Reviewer@123`, `Password@123` — should
   return zero results)

Report back with results (or run the AUDIT-style check yourself
and share it) before I give you the Phase 2 prompt.
