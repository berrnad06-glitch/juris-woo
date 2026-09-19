// Phase 27: consumes a client's free Legal Notice document credit
// (profiles.free_legal_notice_credit, granted by stripe-webhook when a
// Legal Monitoring subscription starts — see that function's
// legal_monitoring checkout.session.completed branch) — the replacement
// for the old 14-day Stripe trial.
//
// Deliberately does NOT duplicate generate-document's generation engine a
// third time (it's already inlined once in stripe-webhook and once in
// generate-document itself, both with a comment explaining why — the
// Supabase MCP deploy tool's bundler can't resolve cross-function
// relative imports). Instead this marks the document paid (price 0) the
// same way stripe-webhook does for a real Stripe payment, then forwards
// the caller's own request straight to generate-document, which already
// knows how to take a paid catalog document from there — same as any
// other checkout.
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const FREE_CATALOG_ID = "mentions_legales";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

interface DocumentRow {
  id: string;
  client_id: string;
  catalog_id: string | null;
  status: string;
  payment_status: string;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "Missing Authorization header" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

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
    .select("id, client_id, catalog_id, status, payment_status")
    .eq("id", documentId)
    .maybeSingle<DocumentRow>();
  if (docError) return json({ error: docError.message }, 500);
  if (!doc) return json({ error: "Document not found" }, 404);

  if (doc.client_id !== caller.id) {
    return json({ error: "Forbidden — not your document" }, 403);
  }
  if (doc.catalog_id !== FREE_CATALOG_ID) {
    return json({ error: "Your free Legal Monitoring document is a Legal Notice — this document isn't one." }, 400);
  }
  if (doc.status !== "pending_payment" || doc.payment_status !== "unpaid") {
    return json({ error: "This document is not awaiting payment." }, 409);
  }

  // Consume the credit first, conditioned on it still being true —
  // guards against a double-submit (two requests for two different
  // pending_payment Legal Notice drafts) redeeming it twice. Whichever
  // request wins this update is the one that gets to proceed.
  const { data: consumed, error: consumeError } = await admin
    .from("profiles")
    .update({ free_legal_notice_credit: false })
    .eq("id", caller.id)
    .eq("free_legal_notice_credit", true)
    .select("id")
    .maybeSingle();
  if (consumeError) return json({ error: consumeError.message }, 500);
  if (!consumed) return json({ error: "No free Legal Notice document credit is available on your account." }, 409);

  const { error: paymentUpdateError } = await admin
    .from("document_requests")
    .update({ payment_status: "paid", price_paid_cents: 0 })
    .eq("id", documentId);
  if (paymentUpdateError) {
    // Best-effort rollback so the client doesn't lose their credit to a
    // transient DB error.
    await admin.from("profiles").update({ free_legal_notice_credit: true }).eq("id", caller.id);
    return json({ error: paymentUpdateError.message }, 500);
  }

  const { error: paidTransitionError } = await admin.rpc("apply_document_transition", {
    p_document_id: documentId,
    p_to_status: "paid",
    p_changed_by: null,
    p_note: "Free Legal Notice document — Legal Monitoring subscription incentive",
  });
  if (paidTransitionError) {
    return json({ error: paidTransitionError.message }, 500);
  }

  // Hand off to generate-document with the caller's own bearer token —
  // its own auth/ownership/payment checks re-verify everything above
  // independently, exactly as they would for a real Stripe checkout.
  const generateResponse = await fetch(`${supabaseUrl}/functions/v1/generate-document`, {
    method: "POST",
    headers: {
      Authorization: authHeader,
      apikey: anonKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ documentId }),
  });
  const generateBody = await generateResponse.text();
  return new Response(generateBody, {
    status: generateResponse.status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
