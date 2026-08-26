-- Corrects accounts that were Phase 2-defaulted to plan: 'essential' with
-- free quota but never actually completed a real Stripe subscription.
-- Scoped tightly to stripe_subscription_id is null so genuine subscribers
-- (including the Phase 9 addendum's Enterprise test accounts) are
-- untouched.
--
-- Applied live: affected exactly 10 rows (Elena Rossi, Isabelle Arnaud,
-- John Doe, JurisWoo Admin, Lucas Bernard, Marc Dupont, Nora Svensson,
-- Sara Delacroix, Shaun Martin, Sofia Marchetti). Priya Nair, Karim
-- Haddad, and Anais Girard (real stripe_subscription_id set) were
-- confirmed untouched.
update public.profiles
set plan = null,
    docs_quota_standard = 0,
    docs_quota_premium = 0
where plan = 'essential'
  and stripe_subscription_id is null;
