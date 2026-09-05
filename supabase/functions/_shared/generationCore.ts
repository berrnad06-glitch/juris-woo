// R2: extracted from generate-document's original body so the same
// generation logic (OpenAI call, retry, template fallback, transition
// write) is callable both from generate-document's HTTP handler (old
// subscription flow) and directly from stripe-webhook after a
// document_generation Checkout Session completes (new payment-gated
// flow) — no HTTP hop between edge functions.
//
// Phase 17: neither caller actually imports this file anymore — the
// Supabase MCP deploy tool's bundler couldn't resolve the relative
// `_shared` import across functions, so generate-document/index.ts and
// stripe-webhook/index.ts each now inline this same logic directly
// instead. This file stays as the canonical reference copy (keep all
// three in sync by hand); switch back to a real import from both
// callers if a future deploy method can resolve it.
import { createClient } from "npm:@supabase/supabase-js@2";

export interface DocumentRow {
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

export const DOCUMENT_COLUMNS =
  "id, client_id, status, generated_draft, is_premium, review_type, document_type, jurisdiction, objective, party_a_name, party_a_country, party_b_name, party_b_country, relationship_type, contract_date, duration, amount, payment_terms, language, business_context, clauses, notes, catalog_id, payment_status, type_answers";

// camelCase field id -> readable label, e.g. "meetingDateTime" ->
// "Meeting Date Time". Field ids come from document_catalog.question_schema
// (see the per-document-fields-phase1 migration) — this doesn't need to
// match the wizard's own i18n labels exactly, it just needs to read
// clearly to the model, in English, regardless of the document's own
// output language (the system prompt already handles that translation).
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

// Appended to both templateFallback() and buildUserPrompt() (each
// caller's own copy) so a document type's real, structured answers reach
// the draft regardless of which path generates it — this is the actual
// quality fix Audit 13 exists for; collecting the fields in the wizard
// without this would improve nothing.
export function buildTypeAnswersSection(typeAnswers: Record<string, unknown> | null | undefined): string {
  if (!typeAnswers || Object.keys(typeAnswers).length === 0) return "";
  const lines = Object.entries(typeAnswers).map(([k, v]) => `- ${humanizeFieldId(k)}: ${formatTypeAnswerValue(v)}`);
  return `\n\nTYPE-SPECIFIC DETAILS\n${lines.join("\n")}`;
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

// Model routing: Luna for everything, for now — Terra is retired but not
// deleted (is_premium/DOCUMENT_TYPE_IS_PREMIUM keep classifying documents
// exactly as before; only the model choice ignores it). Re-adding Terra
// for specific document types later is a one-line change back to
// `doc.is_premium ? "gpt-5.6-terra" : "gpt-5.6-luna"`, same "leave it,
// don't drop it" pattern as every other retired mechanism in this
// project (quota columns, plan columns, etc.). Calls OpenAI first; falls
// back to the original template on any failure so `generated_draft` is
// never left null. A missing/invalid key is logged loudly (it means the
// cutover itself isn't working) but not retried, since retrying an auth
// failure can't succeed.
export async function generateDraft(doc: DocumentRow): Promise<DraftResult> {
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

    // Transient-looking failure (timeout, 5xx, network) — retry once
    // after a short backoff.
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

export type RunGenerationResult = { document: unknown } | { error: string };

// Shared write path: generate the draft, then apply it through
// apply_document_transition (same audited path every prior phase uses)
// so status_history gets an entry regardless of which caller triggered
// generation.
export async function runGeneration(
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

export type AutoReviewResult = { error: string } | { submitted: false } | { submitted: true; document: unknown };

// Auto-review: reverses the earlier "review is optional, client-initiated"
// design (see document-transition's requestReview action, which this
// reuses the exact same generated -> review_requested transition of, just
// triggered by the system instead of a client button click). Called once
// runGeneration has already landed a document at 'generated' — a document
// whose catalog entry doesn't offer professional review is untouched,
// 'generated' stays its real terminal state, exactly as before.
export async function autoSubmitForReviewIfEligible(
  admin: ReturnType<typeof createClient>,
  documentId: string,
  catalogId: string | null,
): Promise<AutoReviewResult> {
  if (!catalogId) return { submitted: false };

  const { data: catalogRow } = await admin
    .from("document_catalog")
    .select("professional_review_available")
    .eq("id", catalogId)
    .maybeSingle<{ professional_review_available: boolean }>();
  if (!catalogRow?.professional_review_available) return { submitted: false };

  const { error: reviewRequestedAtError } = await admin
    .from("document_requests")
    .update({ review_requested_at: new Date().toISOString() })
    .eq("id", documentId);
  if (reviewRequestedAtError) return { error: reviewRequestedAtError.message };

  const { data: updated, error: transitionError } = await admin.rpc("apply_document_transition", {
    p_document_id: documentId,
    p_to_status: "review_requested",
    p_changed_by: null,
    p_note: "Automatically submitted for professional review after generation",
  });
  if (transitionError) return { error: transitionError.message };
  return { submitted: true, document: updated };
}
