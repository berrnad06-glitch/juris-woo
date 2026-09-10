// Phase 23 — Yousign calls this directly (no user JWT), so HMAC-SHA256
// signature verification against YOUSIGN_WEBHOOK_SECRET is mandatory
// before trusting anything in the payload, same pattern as stripe-webhook's
// STRIPE_WEBHOOK_SECRET check.
//
// This function's webhook subscription (URL + signing secret) must be
// registered on Yousign's side and YOUSIGN_WEBHOOK_SECRET set as an edge
// function secret by someone with Supabase project access — this session's
// tooling can create migrations/deploy functions/run SQL directly, but has
// no way to set edge function secrets, and the platform's own safety
// classifier blocks both hardcoding a secret in deployed source and
// writing one into the database from here. See the phase report for the
// exact registration payload (POST /webhooks/subscriptions) and setup
// steps.
import { createClient } from "npm:@supabase/supabase-js@2";

const YOUSIGN_BASE = "https://api-sandbox.yousign.app/v3";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function verifySignature(rawBody: string, header: string | null, secret: string): Promise<boolean> {
  if (!header) return false;
  const expectedPrefix = "sha256=";
  const provided = header.startsWith(expectedPrefix) ? header.slice(expectedPrefix.length) : header;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody));
  const computed = Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
  return timingSafeEqual(computed, provided);
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const webhookSecret = Deno.env.get("YOUSIGN_WEBHOOK_SECRET");
  if (!webhookSecret) {
    console.error("[yousign-webhook] Missing YOUSIGN_WEBHOOK_SECRET — refusing to process.");
    return json({ error: "Webhook not configured" }, 500);
  }

  const rawBody = await req.text();
  const signatureHeader = req.headers.get("x-yousign-signature-256");
  const valid = await verifySignature(rawBody, signatureHeader, webhookSecret);
  if (!valid) {
    console.error("[yousign-webhook] Signature verification failed.");
    return json({ error: "Invalid signature" }, 401);
  }

  let payload: { event_name?: string; sandbox?: boolean; data?: { signature_request?: { id?: string; status?: string } } };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return json({ error: "Invalid JSON payload" }, 400);
  }

  const eventName = payload.event_name;
  const signatureRequestId = payload.data?.signature_request?.id;

  // Only act on completion — every other event (activated, reminder_executed,
  // etc.) is a no-op ack, same as stripe-webhook ignoring unhandled types.
  if (eventName !== "signature_request.done" || !signatureRequestId) {
    return json({ received: true });
  }

  const apiKey = Deno.env.get("YOUSIGN_API_KEY");
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  if (!apiKey) return json({ error: "Yousign is not configured (missing YOUSIGN_API_KEY)" }, 500);

  const admin = createClient(supabaseUrl, serviceKey);

  const { data: incorp, error: incorpError } = await admin
    .from("company_incorporation_requests")
    .select("id, mandate_signature_status")
    .eq("mandate_signature_request_id", signatureRequestId)
    .maybeSingle<{ id: string; mandate_signature_status: string }>();
  if (incorpError) return json({ error: incorpError.message }, 500);
  if (!incorp) {
    console.error(`[yousign-webhook] No incorporation request found for signature_request_id ${signatureRequestId}`);
    return json({ received: true });
  }
  if (incorp.mandate_signature_status === "signed") return json({ received: true }); // already processed

  const downloadRes = await fetch(`${YOUSIGN_BASE}/signature_requests/${signatureRequestId}/documents/download`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!downloadRes.ok) {
    console.error(`[yousign-webhook] Failed to download signed document: ${await downloadRes.text()}`);
    return json({ error: "Failed to download signed document from Yousign" }, 502);
  }
  const pdfBytes = new Uint8Array(await downloadRes.arrayBuffer());

  const path = `${incorp.id}/mandate/mandat-signe.pdf`;
  const { error: uploadError } = await admin.storage
    .from("incorporation-documents")
    .upload(path, pdfBytes, { contentType: "application/pdf", upsert: true });
  if (uploadError) {
    console.error(`[yousign-webhook] Failed to store signed document: ${uploadError.message}`);
    return json({ error: uploadError.message }, 500);
  }

  // Audit-trail completeness: explicit signed-at moment, distinct from
  // updated_at (which also moves on unrelated row edits).
  const signedAt = new Date().toISOString();
  const { error: updateError } = await admin
    .from("company_incorporation_requests")
    .update({
      mandate_signature_status: "signed",
      mandate_signed_doc_path: path,
      mandate_signed_via: "yousign",
      mandate_signed_at: signedAt,
      updated_at: signedAt,
    })
    .eq("id", incorp.id);
  if (updateError) return json({ error: updateError.message }, 500);

  return json({ received: true });
});
