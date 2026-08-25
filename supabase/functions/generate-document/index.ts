// Phase 5: the walled-off AI seam. `generateDraft()` below is a direct
// server-side port of the client wizard's `buildPreview()`
// (src/components/WizardSection.tsx) — same structured input, same
// template shape — plus the fix for the known gap: the original never
// used `objective`/`notes` even though both are collected. When a real
// OpenAI key exists, ONLY the body of `generateDraft()` changes to call
// the model instead of building a string; nothing else in this file, and
// nothing in the pipeline that calls it, needs to change.
import { createClient } from "npm:@supabase/supabase-js@2";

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
  generated_draft: string | null;
  is_premium: boolean;
  review_type: "included" | "extra_requested" | "none";
  document_type: string;
  jurisdiction: string;
  objective: string | null;
  party_a_name: string | null;
  party_a_country: string | null;
  party_b_name: string | null;
  party_b_country: string | null;
  relationship_type: string | null;
  contract_date: string | null;
  duration: string | null;
  amount: number | null;
  payment_terms: string | null;
  language: string | null;
  business_context: string | null;
  clauses: string[] | null;
  notes: string | null;
}

const dash = (v: string | null | undefined) => (v && v.trim() ? v : "—");

// Direct port of buildPreview() (src/components/WizardSection.tsx) — same
// shape, same fields — with OBJECTIVE and ADDITIONAL NOTES sections added,
// since the original silently dropped both despite collecting them.
function generateDraft(doc: DocumentRow): string {
  return `${(doc.document_type || "DOCUMENT").toUpperCase()}

BETWEEN
- ${dash(doc.party_a_name)} (${dash(doc.party_a_country)})
- ${dash(doc.party_b_name)} (${dash(doc.party_b_country)})

MAIN JURISDICTION: ${dash(doc.jurisdiction)}
DOCUMENT LANGUAGE: ${dash(doc.language)}
RELATIONSHIP TYPE: ${dash(doc.relationship_type)}

OBJECTIVE
${dash(doc.objective)}

BUSINESS CONTEXT
${dash(doc.business_context)}

MAIN PARAMETERS
- EFFECTIVE DATE: ${dash(doc.contract_date)}
- DURATION: ${dash(doc.duration)}
- AMOUNT: ${doc.amount !== null ? String(doc.amount) : "—"}
- PAYMENT TERMS: ${dash(doc.payment_terms)}

PLANNED CLAUSES
${(doc.clauses ?? []).length ? (doc.clauses ?? []).map(c => "- " + c).join("\n") : "- —"}

ADDITIONAL NOTES
${dash(doc.notes)}

---
This is a template-generated draft (model_used: template_fallback — no AI model was used yet). It will be reviewed by JurisWoo's legal team before delivery, unless no verification was requested for this document.`;
}

const DOCUMENT_COLUMNS =
  "id, client_id, status, generated_draft, is_premium, review_type, document_type, jurisdiction, objective, party_a_name, party_a_country, party_b_name, party_b_country, relationship_type, contract_date, duration, amount, payment_terms, language, business_context, clauses, notes";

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

  const draft = generateDraft(doc);

  // review_type: 'none' skips the lawyer queue entirely — auto-deliver
  // straight from 'submitted', bypassing assign/approve. changed_by is
  // null: this transition has no human actor, only this function's
  // service-role client can reach apply_document_transition at all.
  const toStatus = doc.review_type === "none" ? "delivered" : "submitted";
  const note =
    doc.review_type === "none"
      ? "Auto-delivered — no verification requested (review_type: none)"
      : "Draft generated (template fallback)";

  const { data: updated, error: rpcError } = await admin.rpc("apply_document_transition", {
    p_document_id: documentId,
    p_to_status: toStatus,
    p_changed_by: null,
    p_note: note,
    p_set_draft: true,
    p_draft_text: draft,
    p_set_model_used: true,
    p_model_used: "template_fallback",
  });
  if (rpcError) return json({ error: rpcError.message }, 500);

  return json({ document: updated });
});
