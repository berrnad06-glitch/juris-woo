-- Phase R4: flat EUR 89.00 pricing for all document_catalog rows,
-- replacing the earlier per-tier price mapping from R1. Same real Stripe
-- Price for every row (no per-document Stripe objects needed).
-- Applied live via the Supabase MCP `apply_migration` tool and mirrored
-- here per the standing file-tracking instruction.

update public.document_catalog set
  price_cents = 8900,
  stripe_price_id = 'price_1U9NbJR9zg2xXfrLycZ8ZCAl',
  stripe_product_id = 'prod_V9gzk5VmhYGKI4';
