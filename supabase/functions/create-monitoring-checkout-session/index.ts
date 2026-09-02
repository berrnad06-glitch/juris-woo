// Phase 24 (Legal Monitoring): client-only. Creates (or reuses) a Stripe
// customer for the caller and starts a recurring Checkout Session for the
// Legal Monitoring subscription — €79/month with a 14-day trial. Mirrors
// create-checkout-session's shape, but the price is a fixed constant
// (there's only one Legal Monitoring plan, not a table of tiers).
import { createClient } from "npm:@supabase/supabase-js@2";
import Stripe from "npm:stripe@17";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Real Legal Monitoring Stripe Price/Product ids (client-provided).
const MONITORING_PRICE_ID = "price_1UBI7fR9zg2xXfrLOYqZ3Jgs";
const MONITORING_TRIAL_DAYS = 14;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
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

  const admin = createClient(supabaseUrl, serviceKey);

  const { data: existing, error: existingError } = await admin
    .from("monitoring_subscriptions")
    .select("id, status")
    .eq("client_id", caller.id)
    .maybeSingle<{ id: string; status: string }>();
  if (existingError) return json({ error: existingError.message }, 500);
  if (existing && (existing.status === "trialing" || existing.status === "active")) {
    return json({ error: "You already have an active Legal Monitoring subscription." }, 409);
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
    mode: "subscription",
    customer: customerId,
    line_items: [{ price: MONITORING_PRICE_ID, quantity: 1 }],
    subscription_data: { trial_period_days: MONITORING_TRIAL_DAYS },
    success_url: `${origin}/dashboard/monitoring?checkout=success`,
    cancel_url: `${origin}/dashboard/monitoring?checkout=cancelled`,
    metadata: { kind: "legal_monitoring", client_id: profile.id },
  });

  return json({ url: session.url });
});
