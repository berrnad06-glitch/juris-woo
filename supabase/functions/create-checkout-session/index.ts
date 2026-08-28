// Phase 9: client-only. Creates (or reuses) a Stripe customer for the
// caller and starts a Checkout Session for the requested plan.
//
// Phase 10: the Price ID and the self-serve eligibility check both come
// from the real public.plans table now, not from hardcoded
// STRIPE_PRICE_* env lookups or a literal 'enterprise' string check —
// any plan with self_serve_checkout = false (Enterprise today, possibly
// others later) is rejected the same way, without a code change.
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

  let body: { plan?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }
  if (!body.plan) return json({ error: "payload.plan is required" }, 400);

  const admin = createClient(supabaseUrl, serviceKey);

  const { data: planRow, error: planError } = await admin
    .from("plans")
    .select("id, stripe_price_id, self_serve_checkout, active")
    .eq("id", body.plan)
    .maybeSingle<{ id: string; stripe_price_id: string; self_serve_checkout: boolean; active: boolean }>();
  if (planError) return json({ error: planError.message }, 500);
  if (!planRow || !planRow.active) return json({ error: `Unknown plan '${body.plan}'` }, 400);

  // Not just Enterprise by name — any plan marked self_serve_checkout:
  // false is rejected here, holding even if called directly (devtools),
  // not just when the UI hides the option.
  if (!planRow.self_serve_checkout) {
    return json({ error: `'${planRow.id}' is not available via self-serve checkout. Contact sales.` }, 400);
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

  // success_url/cancel_url — the Billing page (Billing cleanup phase) is
  // now hidden (subscriptions are no longer required for documents), so
  // this no longer redirects there. Plain /dashboard rather than
  // /dashboard/documents?checkout=... — that query param is read by the
  // documents page as a *document-generation* payment banner (R2), which
  // would show confusing "your document is generating" copy for what is
  // actually a subscription checkout. Falls back to the known deployed
  // app domain (not the Supabase functions URL itself, which is what new
  // URL(req.url).origin would give — nonsensical as a redirect target)
  // for callers that don't send an Origin header, e.g. a non-browser
  // client; real browser calls via supabase-js always send one, so this
  // fallback shouldn't normally fire.
  const origin = req.headers.get("origin") || "https://juris-woo.vercel.app";
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    line_items: [{ price: planRow.stripe_price_id, quantity: 1 }],
    success_url: `${origin}/dashboard`,
    cancel_url: `${origin}/dashboard`,
    metadata: { jw_client_id: profile.id, jw_plan: planRow.id },
  });

  return json({ url: session.url });
});
