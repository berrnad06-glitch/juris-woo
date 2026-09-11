-- Live Stripe cutover: STRIPE_SECRET_KEY/STRIPE_WEBHOOK_SECRET were switched
-- to live values; this replaces the test-mode Price/Product id that every
-- document_catalog row shared with the live "Document Juridiques" id.
-- Amount is unchanged (€89) — only the Stripe ids move to live mode.
update public.document_catalog set
  price_cents = 8900,
  stripe_price_id = 'price_1UAgr03p35nLtrvwur5YGTCX',
  stripe_product_id = 'prod_VB2wyS0ESt3qaG';
