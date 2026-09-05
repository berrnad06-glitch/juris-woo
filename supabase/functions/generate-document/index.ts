// Phase 5: the walled-off AI seam — generateDraft()/templateFallback()/
// the OpenAI cutover, plus the HTTP handler (auth, gating, and the
// branch between the two generation paths). This used to import that
// logic from ../_shared/generationCore.ts; inlined instead (Phase 17)
// because the Supabase MCP deploy tool's bundler couldn't resolve the
// relative `_shared` import across functions — the logic itself is
// unchanged from generationCore.ts, just duplicated here and in
// stripe-webhook/index.ts (the other caller). generationCore.ts is kept
// in the repo as the canonical reference copy; if a future deploy
// method (CLI/CI) can resolve cross-function relative imports, switch
// both callers back to importing it instead of inlining.
//
// R2 payment cutover: documents with a `catalog_id` (new self-serve
// checkout flow) are gated on `payment_status === 'paid'` instead of the
// old quota check — see the `doc.catalog_id` branch below. Documents
// without a `catalog_id` (pre-cutover subscription flow, or any old
// subscriber's still-open document) keep the original
// `status === 'submitted'` + quota-check path completely unchanged, so
// nothing already in flight breaks.
import { createClient } from "npm:@supabase/supabase-js@2";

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
  catalog_id: string | null;
  payment_status: string;
  // Audit 13 / Per-Document Forms Phase 1: answers to a document type's
  // own dynamic fields (document_catalog.question_schema) — populated by
  // the wizard for the 7 zero-parties types, '{}' for everything else.
  type_answers: Record<string, unknown> | null;
}

const DOCUMENT_COLUMNS =
  "id, client_id, status, generated_draft, is_premium, review_type, document_type, jurisdiction, objective, party_a_name, party_a_country, party_b_name, party_b_country, relationship_type, contract_date, duration, amount, payment_terms, language, business_context, clauses, notes, catalog_id, payment_status, type_answers";

// camelCase field id -> readable label, e.g. "meetingDateTime" ->
// "Meeting Date Time". Field ids come from document_catalog.question_schema
// (see the per-document-fields-phase1 migration) — doesn't need to match
// the wizard's own i18n labels exactly, just needs to read clearly to the
// model, in English, regardless of the document's own output language.
function humanizeFieldId(id: string): string {
  return id.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()).trim();
}

function formatTypeAnswerValue(v: unknown): string {
  if (Array.isArray(v)) {
    if (v.length === 0) return "—";
    // Phase 2: IT Development Agreement's milestoneList stores an array
    // of {name, deliverable, date} objects, not option strings — each
    // entry's own values are joined so the model sees e.g. "Design phase
    // — UI mockups — 2026-10-01" instead of "[object Object]".
    if (typeof v[0] === "object" && v[0] !== null) {
      return v
        .map((entry) =>
          Object.values(entry as Record<string, unknown>)
            .filter((x) => x !== "" && x !== null && x !== undefined)
            .join(" — "),
        )
        .join("; ");
    }
    return v.join(", ");
  }
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (v === null || v === undefined || v === "") return "—";
  return String(v);
}

// Appended to both templateFallback() and buildUserPrompt() below — this
// is the actual quality fix Audit 13 exists for; collecting the fields in
// the wizard without threading them into the prompt would improve
// nothing.
function buildTypeAnswersSection(typeAnswers: Record<string, unknown> | null | undefined): string {
  if (!typeAnswers || Object.keys(typeAnswers).length === 0) return "";
  const lines = Object.entries(typeAnswers).map(([k, v]) => `- ${humanizeFieldId(k)}: ${formatTypeAnswerValue(v)}`);
  return `\n\nTYPE-SPECIFIC DETAILS\n${lines.join("\n")}`;
}

const dash = (v: string | null | undefined) => (v && v.trim() ? v : "—");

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
${buildTypeAnswersSection(doc.type_answers)}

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
- This is a genuine working draft that will be reviewed by a licensed lawyer before delivery to the client — write it at that level of quality and seriousness, not a toy example.
- When a "TYPE-SPECIFIC DETAILS" section is present, it contains the information genuinely required for this specific document type (e.g. meeting resolutions for minutes, data-processing purposes for a privacy policy, registration details for a legal notice) — treat it as the primary structural content of the document, not a supplementary note, and do not substitute the generic party/context fields for it where the two would conflict.`;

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
${dash(doc.notes)}
${buildTypeAnswersSection(doc.type_answers)}`;
}

interface DraftResult {
  draftText: string;
  modelUsed: string;
}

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

// Model routing: Luna for everything, for now — Terra is retired but not
// deleted (is_premium/DOCUMENT_TYPE_IS_PREMIUM keep classifying documents
// exactly as before; only the model choice ignores it). Re-adding Terra
// for specific document types later is a one-line change back to
// `doc.is_premium ? "gpt-5.6-terra" : "gpt-5.6-luna"`.
async function generateDraft(doc: DocumentRow): Promise<DraftResult> {
  const model = "gpt-5.6-luna";
  const apiKey = Deno.env.get("OPENAI_API_KEY");

  if (!apiKey) {
    console.error(
      `[generationCore] OPENAI_API_KEY is not set — the OpenAI cutover is not active, falling back to template for document ${doc.id}. This needs to be fixed, not just tolerated.`,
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
      `[generationCore] OpenAI call failed for document ${doc.id} (model=${model}): ${
        firstError instanceof Error ? firstError.message : String(firstError)
      }`,
    );

    if (isAuthFailure) {
      console.error(
        `[generationCore] OPENAI_API_KEY appears invalid (status ${status}) — the cutover is not functioning. Not retrying, falling back to template for document ${doc.id}.`,
      );
      return { draftText: templateFallback(doc), modelUsed: "template_fallback" };
    }

    await new Promise(resolve => setTimeout(resolve, 2_000));
    try {
      const text = await callOpenAI(model, apiKey, doc);
      return { draftText: text, modelUsed: model };
    } catch (secondError) {
      console.error(
        `[generationCore] OpenAI retry also failed for document ${doc.id} (model=${model}): ${
          secondError instanceof Error ? secondError.message : String(secondError)
        }. Falling back to template.`,
      );
      return { draftText: templateFallback(doc), modelUsed: "template_fallback" };
    }
  }
}

type RunGenerationResult = { document: unknown } | { error: string };

async function runGeneration(
  admin: ReturnType<typeof createClient>,
  doc: DocumentRow,
  opts: { toStatus: string; note?: string; changedBy?: string | null },
): Promise<RunGenerationResult> {
  const { draftText, modelUsed } = await generateDraft(doc);
  const note =
    opts.note ??
    (modelUsed === "template_fallback" ? "Draft generated (template fallback)" : `Draft generated (${modelUsed})`);

  const { data: updated, error } = await admin.rpc("apply_document_transition", {
    p_document_id: doc.id,
    p_to_status: opts.toStatus,
    p_changed_by: opts.changedBy ?? null,
    p_note: note,
    p_set_draft: true,
    p_draft_text: draftText,
    p_set_model_used: true,
    p_model_used: modelUsed,
  });
  if (error) return { error: error.message };
  return { document: updated };
}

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

    // Auto-review: reverses the earlier "review is optional,
    // client-initiated" design (see document-transition's requestReview
    // action, which this reuses the exact same generated ->
    // review_requested transition of, just triggered by the system
    // instead of a client button click). A document whose catalog entry
    // doesn't offer professional review is untouched — 'generated' stays
    // its real terminal state, exactly as before. This branch is not the
    // live trigger path (stripe-webhook's checkout.session.completed
    // handler is — see its own copy of this same logic) but is kept in
    // sync in case this endpoint is ever called again.
    const { data: catalogRow } = await admin
      .from("document_catalog")
      .select("professional_review_available")
      .eq("id", doc.catalog_id)
      .maybeSingle<{ professional_review_available: boolean }>();
    if (catalogRow?.professional_review_available) {
      const { error: reviewRequestedAtError } = await admin
        .from("document_requests")
        .update({ review_requested_at: new Date().toISOString() })
        .eq("id", documentId);
      if (reviewRequestedAtError) return json({ error: reviewRequestedAtError.message }, 500);

      const { data: reviewRequestedDoc, error: autoReviewError } = await admin.rpc("apply_document_transition", {
        p_document_id: documentId,
        p_to_status: "review_requested",
        p_changed_by: null,
        p_note: "Automatically submitted for professional review after generation",
      });
      if (autoReviewError) return json({ error: autoReviewError.message }, 500);
      return json({ document: reviewRequestedDoc });
    }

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
