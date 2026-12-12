-- Codes promo du parcours « Créer mon entreprise » (12/12/2026).
-- Un code remplace le montant de CHAQUE versement (acompte et solde) par
-- unit_cents. Table lisible uniquement par le service role (edge function) :
-- RLS activée sans aucune policy, donc invisible depuis le navigateur.
create table if not exists public.promo_codes (
  code text primary key,
  unit_cents int not null check (unit_cents >= 50),   -- minimum Stripe en EUR : 0,50 €
  active boolean not null default true,
  max_uses int,                                         -- null = illimité
  used_count int not null default 0,
  expires_at timestamptz,
  note text,
  created_at timestamptz not null default now()
);
alter table public.promo_codes enable row level security;

-- Code appliqué à un dossier : retenu au 1er paiement, réutilisé pour le solde.
alter table public.company_incorporation_requests
  add column if not exists promo_code text references public.promo_codes(code);

-- Les codes eux-mêmes ne sont PAS versionnés ici (dépôt public) : ils sont
-- créés directement dans Supabase (SQL Editor), par exemple :
--   insert into public.promo_codes (code, unit_cents, max_uses, expires_at, note)
--   values ('<CODE SECRET>', 50, 10, '2026-12-31 23:59:59+01', 'Test');
