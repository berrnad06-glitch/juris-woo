// Phase 3 (company incorporation): mirrors create-document-checkout's
// pattern exactly (client-only, creates/reuses a Stripe customer, starts a
// one-time `mode: 'payment'` Checkout Session) — priced off the request's
// own country+plan instead of a document_catalog row, since incorporation
// pricing is a small fixed set (France's 3 tiers, Algeria's flat pack)
// rather than a per-catalog-entry price.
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

interface IncorporationRow {
  id: string;
  client_id: string;
  country: "France" | "Algérie";
  legal_form: string | null;
  plan: string | null;
  payment_status: string;
  status: string;
}

// Same values as src/shared/lib/companyIncorporation.ts (FRANCE_PLANS /
// ALGERIA_PACK) — duplicated here since edge functions can't import from
// src/. Keep both in sync if pricing ever changes.
const FRANCE_PLANS: Record<string, { priceCents: number; stripePriceId: string }> = {
  "79": { priceCents: 7900, stripePriceId: "price_1UEBAo3p35nLtrvw9QuFtvKX" },
  "149": { priceCents: 14900, stripePriceId: "price_1UBFxj3p35nLtrvwUDzCZv9Y" },
  "229": { priceCents: 22900, stripePriceId: "price_1UBG023p35nLtrvwTzLmt3Ii" },
};
const ALGERIA_PACK = { priceCents: 249000, stripePriceId: "price_1UAXu23p35nLtrvwlZvQNrrM" };

function resolvePrice(country: string, plan: string | null): { priceCents: number; stripePriceId: string } | null {
  if (country === "Algérie") return ALGERIA_PACK;
  if (!plan) return null;
  return FRANCE_PLANS[plan] ?? null;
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

  let body: { requestId?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }
  const { requestId } = body;
  if (!requestId) return json({ error: "requestId is required" }, 400);

  const admin = createClient(supabaseUrl, serviceKey);

  const { data: incorp, error: incorpError } = await admin
    .from("company_incorporation_requests")
    .select("id, client_id, country, legal_form, plan, payment_status, status")
    .eq("id", requestId)
    .maybeSingle<IncorporationRow>();
  if (incorpError) return json({ error: incorpError.message }, 500);
  if (!incorp) return json({ error: "Incorporation request not found" }, 404);

  if (incorp.client_id !== caller.id) {
    return json({ error: "Forbidden — not your incorporation request" }, 403);
  }
  if (incorp.payment_status !== "unpaid") {
    return json({ error: "This request has already been paid." }, 409);
  }
  if (!incorp.legal_form) {
    return json({ error: "Choose a legal form before checking out." }, 400);
  }
  // Algeria has no tier choice — plan is only required for France.
  if (incorp.country === "France" && !incorp.plan) {
    return json({ error: "Choose a formule (Essentiel / Accompagné / Premium) before checking out." }, 400);
  }

  const price = resolvePrice(incorp.country, incorp.plan);
  if (!price) {
    return json({ error: `No Stripe price configured for ${incorp.country}${incorp.plan ? ` / ${incorp.plan}` : ""}.` }, 400);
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

  const origin = req.headers.get("origin") || "https://juris-woo.vercel.app";
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    customer: customerId,
    line_items: [{ price: price.stripePriceId, quantity: 1 }],
    success_url: `${origin}/dashboard/company?checkout=success&req=${incorp.id}`,
    cancel_url: `${origin}/dashboard/company?checkout=cancelled&req=${incorp.id}`,
    metadata: { kind: "company_incorporation", request_id: incorp.id, client_id: profile.id },
    invoice_creation: { enabled: true },
  });

  const { error: sessionUpdateError } = await admin
    .from("company_incorporation_requests")
    .update({ stripe_checkout_session_id: session.id })
    .eq("id", incorp.id);
  if (sessionUpdateError) console.error(`[create-incorporation-checkout] Failed to record session id: ${sessionUpdateError.message}`);

  return json({ url: session.url });
});
