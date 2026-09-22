// Yousign -> SignWell migration — SignWell calls this directly (no user
// JWT), so verifying event.hash is mandatory before trusting anything in
// the payload, same pattern as yousign-webhook's HMAC check and
// stripe-webhook's signature check.
//
// Verification method (confirmed from SignWell's own docs, different from
// Yousign's separate-signing-secret approach): HMAC-SHA256 keyed with the
// webhook ID itself (SIGNWELL_WEBHOOK_ID) over the message
// `${event.type}@${event.time}`, compared against event.hash. There is no
// additional signing secret beyond the webhook ID.
//
// This webhook was already registered on SignWell's dashboard (callback
// URL configured there) — this function does not create or manage that
// subscription via the API.
//
// yousign-webhook/create-yousign-request are left completely untouched —
// same no-deletion rollback pattern as everywhere else in this project.
//
// Admin<->Partner Mandate addition (2026-09-25): this is the ONE webhook
// callback URL registered on SignWell's account — there is no separate
// subscription for the new 2-signer partner mandate documents created by
// create-partner-mandate-request/index.ts, so their events land here too,
// routed by looking the SignWell document id up in partner_mandates
// instead of (or in addition to) company_incorporation_requests.
// `document_signed` now needs real handling (previously a no-op ack for
// every event but `document_completed`) — it's how JurisWoo's own
// signature is detected so the mandate can flip to "partner_pending" and
// unlock the lawyer's turn; the Client Mandate's single-signer flow still
// never needs it, so that lookup is scoped to partner_mandates only.
import { createClient } from "npm:@supabase/supabase-js@2";

const SIGNWELL_BASE = "https://www.signwell.com/api/v1";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function verifySignwellHash(eventType: string, eventTime: number | string, hash: string, webhookId: string): Promise<boolean> {
  const message = `${eventType}@${eventTime}`;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(webhookId),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  const computed = Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
  return timingSafeEqual(computed, hash);
}

interface SignwellWebhookPayload {
  event?: {
    type?: string;
    time?: number | string;
    hash?: string;
    related_signer?: {
      email?: string;
      name?: string;
    };
  };
  data?: {
    object?: {
      id?: string;
      status?: string;
    };
  };
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  // Confirmed root cause (2026-09-22): SignWell webhook ids are 36-char
  // UUIDs (see List Webhooks response, e.g. "3c8e7dcc-fbba-4427-a566-
  // 915f78273dcf"), but SIGNWELL_WEBHOOK_ID as stored came out to 37 chars
  // — a stray trailing whitespace/newline from however the secret was set.
  // That extra byte changes the HMAC key entirely, so every single event
  // failed verification (100% failure rate observed in logs). Trim
  // defensively rather than only fixing the stored secret, since the same
  // copy/paste mistake is easy to reintroduce.
  const webhookId = Deno.env.get("SIGNWELL_WEBHOOK_ID")?.trim();
  if (!webhookId) {
    console.error("[signwell-webhook] Missing SIGNWELL_WEBHOOK_ID — refusing to process.");
    return json({ error: "Webhook not configured" }, 500);
  }

  const rawBody = await req.text();
  let payload: SignwellWebhookPayload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return json({ error: "Invalid JSON payload" }, 400);
  }

  const eventType = payload.event?.type;
  const eventTime = payload.event?.time;
  const eventHash = payload.event?.hash;
  if (!eventType || eventTime === undefined || !eventHash) {
    console.error("[signwell-webhook] Payload missing event.type/time/hash — refusing to process.");
    return json({ error: "Invalid payload" }, 400);
  }

  const valid = await verifySignwellHash(eventType, eventTime, eventHash, webhookId);
  if (!valid) {
    // webhookIdLen kept in the log (never the value itself) — it's what
    // exposed the trailing-whitespace bug above; cheap to keep watching for
    // a regression (should always read 36).
    console.error(`[signwell-webhook] Hash verification failed. eventType=${eventType} webhookIdLen=${webhookId.length}`);
    return json({ error: "Invalid signature" }, 401);
  }

  const documentId = payload.data?.object?.id;

  const apiKey = Deno.env.get("SIGNWELL_API_KEY");
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  if (!apiKey) return json({ error: "SignWell is not configured (missing SIGNWELL_API_KEY)" }, 500);
  const admin = createClient(supabaseUrl, serviceKey);

  // document_signed: only meaningful for the 2-signer partner mandate —
  // this is how JurisWoo's own (first) signature is detected so the
  // mandate can flip to "partner_pending" and unlock the lawyer's turn.
  // The Client Mandate is single-signer, so it has nothing to do here;
  // every other event stays a no-op ack.
  if (eventType === "document_signed") {
    const relatedEmail = payload.event?.related_signer?.email;
    if (documentId && relatedEmail) {
      const { data: pm } = await admin
        .from("partner_mandates")
        .select("id, status, admin_signer_email")
        .eq("signwell_document_id", documentId)
        .maybeSingle<{ id: string; status: string; admin_signer_email: string | null }>();
      if (pm && pm.status === "admin_pending" && pm.admin_signer_email === relatedEmail) {
        const { error: updateError } = await admin
          .from("partner_mandates")
          .update({
            status: "partner_pending",
            admin_signed_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq("id", pm.id);
        if (updateError) console.error(`[signwell-webhook] Failed to flip partner mandate ${pm.id} to partner_pending: ${updateError.message}`);
      }
    }
    return json({ received: true });
  }

  // Only act on completion beyond this point — every other event
  // (document_sent, document_viewed, etc.) is a no-op ack, same as
  // yousign-webhook only acting on signature_request.done and
  // stripe-webhook ignoring unhandled types.
  if (eventType !== "document_completed" || !documentId) {
    return json({ received: true });
  }

  // Try the Client Mandate first (single-signer, company_incorporation_requests).
  const { data: incorp, error: incorpError } = await admin
    .from("company_incorporation_requests")
    .select("id, mandate_signature_status")
    .eq("mandate_signature_request_id", documentId)
    .maybeSingle<{ id: string; mandate_signature_status: string }>();
  if (incorpError) return json({ error: incorpError.message }, 500);

  if (incorp) {
    if (incorp.mandate_signature_status === "signed") return json({ received: true }); // already processed

    const downloadRes = await fetch(`${SIGNWELL_BASE}/documents/${documentId}/completed_pdf`, {
      headers: { "X-Api-Key": apiKey },
    });
    if (!downloadRes.ok) {
      console.error(`[signwell-webhook] Failed to download signed document: ${await downloadRes.text()}`);
      return json({ error: "Failed to download signed document from SignWell" }, 502);
    }
    const pdfBytes = new Uint8Array(await downloadRes.arrayBuffer());

    const path = `${incorp.id}/mandate/mandat-signe.pdf`;
    const { error: uploadError } = await admin.storage
      .from("incorporation-documents")
      .upload(path, pdfBytes, { contentType: "application/pdf", upsert: true });
    if (uploadError) {
      console.error(`[signwell-webhook] Failed to store signed document: ${uploadError.message}`);
      return json({ error: uploadError.message }, 500);
    }

    // Audit-trail completeness: explicit signed-at moment, distinct from
    // updated_at. mandate_signer_name/email/mandate_template_version were
    // already snapshotted by create-signwell-request at request-creation
    // time — nothing more to set here beyond status/path/provider/timestamp,
    // same split as yousign-webhook.
    const signedAt = new Date().toISOString();
    const { error: updateError } = await admin
      .from("company_incorporation_requests")
      .update({
        mandate_signature_status: "signed",
        mandate_signed_doc_path: path,
        mandate_signed_via: "signwell",
        mandate_signed_at: signedAt,
        updated_at: signedAt,
      })
      .eq("id", incorp.id);
    if (updateError) return json({ error: updateError.message }, 500);

    return json({ received: true });
  }

  // Not a Client Mandate document — try the Admin<->Partner Mandate
  // (2-signer; document_completed here means BOTH JurisWoo and the
  // Partner have signed, since apply_signing_order made the lawyer's
  // turn only reachable after JurisWoo's).
  const { data: pm, error: pmError } = await admin
    .from("partner_mandates")
    .select("id, status")
    .eq("signwell_document_id", documentId)
    .maybeSingle<{ id: string; status: string }>();
  if (pmError) return json({ error: pmError.message }, 500);
  if (!pm) {
    console.error(`[signwell-webhook] No Client Mandate or Partner Mandate found for document id ${documentId}`);
    return json({ received: true });
  }
  if (pm.status === "signed") return json({ received: true }); // already processed

  const downloadRes = await fetch(`${SIGNWELL_BASE}/documents/${documentId}/completed_pdf`, {
    headers: { "X-Api-Key": apiKey },
  });
  if (!downloadRes.ok) {
    console.error(`[signwell-webhook] Failed to download signed partner mandate: ${await downloadRes.text()}`);
    return json({ error: "Failed to download signed document from SignWell" }, 502);
  }
  const pdfBytes = new Uint8Array(await downloadRes.arrayBuffer());

  const path = `${pm.id}/mandat-signe.pdf`;
  const { error: uploadError } = await admin.storage
    .from("partner-mandate-documents")
    .upload(path, pdfBytes, { contentType: "application/pdf", upsert: true });
  if (uploadError) {
    console.error(`[signwell-webhook] Failed to store signed partner mandate: ${uploadError.message}`);
    return json({ error: uploadError.message }, 500);
  }

  const signedAt = new Date().toISOString();
  const { error: updateError } = await admin
    .from("partner_mandates")
    .update({
      status: "signed",
      signed_doc_path: path,
      signed_via: "signwell",
      lawyer_signed_at: signedAt,
      updated_at: signedAt,
    })
    .eq("id", pm.id);
  if (updateError) return json({ error: updateError.message }, 500);

  return json({ received: true });
});
