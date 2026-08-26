// Phase 5: the walled-off AI seam. `generateDraft()` below is a direct
// server-side port of the client wizard's `buildPreview()`
// (src/components/WizardSection.tsx) — same structured input, same
// template shape — plus the fix for the known gap: the original never
// used `objective`/`notes` even though both are collected. When a real
// OpenAI key exists, ONLY the body of `generateDraft()` changes to call
// the model instead of building a string; nothing else in this file, and
// nothing in the pipeline that calls it, needs to change.
//
// OpenAI cutover (this phase): `generateDraft()` now calls the model
// first and only falls back to the original template logic (kept below,
// unchanged, as `templateFallback()`) on failure. Model routing reuses
// the existing `is_premium` flag per the plan doc's sequencing note —
// no new classification logic.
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
// Kept verbatim as the failure-path fallback — never deleted, never dead
// code: every OpenAI failure that survives the retry lands here.
function templateFallback(doc: DocumentRow): string {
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

const SYSTEM_PROMPT = `You are a senior legal drafter producing professional legal documents for JurisWoo, a platform serving SMEs.

You will be given structured details about a legal document to draft (document type, jurisdiction, parties, dates, terms, clauses, business context, and the client's stated objective and notes).

Rules:
- Output ONLY the full text of the legal document itself — nothing else.
- Do NOT include any meta-commentary, preamble, explanation, or sign-off (no "Here is your document", no "I hope this helps").
- Do NOT wrap the output in markdown code fences or any markdown formatting — plain document text only, structured the way a real contract/legal document is structured (headings, numbered sections, defined terms as appropriate).
- Write the document in the language specified for it. If no language is specified, write in professional English.
- Incorporate every provided detail (parties, jurisdiction, dates, amounts, payment terms, clauses, objective, notes) naturally into the drafted text — do not ignore the objective or notes fields.
- Where a detail is missing or unspecified, use a clearly marked placeholder (e.g. "[TO BE COMPLETED]") rather than inventing facts.
- This is a genuine working draft that will be reviewed by a licensed lawyer before delivery to the client — write it at that level of quality and seriousness, not a toy example.`;

function buildUserPrompt(doc: DocumentRow): string {
  const clauses = (doc.clauses ?? []).length ? (doc.clauses ?? []).map(c => `- ${c}`).join("\n") : "- (none specified)";
  return `Draft the following legal document.

DOCUMENT TYPE: ${dash(doc.document_type)}
DOCUMENT LANGUAGE: ${dash(doc.language)}
MAIN JURISDICTION: ${dash(doc.jurisdiction)}
RELATIONSHIP TYPE: ${dash(doc.relationship_type)}

PARTIES
- Party A: ${dash(doc.party_a_name)} (${dash(doc.party_a_country)})
- Party B: ${dash(doc.party_b_name)} (${dash(doc.party_b_country)})

OBJECTIVE
${dash(doc.objective)}

BUSINESS CONTEXT
${dash(doc.business_context)}

MAIN TERMS
- Effective date: ${dash(doc.contract_date)}
- Duration: ${dash(doc.duration)}
- Amount: ${doc.amount !== null ? String(doc.amount) : "—"}
- Payment terms: ${dash(doc.payment_terms)}

CLAUSES TO INCLUDE
${clauses}

ADDITIONAL NOTES FROM CLIENT
${dash(doc.notes)}`;
}

interface DraftResult {
  draftText: string;
  modelUsed: string;
}

// 120s, not the originally-planned 30s: real-world testing showed a
// 30s cap (and even 55s) firing on the common case, not just genuine
// hangs — the full system+user prompt for a real document routinely
// takes longer than a short diagnostic prompt on the same model, so
// generations were being pushed onto the template fallback, and worse,
// each premature timeout was burning a second (retry) call on top. A
// slow-but-successful real draft is strictly better than a fast
// fallback, so this errs toward patience over a tight bound.
async function callOpenAI(model: string, apiKey: string, doc: DocumentRow): Promise<string> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 120_000);
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: buildUserPrompt(doc) },
        ],
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const bodyText = await res.text().catch(() => "");
      const err = new Error(`OpenAI API error ${res.status}: ${bodyText.slice(0, 500)}`);
      (err as Error & { status?: number }).status = res.status;
      throw err;
    }
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content;
    if (typeof text !== "string" || !text.trim()) {
      throw new Error("OpenAI returned an empty or malformed response");
    }
    return text.trim();
  } finally {
    clearTimeout(timeoutId);
  }
}

// Model routing: standard -> Luna, premium -> Terra, reusing the existing
// is_premium flag already used for quota checks (Phase 5's sequencing
// note) — no new classification logic. Calls OpenAI first; falls back to
// the original template on any failure so `generated_draft` is never
// left null. A missing/invalid key is logged loudly (it means the
// cutover itself isn't working) but not retried, since retrying an auth
// failure can't succeed.
async function generateDraft(doc: DocumentRow): Promise<DraftResult> {
  const model = doc.is_premium ? "gpt-5.6-terra" : "gpt-5.6-luna";
  const apiKey = Deno.env.get("OPENAI_API_KEY");

  if (!apiKey) {
    console.error(
      `[generate-document] OPENAI_API_KEY is not set — the OpenAI cutover is not active, falling back to template for document ${doc.id}. This needs to be fixed, not just tolerated.`,
    );
    return { draftText: templateFallback(doc), modelUsed: "template_fallback" };
  }

  try {
    const text = await callOpenAI(model, apiKey, doc);
    return { draftText: text, modelUsed: model };
  } catch (firstError) {
    const status = (firstError as Error & { status?: number }).status;
    const isAuthFailure = status === 401 || status === 403;
    console.error(
      `[generate-document] OpenAI call failed for document ${doc.id} (model=${model}): ${
        firstError instanceof Error ? firstError.message : String(firstError)
      }`,
    );

    if (isAuthFailure) {
      console.error(
        `[generate-document] OPENAI_API_KEY appears invalid (status ${status}) — the cutover is not functioning. Not retrying, falling back to template for document ${doc.id}.`,
      );
      return { draftText: templateFallback(doc), modelUsed: "template_fallback" };
    }

    // Transient-looking failure (timeout, 5xx, network) — retry once
    // after a short backoff.
    await new Promise(resolve => setTimeout(resolve, 2_000));
    try {
      const text = await callOpenAI(model, apiKey, doc);
      return { draftText: text, modelUsed: model };
    } catch (secondError) {
      console.error(
        `[generate-document] OpenAI retry also failed for document ${doc.id} (model=${model}): ${
          secondError instanceof Error ? secondError.message : String(secondError)
        }. Falling back to template.`,
      );
      return { draftText: templateFallback(doc), modelUsed: "template_fallback" };
    }
  }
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

  const { draftText, modelUsed } = await generateDraft(doc);

  // review_type: 'none' skips the lawyer queue entirely — auto-deliver
  // straight from 'submitted', bypassing assign/approve. changed_by is
  // null: this transition has no human actor, only this function's
  // service-role client can reach apply_document_transition at all.
  const toStatus = doc.review_type === "none" ? "delivered" : "submitted";
  const note =
    doc.review_type === "none"
      ? "Auto-delivered — no verification requested (review_type: none)"
      : modelUsed === "template_fallback"
        ? "Draft generated (template fallback)"
        : `Draft generated (${modelUsed})`;

  const { data: updated, error: rpcError } = await admin.rpc("apply_document_transition", {
    p_document_id: documentId,
    p_to_status: toStatus,
    p_changed_by: null,
    p_note: note,
    p_set_draft: true,
    p_draft_text: draftText,
    p_set_model_used: true,
    p_model_used: modelUsed,
  });
  if (rpcError) return json({ error: rpcError.message }, 500);

  return json({ document: updated });
});
