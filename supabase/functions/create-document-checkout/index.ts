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
}

interface CatalogRow {
  id: string;
  complexity_tier: string;
  stripe_price_id: string | null;
  active: boolean;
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

  let body: { documentId?: string };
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
    .select("id, client_id, status, payment_status, catalog_id")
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
  if (!catalog.stripe_price_id) {
    return json({ error: `'${catalog.id}' is not yet available for purchase (no Stripe price configured).` }, 400);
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
  const origin = req.headers.get("origin") || "https://juris-woo.vercel.app";
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    customer: customerId,
    line_items: [{ price: catalog.stripe_price_id, quantity: 1 }],
    success_url: `${origin}/dashboard/documents?checkout=success&doc=${doc.id}`,
    cancel_url: `${origin}/dashboard/documents?checkout=cancelled&doc=${doc.id}`,
    metadata: { kind: "document_generation", document_id: doc.id, client_id: profile.id },
    // One-time (mode: 'payment') Checkout Sessions don't generate a real
    // Stripe Invoice by default — only subscription-mode sessions do
    // that automatically. Without this, list-invoices (which reads
    // stripe.invoices.list) has nothing from document payments to
    // return, so a client's invoice history silently showed only
    // old subscription-era invoices. This makes Stripe generate a real
    // Invoice (with PDF) for every document payment going forward, same
    // as subscriptions already got — list-invoices needs no changes.
    invoice_creation: { enabled: true },
  });

  return json({ url: session.url });
});
