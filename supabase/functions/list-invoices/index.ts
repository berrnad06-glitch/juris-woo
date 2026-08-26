// Real invoices, read live from Stripe — no local invoices table, Stripe
// already stores/paginates these (see Audit 7). Replaces billing.tsx's
// MOCK_INVOICES entirely.
//
// Client role: always uses their own session.user.id — any clientId in
// the request body is ignored, not just rejected, so a non-admin caller
// can never even probe whether another client id is valid.
// Admin role: clientId is required, looks up that client's invoices —
// no admin UI calls this yet (Audit 7 confirmed none exists), but the
// function is ready for whenever that becomes a real ask.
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

interface PlanRow {
  id: string;
  display_name: string;
  stripe_price_id: string;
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
  const isAdmin = (caller.user_metadata as Record<string, unknown> | null)?.["role"] === "admin";

  let body: { clientId?: string };
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  // Non-admin: own id only, always — a passed clientId is silently
  // ignored rather than validated, so there's nothing to probe.
  const targetClientId = isAdmin ? body.clientId : caller.id;
  if (isAdmin && !targetClientId) {
    return json({ error: "payload.clientId is required for admin calls" }, 400);
  }

  const admin = createClient(supabaseUrl, serviceKey);

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id, stripe_customer_id")
    .eq("id", targetClientId)
    .maybeSingle<{ id: string; stripe_customer_id: string | null }>();
  if (profileError) return json({ error: profileError.message }, 500);
  if (!profile) return json({ error: "Client not found" }, 404);

  // No real subscription yet is a normal state (Audit 7) — not an error.
  if (!profile.stripe_customer_id) {
    return json({ invoices: [] });
  }

  const { data: plans } = await admin.from("plans").select("id, display_name, stripe_price_id");
  const planByPriceId = new Map((plans as PlanRow[] | null ?? []).map(p => [p.stripe_price_id, p.display_name]));

  const stripeInvoices = await stripe.invoices.list({ customer: profile.stripe_customer_id, limit: 24 });

  const invoices = stripeInvoices.data.map(invoice => {
    const lineItem = invoice.lines.data[0];
    const priceId = lineItem?.price?.id;
    const planLabel = priceId ? planByPriceId.get(priceId) ?? null : null;
    return {
      id: invoice.id,
      number: invoice.number,
      amountPaid: invoice.amount_paid,
      currency: invoice.currency,
      status: invoice.status,
      created: invoice.created,
      periodStart: invoice.period_start,
      periodEnd: invoice.period_end,
      planLabel,
      hostedInvoiceUrl: invoice.hosted_invoice_url,
      invoicePdf: invoice.invoice_pdf,
    };
  });

  return json({ invoices });
});
