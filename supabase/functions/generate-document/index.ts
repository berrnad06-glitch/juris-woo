// Phase 5: the walled-off AI seam. See `_shared/generationCore.ts` for
// `generateDraft()` / `templateFallback()` / the OpenAI cutover — this
// file is now just the HTTP handler: auth, gating, and the branch
// between the two generation paths.
//
// R2 payment cutover: documents with a `catalog_id` (new self-serve
// checkout flow) are gated on `payment_status === 'paid'` instead of the
// old quota check — see the `doc.catalog_id` branch below. Documents
// without a `catalog_id` (pre-cutover subscription flow, or any old
// subscriber's still-open document) keep the original
// `status === 'submitted'` + quota-check path completely unchanged, so
// nothing already in flight breaks.
import { createClient } from "npm:@supabase/supabase-js@2";
import { DOCUMENT_COLUMNS, type DocumentRow, runGeneration } from "../_shared/generationCore.ts";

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
    .select(DOCUMENT_COLUMNS)
    .eq("id", documentId)
    .maybeSingle<DocumentRow>();
  if (docError) return json({ error: docError.message }, 500);
  if (!doc) return json({ error: "Document not found" }, 404);

  // Caller must be this document's own client — never trust the client
  // id the frontend might send, only the JWT's own subject.
  if (doc.client_id !== caller.id) {
    return json({ error: "Forbidden — not your document" }, 403);
  }

  // New payment-gated flow: this document went through catalog checkout.
  // No quota check at all — payment already gates generation.
  if (doc.catalog_id) {
    if (doc.payment_status !== "paid" || doc.generated_draft !== null) {
      return json(
        { error: "This document has not been paid for yet, or has already been generated." },
        409,
      );
    }

    const result = await runGeneration(admin, doc, { toStatus: "generated" });
    if ("error" in result) return json({ error: result.error }, 500);
    return json({ document: result.document });
  }

  // Old subscription/quota flow — completely unchanged.
  if (doc.status !== "submitted" || doc.generated_draft !== null) {
    return json({ error: "This document has already been generated or is not in a generatable state" }, 409);
  }

  const { data: hasQuota, error: quotaError } = await admin.rpc("increment_quota_and_check", {
    p_client_id: doc.client_id,
    p_is_premium: doc.is_premium,
  });
  if (quotaError) return json({ error: quotaError.message }, 500);
  if (!hasQuota) {
    return json({ error: "Quota exceeded for this plan — upgrade or purchase an add-on to generate more documents." }, 403);
  }

  // review_type: 'none' skips the lawyer queue entirely — auto-deliver
  // straight from 'submitted', bypassing assign/approve. changed_by is
  // null: this transition has no human actor, only this function's
  // service-role client can reach apply_document_transition at all.
  const toStatus = doc.review_type === "none" ? "delivered" : "submitted";
  const notePreview = doc.review_type === "none" ? "Auto-delivered — no verification requested (review_type: none)" : undefined;

  const result = await runGeneration(admin, doc, {
    toStatus,
    note: notePreview,
  });
  if ("error" in result) return json({ error: result.error }, 500);
  return json({ document: result.document });
});
