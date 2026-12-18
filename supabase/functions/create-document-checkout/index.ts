// R2: client-only. Creates (or reuses) a Stripe customer for the caller
// and starts a one-time (`mode: 'payment'`) Checkout Session for a single
// `document_requests` row, priced from its matched `document_catalog`
// entry. Same customer-reuse pattern as create-checkout-session, but
// `mode: 'payment'` instead of `mode: 'subscription'` — this never
// touches `plans`/quota columns.
import { createClient } from "npm:@supabase/supabase-js@2";
import Stripe from "npm:stripe@17";


const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

interface DocumentRow {
  id: string;
  client_id: string;
  status: string;
  payment_status: string;
  catalog_id: string | null;
  jurisdiction: string | null;
}

interface CatalogRow {
  id: string;
  complexity_tier: string;
  stripe_price_id: string | null;
  active: boolean;
}

// Same values as src/shared/lib/documentPricing.ts — duplicated here
// since edge functions can't import from src/. Keep both in sync if
// pricing ever changes. Category (complexity_tier) is fixed per
// document_catalog row; country is document_requests.jurisdiction, set
// from the wizard's own jurisdiction step.
type DocumentCategory = "standard" | "personalized" | "complex";
interface DocumentPriceOption {
  priceCents: number;
  stripePriceId: string;
}
const DOCUMENT_PRICED_COUNTRIES = ["France", "Spain", "Germany", "Italy", "Turkey", "Monaco", "UAE"] as const;
type DocumentPricedCountry = (typeof DOCUMENT_PRICED_COUNTRIES)[number];
const DOCUMENT_COUNTRY_PRICES: Record<DocumentCategory, Record<DocumentPricedCountry, DocumentPriceOption>> = {
  standard: {
    France: { priceCents: 8900, stripePriceId: "price_1UIt223p35nLtrvwVJuRvaOC" },
    Spain: { priceCents: 8900, stripePriceId: "price_1UItGZ3p35nLtrvwxCEwOii3" },
    Germany: { priceCents: 8900, stripePriceId: "price_1UItH03p35nLtrvwVKZtypLt" },
    Italy: { priceCents: 8900, stripePriceId: "price_1UItHR3p35nLtrvwiuAiDRHf" },
    Turkey: { priceCents: 8900, stripePriceId: "price_1UItHp3p35nLtrvw9clTHsHK" },
    Monaco: { priceCents: 8900, stripePriceId: "price_1UItIF3p35nLtrvwsdkoZeMe" },
    UAE: { priceCents: 8900, stripePriceId: "price_1UItIg3p35nLtrvwQntN6KHY" },
  },
  personalized: {
    France: { priceCents: 12900, stripePriceId: "price_1UItOa3p35nLtrvwxeF9jsVi" },
    Spain: { priceCents: 12900, stripePriceId: "price_1UItOx3p35nLtrvw9hAv2ImK" },
    Germany: { priceCents: 12900, stripePriceId: "price_1UItQ73p35nLtrvwDvq4ffR0" },
    Italy: { priceCents: 12900, stripePriceId: "price_1UItQg3p35nLtrvwWH1ZueJR" },
    Turkey: { priceCents: 12900, stripePriceId: "price_1UItR43p35nLtrvwbVmrZMl1" },
    Monaco: { priceCents: 12900, stripePriceId: "price_1UItRV3p35nLtrvwceTn0UZW" },
    UAE: { priceCents: 12900, stripePriceId: "price_1UItRv3p35nLtrvwEhctZ0t8" },
  },
  complex: {
    France: { priceCents: 19900, stripePriceId: "price_1UItWc3p35nLtrvw8LaKtaPk" },
    Spain: { priceCents: 19900, stripePriceId: "price_1UItWz3p35nLtrvw7stbvzAU" },
    Germany: { priceCents: 19900, stripePriceId: "price_1UItXN3p35nLtrvwFFyKd92Z" },
    Italy: { priceCents: 19900, stripePriceId: "price_1UItXg3p35nLtrvwKEheNOxn" },
    Turkey: { priceCents: 19900, stripePriceId: "price_1UItY03p35nLtrvw1BfFu9Sq" },
    Monaco: { priceCents: 19900, stripePriceId: "price_1UItYK3p35nLtrvwBSMRmm1d" },
    UAE: { priceCents: 19900, stripePriceId: "price_1UItYi3p35nLtrvwSToR72n7" },
  },
};
// "Other jurisdiction" — no country-specific fee, base price only.
const DOCUMENT_DEFAULT_PRICES: Record<DocumentCategory, DocumentPriceOption> = {
  standard: { priceCents: 8900, stripePriceId: "price_1UItc93p35nLtrvwrAOgo8WK" },
  personalized: { priceCents: 12900, stripePriceId: "price_1UItca3p35nLtrvwxz74gGZh" },
  complex: { priceCents: 19900, stripePriceId: "price_1UItcs3p35nLtrvwL7GVNsyv" },
};

// Royaume-Uni : prix en livres, TVA comprise, sans tarif Stripe. Mêmes montants
// que DOCUMENT_UK_PRICES dans src/shared/lib/documentPricing.ts.
const DOCUMENT_UK_PRICES: Record<DocumentCategory, { cents: number; name: string }> = {
  standard: { cents: 15000, name: "Standard – United Kingdom" },
  personalized: { cents: 18400, name: "Personalized – United Kingdom" },
  complex: { cents: 24200, name: "Complex – United Kingdom" },
};

function isDocumentCategory(v: string | null | undefined): v is DocumentCategory {
  return v === "standard" || v === "personalized" || v === "complex";
}
function isPricedCountry(v: string | null | undefined): v is DocumentPricedCountry {
  return !!v && (DOCUMENT_PRICED_COUNTRIES as readonly string[]).includes(v);
}
function resolveDocumentPrice(
  category: string | null | undefined,
  jurisdiction: string | null | undefined,
): DocumentPriceOption | null {
  if (!isDocumentCategory(category)) return null;
  if (isPricedCountry(jurisdiction)) return DOCUMENT_COUNTRY_PRICES[category][jurisdiction];
  return DOCUMENT_DEFAULT_PRICES[category];
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "Missing Authorization header" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const stripeSecretKey = Deno.env.get("STRIPE_SECRET_KEY");
  if (!stripeSecretKey) return json({ error: "Billing is not configured (missing STRIPE_SECRET_KEY)" }, 500);
  const stripe = new Stripe(stripeSecretKey, { apiVersion: "2024-06-20" });

  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userError } = await callerClient.auth.getUser();
  if (userError || !userData?.user) return json({ error: "Invalid session" }, 401);
  const caller = userData.user;

  let body: { documentId?: string; promoCode?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }
  const { documentId } = body;
  if (!documentId) return json({ error: "documentId is required" }, 400);

  const admin = createClient(supabaseUrl, serviceKey);

  const { data: doc, error: docError } = await admin
    .from("document_requests")
    .select("id, client_id, status, payment_status, catalog_id, jurisdiction")
    .eq("id", documentId)
    .maybeSingle<DocumentRow>();
  if (docError) return json({ error: docError.message }, 500);
  if (!doc) return json({ error: "Document not found" }, 404);

  // Caller must be this document's own client.
  if (doc.client_id !== caller.id) {
    return json({ error: "Forbidden — not your document" }, 403);
  }

  if (doc.status !== "pending_payment" || doc.payment_status !== "unpaid") {
    return json({ error: "This document is not awaiting payment." }, 409);
  }
  if (!doc.catalog_id) {
    return json({ error: "This document has no catalog entry to check out against." }, 400);
  }

  const { data: catalog, error: catalogError } = await admin
    .from("document_catalog")
    .select("id, complexity_tier, stripe_price_id, active")
    .eq("id", doc.catalog_id)
    .maybeSingle<CatalogRow>();
  if (catalogError) return json({ error: catalogError.message }, 500);
  if (!catalog || !catalog.active) return json({ error: `Unknown catalog entry '${doc.catalog_id}'` }, 400);

  // 'custom' tier is quote-based, no fixed Stripe price — same pattern
  // as Enterprise's self_serve_checkout rejection in create-checkout-session.
  if (catalog.complexity_tier === "custom") {
    return json({ error: `'${catalog.id}' is quote-based and not available via self-serve checkout. Contact us for a quote.` }, 400);
  }
  // Category (complexity_tier) is fixed per catalog row; country is this
  // document's own jurisdiction (wizard's jurisdiction step) — a named
  // country gets its own price, anything else (including "Other
  // jurisdiction" and pre-existing jurisdiction options that predate this
  // pricing model) gets the category's default price.
  const price = resolveDocumentPrice(catalog.complexity_tier, doc.jurisdiction);
  if (!price) {
    return json({ error: `'${catalog.id}' is not yet available for purchase (unrecognized pricing tier '${catalog.complexity_tier}').` }, 400);
  }

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id, email, stripe_customer_id")
    .eq("id", caller.id)
    .maybeSingle<{ id: string; email: string; stripe_customer_id: string | null }>();
  if (profileError) return json({ error: profileError.message }, 500);
  if (!profile) return json({ error: "Profile not found" }, 404);

  let customerId = profile.stripe_customer_id;
  if (!customerId) {
    const customer = await stripe.customers.create({ email: profile.email, metadata: { jw_client_id: profile.id } });
    customerId = customer.id;
    const { error: updateError } = await admin
      .from("profiles")
      .update({ stripe_customer_id: customerId })
      .eq("id", profile.id);
    if (updateError) return json({ error: updateError.message }, 500);
  }

  // success_url/cancel_url still land on "My Documents" — Stripe redirects
  // the browser back before generation (async, off the webhook) has
  // necessarily finished, so this has to be a fixed URL that can show the
  // GeneratingModal wait/poll state. Final destination is resolved
  // client-side: once dashboard/documents.tsx's GeneratingModal detects
  // the document has left 'pending_payment'/'paid', it forwards the
  // client straight to the Track page (/dashboard/verification/$id)
  // instead of leaving them on My Documents. Same origin-fallback pattern
  // as create-checkout-session.
  // Code promo (12/12/2026) : même table que la création d'entreprise. Un
  // document se paie en une fois : il coûte 2 × unit_cents (1 € pour
  // JWTEST1EUR), comme une création payée en deux versements de 0,50 €.
  let promo: { code: string; unit_cents: number } | null = null;
  const entered = (body.promoCode ?? "").trim().toUpperCase();
  if (entered) {
    const { data: p } = await admin
      .from("promo_codes")
      .select("code, unit_cents, active, max_uses, used_count, expires_at")
      .eq("code", entered)
      .maybeSingle<{ code: string; unit_cents: number; active: boolean; max_uses: number | null; used_count: number; expires_at: string | null }>();
    const valid = !!p && p.active &&
      (!p.expires_at || new Date(p.expires_at).getTime() > Date.now()) &&
      (p.max_uses === null || p.used_count < p.max_uses);
    if (!valid || !p) return json({ error: "Code promo invalide ou expiré." }, 400);
    await admin.from("promo_codes").update({ used_count: p.used_count + 1 }).eq("code", p.code);
    promo = { code: p.code, unit_cents: p.unit_cents };
  }
  // Le montant de référence reste celui du tarif Stripe (prix TTC France).
  // Facturation en HT (18/12/2026) : Stripe Tax ajoute la TVA selon l'adresse du
  // client. France : 149,17 € + 20 % = 179 €. Sans TVA due : 149,17 €.
  // Un tarif « TTC » ferait payer 179 € à tout le monde, même sans TVA.
  // Royaume-Uni : montant en livres fixé dans DOCUMENT_UK_PRICES.
  const uk = doc.jurisdiction === "United Kingdom" && isDocumentCategory(catalog.complexity_tier)
    ? DOCUMENT_UK_PRICES[catalog.complexity_tier]
    : null;
  let currency = "gbp";
  let inclVatCents = uk?.cents ?? 0;
  let product: Pick<Stripe.Checkout.SessionCreateParams.LineItem.PriceData, "product" | "product_data"> = {
    product_data: { name: uk?.name ?? "", tax_code: "txcd_10000000" },
  };
  if (!uk) {
    const stripePrice = await stripe.prices.retrieve(price.stripePriceId);
    if (!stripePrice.active || stripePrice.unit_amount === null || stripePrice.currency !== "eur") {
      return json({ error: "Stripe price is misconfigured for this document." }, 500);
    }
    currency = "eur";
    inclVatCents = stripePrice.unit_amount;
    product = { product: typeof stripePrice.product === "string" ? stripePrice.product : stripePrice.product.id };
  }
  const lineItem: Stripe.Checkout.SessionCreateParams.LineItem = {
    quantity: 1,
    price_data: {
      currency,
      ...product,
      // Prix promo TTC : 1 € (ou 1 £) tout compris, Stripe Tax en extrait la TVA.
      unit_amount: promo ? promo.unit_cents * 2 : Math.round(inclVatCents / 1.2),
      tax_behavior: promo ? "inclusive" : "exclusive",
    },
  };

  const origin = req.headers.get("origin") || "https://www.juriswoo.my";
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    // VAT computed by Stripe Tax from the customer's country and VAT number
    // (France 20%, EU businesses reverse charge, outside EU 0%).
    automatic_tax: { enabled: true },
    tax_id_collection: { enabled: true },
    billing_address_collection: "required",
    customer_update: { address: "auto", name: "auto" },
    consent_collection: { terms_of_service: "required" },
    custom_text: {
      terms_of_service_acceptance: {
        message:
          "J'accepte les [CGV](https://juriswoo.com/cgv/). Si je suis un particulier, je demande expressément que JurisWoo commence la prestation avant la fin du délai de rétractation de 14 jours, et je reconnais perdre mon droit de rétractation une fois la prestation entièrement exécutée (art. L. 221-28 du Code de la consommation).",
      },
    },
    customer: customerId,
    line_items: [lineItem],
    success_url: `${origin}/dashboard/documents?checkout=success&doc=${doc.id}`,
    cancel_url: `${origin}/dashboard/documents?checkout=cancelled&doc=${doc.id}`,
    metadata: { kind: "document_generation", document_id: doc.id, client_id: profile.id, promo_code: promo?.code ?? "" },
    // One-time (mode: 'payment') Checkout Sessions don't generate a real
    // Stripe Invoice by default — only subscription-mode sessions do
    // that automatically. Without this, list-invoices (which reads
    // stripe.invoices.list) has nothing from document payments to
    // return, so a client's invoice history silently showed only
    // old subscription-era invoices. This makes Stripe generate a real
    // Invoice (with PDF) for every document payment going forward, same
    // as subscriptions already got — list-invoices needs no changes.
    invoice_creation: { enabled: true },
    allow_promotion_codes: true,
  });

  return json({ url: session.url });
});
