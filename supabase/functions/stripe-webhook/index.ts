// Phase 9: Stripe calls this directly — no user JWT, so signature
// verification against STRIPE_WEBHOOK_SECRET is mandatory before trusting
// anything in the payload. Every write here uses the service role, same
// pattern as every prior phase's system-driven writes.
//
// Phase 10: plan→quota mapping and price→plan lookups now read from the
// real public.plans table instead of a hardcoded PLAN_QUOTAS object or
// STRIPE_PRICE_* env lookups — this is the only place those numbers come
// from now.
//
// generateDraft()/templateFallback()/runGeneration() below are inlined
// from supabase/functions/_shared/generationCore.ts (identical logic to
// the repo copy, and to generate-document's own inlined copy) — this
// used to be a plain relative import, but the Supabase MCP deploy tool's
// bundler couldn't resolve the relative `_shared` import across
// functions, so both callers inline it at deploy time instead.
// generationCore.ts stays in the repo as the canonical reference copy.
//
// Phase 18: sendEmail()/buildRefDossier()/buildOrderConfirmationEmail()
// below are inlined from supabase/functions/_shared/sendEmail.ts, same
// cross-function-import gotcha as generationCore.ts above.
// _shared/sendEmail.ts stays in the repo as the canonical reference copy.
import { createClient } from "npm:@supabase/supabase-js@2";
import Stripe from "npm:stripe@17";

// Phase 24: Legal Monitoring's recurring price — used only to recognize
// (and skip) its own subscription.created events here, since Legal
// Monitoring subscriptions are set up by checkout.session.completed below,
// not by the manual-Enterprise-onboarding path further down.
const MONITORING_PRICE_ID = "price_1U694C3p35nLtrvweAjLK5zV";

function mapMonitoringStatus(stripeStatus: Stripe.Subscription.Status): "trialing" | "active" | "past_due" | "cancelled" {
  if (stripeStatus === "trialing") return "trialing";
  if (stripeStatus === "active") return "active";
  if (stripeStatus === "past_due") return "past_due";
  if (stripeStatus === "canceled") return "cancelled";
  // unpaid / incomplete / incomplete_expired / paused — no exact column
  // value for these; past_due is the closest "needs attention" state.
  return "past_due";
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
  price_paid_cents?: number | null;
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
  created_at: string;
  // Audit 13 / Per-Document Forms Phase 1: answers to a document type's
  // own dynamic fields (document_catalog.question_schema) — populated by
  // the wizard for the 7 zero-parties types, '{}' for everything else.
  type_answers: Record<string, unknown> | null;
}

const DOCUMENT_COLUMNS =
  "id, client_id, status, generated_draft, is_premium, review_type, document_type, jurisdiction, objective, party_a_name, party_a_country, party_b_name, party_b_country, relationship_type, contract_date, duration, amount, payment_terms, language, business_context, clauses, notes, catalog_id, payment_status, created_at, type_answers";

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

// ─── Inlined from _shared/sendEmail.ts (see comment above) ────────────────

async function sendEmail({ to, subject, html }: { to: string; subject: string; html: string }): Promise<void> {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) {
    console.error(`[sendEmail] RESEND_API_KEY is not set — skipping send of "${subject}" to ${to}.`);
    return;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: "JurisWoo <no-reply@email.juriswoo.my>", to, subject, html }),
    });
    if (!res.ok) {
      const bodyText = await res.text().catch(() => "");
      console.error(`[sendEmail] Resend send failed (${res.status}) for "${subject}" to ${to}: ${bodyText.slice(0, 500)}`);
    }
  } catch (err) {
    console.error(`[sendEmail] Resend send threw for "${subject}" to ${to}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

function buildRefDossier(documentId: string, createdAt: string): string {
  const d = new Date(createdAt);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const num = (parseInt(documentId.replace(/-/g, "").slice(0, 8), 16) % 9000) + 1000;
  return `JW-${yyyy}-${mm}-${num}`;
}

function formatPriceEUR(cents: number | null): string {
  if (cents === null) return "—";
  return (cents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const DASHBOARD_DOCUMENTS_URL = "https://www.juriswoo.my/dashboard/documents";

function emailShell(bodyHtml: string, footerNote: string): string {
  return `<!doctype html>
<html lang="fr"><body style="margin:0;padding:0;background:#e8eaee;font-family:Georgia,'Times New Roman',serif;color:#1E293B;">
<div style="max-width:640px;margin:0 auto;background:#ffffff;">
  <div style="background:#0A1C30;padding:24px 32px;text-align:left;">
    <span style="font-family:Georgia,serif;font-size:26px;color:#ffffff;">Juris<em style="color:#CAA368;font-style:italic;">Woo</em></span>
  </div>
  <div style="padding:32px;font-size:15px;line-height:1.65;color:#1E293B;">
    ${bodyHtml}
    <p style="margin-top:26px;">Merci de votre confiance,</p>
    <p style="font-family:Georgia,serif;color:#0A1C30;font-style:italic;font-size:15.5px;">L'équipe JurisWoo</p>
  </div>
  <div style="background:#0A1C30;color:rgba(255,255,255,.7);padding:28px 32px;font-size:12.5px;font-family:Arial,sans-serif;line-height:1.6;">
    <div style="font-family:Georgia,serif;color:#ffffff;font-size:20px;margin-bottom:10px;">Juris<em style="color:#CAA368;font-style:italic;">Woo</em></div>
    <p style="margin:0;">Point d'entrée unique pour vos projets juridiques et internationaux.<br/>
    <a href="https://juriswoo.com" style="color:#CAA368;text-decoration:none;">juriswoo.com</a></p>
    <div style="border-top:1px solid rgba(255,255,255,.15);margin-top:16px;padding-top:14px;color:rgba(255,255,255,.5);font-size:11.5px;">
      ${footerNote}
    </div>
  </div>
</div>
</body></html>`;
}

function ctaButton(href: string, label: string): string {
  return `<p style="text-align:center;margin:26px 0 12px;"><a href="${href}" style="display:inline-block;background:#CAA368;color:#0A1C30;padding:14px 28px;font-family:Arial,sans-serif;font-size:13px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;border-radius:2px;text-decoration:none;">${label}</a></p>`;
}

function box(title: string, html: string, dark = false): string {
  const bg = dark ? "#0A1C30" : "#F7F4EC";
  const color = dark ? "rgba(255,255,255,.85)" : "#1E293B";
  const titleColor = dark ? "#CAA368" : "#0A1C30";
  return `<div style="background:${bg};border-left:3px solid #CAA368;padding:16px 22px;margin:18px 0;">
    <div style="font-family:Georgia,serif;color:${titleColor};font-weight:700;letter-spacing:.06em;text-transform:uppercase;font-size:12.5px;margin-bottom:6px;">${title}</div>
    <div style="color:${color};font-size:14.5px;">${html}</div>
  </div>`;
}

function buildOrderConfirmationEmail(opts: {
  clientFirstName: string;
  documentTitle: string;
  jurisdiction: string;
  refDossier: string;
  priceTotal: string;
}): { subject: string; html: string } {
  const subject = `Votre document est en préparation — Réf. ${opts.refDossier}`;
  const body = `
    <h2 style="font-family:Georgia,serif;color:#0A1C30;font-size:24px;font-weight:500;margin:0 0 14px;">Merci, ${opts.clientFirstName} — votre commande est confirmée.</h2>
    <p style="margin:0 0 14px;">Nous avons bien reçu votre commande et le paiement. Votre document est en cours de préparation technique. Une fois prêt, vous pourrez le télécharger depuis votre espace client — et demander à tout moment une vérification par un juriste inscrit si vous souhaitez une assurance supplémentaire.</p>
    ${box(
      "Récapitulatif de commande",
      `<b style="color:#0A1C30;">${opts.documentTitle}</b> · ${opts.jurisdiction}<br/>
       Référence dossier : <b style="color:#0A1C30;">${opts.refDossier}</b>`,
    )}
    <div style="background:#ffffff;border:1px solid #E8E2D3;border-radius:2px;margin:18px 0;">
      <div style="display:flex;justify-content:space-between;padding:12px 20px;border-bottom:1px solid #E8E2D3;font-size:14.5px;color:#41506A;font-family:Arial,sans-serif;"><span>Document + génération technique</span><b style="color:#0A1C30;">Inclus</b></div>
      <div style="display:flex;justify-content:space-between;padding:12px 20px;border-bottom:1px solid #E8E2D3;font-size:14.5px;color:#41506A;font-family:Arial,sans-serif;"><span>Livraison Word + PDF</span><b style="color:#0A1C30;">Incluse</b></div>
      <div style="display:flex;justify-content:space-between;padding:12px 20px;border-bottom:1px solid #E8E2D3;font-size:14.5px;color:#41506A;font-family:Arial,sans-serif;"><span>1 modification mineure sous 7 jours</span><b style="color:#0A1C30;">Incluse</b></div>
      <div style="background:#FBF9F4;padding:16px 20px;display:flex;justify-content:space-between;align-items:center;font-family:Georgia,serif;color:#0A1C30;font-size:20px;border-top:2px solid #CAA368;"><span>Montant payé</span><b>${opts.priceTotal}</b></div>
    </div>
    <h3 style="font-family:Georgia,serif;color:#0A1C30;font-size:17px;font-weight:600;margin:22px 0 8px;">Ce qui va se passer maintenant</h3>
    <ul style="list-style:none;padding:0;margin:16px 0;">
      <li style="padding:10px 0;font-size:14px;"><b style="color:#0A1C30;font-family:Georgia,serif;">✓ Génération technique du document</b><br/><small style="color:#7B8698;font-family:Arial,sans-serif;font-size:12px;">Immédiat · Terminée</small></li>
      <li style="padding:10px 0;font-size:14px;"><b style="color:#0A1C30;font-family:Georgia,serif;">○ Document disponible dans votre espace client</b><br/><small style="color:#7B8698;font-family:Arial,sans-serif;font-size:12px;">Sous quelques instants</small></li>
    </ul>
    ${ctaButton(DASHBOARD_DOCUMENTS_URL, "Suivre ma commande →")}
  `;
  return {
    subject,
    html: emailShell(
      body,
      "Vous recevez cet email suite à votre commande sur juriswoo.com. La vérification par un juriste, lorsqu'elle est demandée, porte sur le périmètre de la mission confiée et ne constitue pas une garantie générale applicable à toutes les situations.",
    ),
  };
}

async function sendOrderConfirmationEmail(admin: ReturnType<typeof createClient>, doc: DocumentRow): Promise<void> {
  const { data: profile } = await admin
    .from("profiles")
    .select("name, email")
    .eq("id", doc.client_id)
    .maybeSingle<{ name: string; email: string }>();
  if (!profile?.email) {
    console.error(`[stripe-webhook] Skipping order-confirmation email for document ${doc.id} — no profile/email found for client ${doc.client_id}.`);
    return;
  }
  const { subject, html } = buildOrderConfirmationEmail({
    clientFirstName: (profile.name || "").split(" ")[0] || profile.name || "",
    documentTitle: doc.document_type,
    jurisdiction: doc.jurisdiction,
    refDossier: buildRefDossier(doc.id, doc.created_at),
    // Documents de droit britannique : facturés en livres.
    priceTotal: doc.price_paid_cents == null
      ? "—"
      : `${formatPriceEUR(doc.price_paid_cents)} ${doc.jurisdiction === "United Kingdom" ? "£" : "€"}`,
  });
  await sendEmail({ to: profile.email, subject, html });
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

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

interface ProfileMatch {
  id: string;
  stripe_customer_id: string | null;
}

interface PlanRow {
  id: string;
  quota_standard: number;
  quota_premium: number;
  self_serve_checkout: boolean;
}

const PLAN_COLUMNS = "id, quota_standard, quota_premium, self_serve_checkout";

async function planRowById(admin: ReturnType<typeof createClient>, planId: string): Promise<PlanRow | null> {
  const { data } = await admin.from("plans").select(PLAN_COLUMNS).eq("id", planId).maybeSingle<PlanRow>();
  return data ?? null;
}

async function planRowByPriceId(admin: ReturnType<typeof createClient>, priceId: string | undefined): Promise<PlanRow | null> {
  if (!priceId) return null;
  const { data } = await admin.from("plans").select(PLAN_COLUMNS).eq("stripe_price_id", priceId).maybeSingle<PlanRow>();
  return data ?? null;
}

async function findProfileByCustomerId(
  admin: ReturnType<typeof createClient>,
  customerId: string,
): Promise<ProfileMatch | null> {
  const { data } = await admin
    .from("profiles")
    .select("id, stripe_customer_id")
    .eq("stripe_customer_id", customerId)
    .maybeSingle<ProfileMatch>();
  return data ?? null;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const stripeSecretKey = Deno.env.get("STRIPE_SECRET_KEY");
  const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  if (!stripeSecretKey || !webhookSecret) {
    console.error("[stripe-webhook] Missing STRIPE_SECRET_KEY or STRIPE_WEBHOOK_SECRET — cannot verify signatures.");
    return json({ error: "Webhook not configured" }, 500);
  }
  const stripe = new Stripe(stripeSecretKey, { apiVersion: "2024-06-20" });

  const signature = req.headers.get("stripe-signature");
  const rawBody = await req.text();
  if (!signature) return json({ error: "Missing stripe-signature header" }, 400);

  let event: Stripe.Event;
  try {
    // constructEventAsync (not constructEvent) — the sync version relies
    // on Node's crypto module, which isn't available in the Deno edge
    // runtime; the async variant uses SubtleCrypto instead.
    event = await stripe.webhooks.constructEventAsync(rawBody, signature, webhookSecret);
  } catch (err) {
    console.error(`[stripe-webhook] Signature verification failed: ${err instanceof Error ? err.message : String(err)}`);
    return json({ error: "Invalid signature" }, 400);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(supabaseUrl, serviceKey);

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;

      // R2: this event now fires for both the old subscription Checkout
      // (mode: 'subscription', jw_plan metadata) and the new one-time
      // document-generation Checkout (mode: 'payment', metadata.kind).
      // Branch on metadata.kind rather than assuming every occurrence is
      // a subscription — that assumption stopped being safe once this
      // second Checkout kind existed.
      if (session.mode === "payment" && session.metadata?.["kind"] === "document_generation") {
        const documentId = session.metadata?.["document_id"];
        const clientId = session.metadata?.["client_id"];
        if (!documentId || !clientId) {
          console.error(
            `[stripe-webhook] document_generation checkout.session.completed missing document_id/client_id metadata (session ${session.id})`,
          );
          break;
        }

        const { data: doc, error: docError } = await admin
          .from("document_requests")
          .select(DOCUMENT_COLUMNS)
          .eq("id", documentId)
          .maybeSingle<DocumentRow>();
        if (docError || !doc) {
          console.error(
            `[stripe-webhook] document_generation checkout.session.completed referenced unknown document ${documentId} (session ${session.id})`,
          );
          break;
        }
        if (doc.client_id !== clientId) {
          console.error(
            `[stripe-webhook] document_generation checkout.session.completed client mismatch for document ${documentId} (session ${session.id})`,
          );
          break;
        }
        // Idempotency: Stripe can redeliver this event. Don't re-charge
        // the payment record or re-run (and re-bill nothing, but still
        // waste an OpenAI call on) generation for a document already
        // marked paid/generated.
        if (doc.payment_status === "paid" || doc.generated_draft !== null) {
          console.warn(
            `[stripe-webhook] document_generation checkout.session.completed for document ${documentId} already paid/generated — skipping (session ${session.id})`,
          );
          break;
        }

        const paymentIntentId =
          typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null;
        const { error: paymentUpdateError } = await admin
          .from("document_requests")
          .update({
            payment_status: "paid",
            price_paid_cents: session.amount_total ?? null,
            stripe_payment_intent_id: paymentIntentId,
          })
          .eq("id", documentId);
        if (paymentUpdateError) {
          console.error(`[stripe-webhook] Failed to record payment for document ${documentId}: ${paymentUpdateError.message}`);
          break;
        }

        // E1 — order confirmation. Fired right after payment_status is
        // set to 'paid'. sendEmail() never throws (logs and swallows on
        // failure), so a broken/misconfigured Resend key can never block
        // or roll back the payment confirmation that already succeeded
        // above.
        await sendOrderConfirmationEmail(admin, { ...doc, payment_status: "paid", price_paid_cents: session.amount_total ?? null });

        // Logged status transition (audited via status_history, same
        // path every prior phase uses) — separate from the generation
        // transition below so 'paid' is visible even if generation is
        // still running or the function is interrupted after this point.
        const { error: paidTransitionError } = await admin.rpc("apply_document_transition", {
          p_document_id: documentId,
          p_to_status: "paid",
          p_changed_by: null,
          p_note: "Payment confirmed via Stripe checkout",
        });
        if (paidTransitionError) {
          console.error(`[stripe-webhook] Failed to transition document ${documentId} to 'paid': ${paidTransitionError.message}`);
          break;
        }

        const result = await runGeneration(admin, { ...doc, payment_status: "paid" }, { toStatus: "generated" });
        if ("error" in result) {
          console.error(`[stripe-webhook] Generation failed for document ${documentId}: ${result.error}`);
          break;
        }

        // Auto-review: reverses the earlier "review is optional,
        // client-initiated" design (see document-transition's
        // requestReview action, which this reuses the exact same
        // generated -> review_requested transition of, just triggered by
        // the system instead of a client button click). A document whose
        // catalog entry doesn't offer professional review is untouched —
        // 'generated' stays its real terminal state, exactly as before.
        if (doc.catalog_id) {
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
            if (reviewRequestedAtError) {
              console.error(
                `[stripe-webhook] Failed to set review_requested_at for document ${documentId}: ${reviewRequestedAtError.message}`,
              );
            } else {
              const { error: autoReviewError } = await admin.rpc("apply_document_transition", {
                p_document_id: documentId,
                p_to_status: "review_requested",
                p_changed_by: null,
                p_note: "Automatically submitted for professional review after generation",
              });
              if (autoReviewError) {
                console.error(
                  `[stripe-webhook] Failed to auto-submit document ${documentId} for review: ${autoReviewError.message}`,
                );
              }
            }
          }
        }
        break;
      }

      // Phase 3: company incorporation's one-time checkout (mirrors the
      // document_generation branch above) — marks payment_status 'paid'
      // and advances status to 'submitted' so it shows up for staff
      // assignment (see B6). No generation step here — incorporation has
      // no AI-drafted output, just a paid case moving into processing.
      if (session.mode === "payment" && session.metadata?.["kind"] === "company_incorporation") {
        const requestId = session.metadata?.["request_id"];
        const clientId = session.metadata?.["client_id"];
        if (!requestId || !clientId) {
          console.error(
            `[stripe-webhook] company_incorporation checkout.session.completed missing request_id/client_id metadata (session ${session.id})`,
          );
          break;
        }

        const { data: incorp, error: incorpError } = await admin
          .from("company_incorporation_requests")
          .select("id, client_id, payment_status, legal_form, country, answers")
          .eq("id", requestId)
          .maybeSingle<{
            id: string;
            client_id: string;
            payment_status: string;
            legal_form: string | null;
            country: string | null;
            answers: Record<string, string> | null;
          }>();
        if (incorpError || !incorp) {
          console.error(
            `[stripe-webhook] company_incorporation checkout.session.completed referenced unknown request ${requestId} (session ${session.id})`,
          );
          break;
        }
        if (incorp.client_id !== clientId) {
          console.error(
            `[stripe-webhook] company_incorporation checkout.session.completed client mismatch for request ${requestId} (session ${session.id})`,
          );
          break;
        }
        // The fee is taken in two instalments (client, 2026-12-11). Which
        // one this is comes from the session's own metadata; a session
        // written before the split carries no phase, and was the whole
        // fee, so it still settles the dossier outright.
        const phase = session.metadata?.["phase"] === "balance"
          ? "balance"
          : session.metadata?.["phase"] === "deposit"
            ? "deposit"
            : "full";

        // Idempotency: Stripe can redeliver this event. Each instalment is
        // checked against the state it alone advances, so a redelivered
        // deposit cannot overwrite a balance that has since been paid.
        const alreadyApplied = phase === "deposit"
          ? incorp.payment_status !== "unpaid"
          : incorp.payment_status === "paid";
        if (alreadyApplied) {
          console.warn(
            `[stripe-webhook] company_incorporation checkout.session.completed for request ${requestId} already recorded as ${incorp.payment_status} (phase ${phase}) — skipping (session ${session.id})`,
          );
          break;
        }

        const paidCents = session.amount_total ?? null;
        const nowIso = new Date().toISOString();
        // price_cents is the dossier's full price, so only a payment that
        // IS the full price may set it. An instalment records itself in
        // its own column and leaves the headline price alone.
        const incorpUpdate: Record<string, unknown> = phase === "deposit"
          ? {
            payment_status: "deposit_paid",
            deposit_paid_cents: paidCents,
            deposit_paid_at: nowIso,
            // The dossier's full fee, carried on the session rather than
            // inferred by doubling the deposit — which would be wrong on
            // any odd-cent total.
            price_cents: Number.isFinite(Number(session.metadata?.["total_cents"]))
              ? Number(session.metadata?.["total_cents"])
              : null,
            status: "submitted",
            updated_at: nowIso,
          }
          : phase === "balance"
          ? {
            payment_status: "paid",
            balance_paid_cents: paidCents,
            balance_paid_at: nowIso,
            updated_at: nowIso,
          }
          : {
            payment_status: "paid",
            price_cents: paidCents,
            status: "submitted",
            updated_at: nowIso,
          };

        const { error: incorpUpdateError } = await admin
          .from("company_incorporation_requests")
          .update(incorpUpdate)
          .eq("id", requestId);
        if (incorpUpdateError) {
          console.error(`[stripe-webhook] Failed to record ${phase} payment for incorporation request ${requestId}: ${incorpUpdateError.message}`);
        }

        // Phase 26: auto-fill "My Company" once incorporation is paid —
        // this is the point the client's wizard answers are finalized
        // (RLS blocks further client edits once paid). Merge, not
        // overwrite: any field the client already filled in manually on
        // their company profile wins; incorporation data only fills gaps.
        // One-time population, not a locked sync — still fully editable
        // afterward.
        const answers = incorp.answers ?? {};
        const derived = {
          company_name: answers["company"] || answers["project"] || null,
          legal_form: incorp.legal_form,
          country: incorp.country,
          director_name: answers["director"] || null,
          address: answers["address"] || null,
          activity: answers["activity"] || null,
        };
        const { data: existingCompanyProfile } = await admin
          .from("client_company_profiles")
          .select("company_name, legal_form, registration_number, country, director_name, activity, address, description")
          .eq("client_id", incorp.client_id)
          .maybeSingle<{
            company_name: string | null;
            legal_form: string | null;
            registration_number: string | null;
            country: string | null;
            director_name: string | null;
            activity: string | null;
            address: string | null;
            description: string | null;
          }>();
        const merged = {
          company_name: existingCompanyProfile?.company_name || derived.company_name,
          legal_form: existingCompanyProfile?.legal_form || derived.legal_form,
          country: existingCompanyProfile?.country || derived.country,
          director_name: existingCompanyProfile?.director_name || derived.director_name,
          address: existingCompanyProfile?.address || derived.address,
          activity: existingCompanyProfile?.activity || derived.activity,
          registration_number: existingCompanyProfile?.registration_number ?? null,
          description: existingCompanyProfile?.description ?? null,
        };
        const { error: companyProfileError } = await admin
          .from("client_company_profiles")
          .upsert(
            { client_id: incorp.client_id, ...merged, updated_at: new Date().toISOString() },
            { onConflict: "client_id" },
          );
        if (companyProfileError) {
          console.error(`[stripe-webhook] Failed to auto-fill company profile for client ${incorp.client_id}: ${companyProfileError.message}`);
        }
        break;
      }

      // Phase 24: Legal Monitoring's own recurring checkout — separate
      // from the plan-subscription fallback below (which assumes
      // metadata.jw_plan, never set on this checkout).
      if (session.mode === "subscription" && session.metadata?.["kind"] === "legal_monitoring") {
        const clientId = session.metadata?.["client_id"];
        const subscriptionId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
        if (!clientId || !subscriptionId) {
          console.error(
            `[stripe-webhook] legal_monitoring checkout.session.completed missing client_id/subscription (session ${session.id})`,
          );
          break;
        }
        const subscription = await stripe.subscriptions.retrieve(subscriptionId);
        const status = mapMonitoringStatus(subscription.status);
        const trialEndsAt = subscription.trial_end ? new Date(subscription.trial_end * 1000).toISOString() : null;

        const { error: upsertError } = await admin
          .from("monitoring_subscriptions")
          .upsert(
            { client_id: clientId, stripe_subscription_id: subscriptionId, status, trial_ends_at: trialEndsAt },
            { onConflict: "client_id" },
          );
        if (upsertError) {
          console.error(`[stripe-webhook] Failed to upsert monitoring_subscriptions for client ${clientId}: ${upsertError.message}`);
        }

        // Phase 27: the 1-free-Legal-Notice-document incentive replacing
        // the old 14-day trial. Granted here (subscription genuinely
        // started, confirmed by Stripe) rather than at checkout-session
        // creation, same "don't trust the client, trust the webhook"
        // rule every other paid grant in this file already follows.
        // Redeemed later by redeem-monitoring-document-credit, which
        // flips this back to false.
        const { error: creditError } = await admin
          .from("profiles")
          .update({ free_legal_notice_credit: true })
          .eq("id", clientId);
        if (creditError) {
          console.error(`[stripe-webhook] Failed to grant free Legal Notice credit for client ${clientId}: ${creditError.message}`);
        }
        break;
      }

      const customerId = typeof session.customer === "string" ? session.customer : session.customer?.id;
      const planId = session.metadata?.["jw_plan"];
      if (!customerId || !planId) {
        console.error(`[stripe-webhook] checkout.session.completed missing customer/plan metadata (session ${session.id})`);
        break;
      }
      const plan = await planRowById(admin, planId);
      if (!plan) {
        console.error(`[stripe-webhook] checkout.session.completed referenced unknown plan '${planId}' (session ${session.id})`);
        break;
      }
      const subscriptionId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id ?? null;
      const { error } = await admin
        .from("profiles")
        .update({
          plan: plan.id,
          stripe_subscription_id: subscriptionId,
          subscription_status: "active",
          docs_quota_standard: plan.quota_standard,
          docs_quota_premium: plan.quota_premium,
        })
        .eq("stripe_customer_id", customerId);
      if (error) console.error(`[stripe-webhook] Failed to apply checkout.session.completed: ${error.message}`);
      break;
    }

    case "invoice.paid": {
      const invoice = event.data.object as Stripe.Invoice;
      const customerId = typeof invoice.customer === "string" ? invoice.customer : invoice.customer?.id;
      if (!customerId) break;

      // Phase 24: a Legal Monitoring renewal invoice shares the same
      // Stripe customer as that client's document plan (one customer per
      // profile) — without this guard, its invoice.paid would wrongly
      // reset docs_used_standard/premium, which has nothing to do with
      // Legal Monitoring. Legal Monitoring itself has no quota to reset.
      if (invoice.lines.data.some(line => line.price?.id === MONITORING_PRICE_ID)) break;

      // New billing period = fresh quota. current_period_end comes from
      // the invoice's line item period (the subscription's renewed period).
      const periodEnd = invoice.lines.data[0]?.period?.end;
      const patch: Record<string, unknown> = { docs_used_standard: 0, docs_used_premium: 0 };
      if (periodEnd) patch["current_period_end"] = new Date(periodEnd * 1000).toISOString();
      const { error } = await admin.from("profiles").update(patch).eq("stripe_customer_id", customerId);
      if (error) console.error(`[stripe-webhook] Failed to apply invoice.paid: ${error.message}`);
      break;
    }

    case "customer.subscription.updated": {
      const subscription = event.data.object as Stripe.Subscription;
      const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer?.id;
      if (!customerId) break;

      // Phase 24: this subscription id belongs to a Legal Monitoring
      // subscription, not a document-plan one — update that table instead
      // and skip the profiles/plan handling below entirely.
      const { data: monRow } = await admin
        .from("monitoring_subscriptions")
        .select("id")
        .eq("stripe_subscription_id", subscription.id)
        .maybeSingle<{ id: string }>();
      if (monRow) {
        const { error: monError } = await admin
          .from("monitoring_subscriptions")
          .update({
            status: mapMonitoringStatus(subscription.status),
            trial_ends_at: subscription.trial_end ? new Date(subscription.trial_end * 1000).toISOString() : null,
          })
          .eq("id", monRow.id);
        if (monError) console.error(`[stripe-webhook] Failed to apply monitoring customer.subscription.updated: ${monError.message}`);
        break;
      }

      const priceId = subscription.items.data[0]?.price?.id;
      const plan = await planRowByPriceId(admin, priceId);
      // Deliberate choice (documented, revisit if wrong): docs_used_*
      // stays as-is on a plan change — it resets only on the next
      // invoice.paid renewal, not immediately on upgrade/downgrade. This
      // is the simpler, more defensible default: it avoids granting a
      // free reset via a quick upgrade-then-downgrade, at the cost of a
      // downgrading client possibly starting the new (lower) quota
      // already partway used for the rest of the current cycle.
      const patch: Record<string, unknown> = {
        subscription_status: subscription.status,
      };
      if (plan) {
        patch["plan"] = plan.id;
        patch["docs_quota_standard"] = plan.quota_standard;
        patch["docs_quota_premium"] = plan.quota_premium;
      }
      const { error } = await admin.from("profiles").update(patch).eq("stripe_customer_id", customerId);
      if (error) console.error(`[stripe-webhook] Failed to apply customer.subscription.updated: ${error.message}`);
      break;
    }

    case "customer.subscription.deleted": {
      const subscription = event.data.object as Stripe.Subscription;
      const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer?.id;
      if (!customerId) break;

      // Phase 24: same Legal-Monitoring-vs-plan branch as
      // customer.subscription.updated above.
      const { data: monRow } = await admin
        .from("monitoring_subscriptions")
        .select("id")
        .eq("stripe_subscription_id", subscription.id)
        .maybeSingle<{ id: string }>();
      if (monRow) {
        const { error: monError } = await admin
          .from("monitoring_subscriptions")
          .update({ status: "cancelled" })
          .eq("id", monRow.id);
        if (monError) console.error(`[stripe-webhook] Failed to apply monitoring customer.subscription.deleted: ${monError.message}`);
        break;
      }

      // Cancellation affects billing status only — same soft-delete
      // philosophy as Phase 7. Documents/history are never touched here.
      const { error } = await admin
        .from("profiles")
        .update({ subscription_status: "canceled" })
        .eq("stripe_customer_id", customerId);
      if (error) console.error(`[stripe-webhook] Failed to apply customer.subscription.deleted: ${error.message}`);
      break;
    }

    case "customer.subscription.created": {
      // Manual Enterprise onboarding: admin creates a subscription
      // directly in the Stripe dashboard (no Checkout involved). To set
      // this up correctly, when creating the subscription in Stripe's
      // dashboard, admin must add these key/value pairs under the
      // subscription's "Metadata" section:
      //   jw_plan             -> "enterprise" (or whichever plan applies)
      //   jw_quota_standard   -> e.g. "20"  (standard docs/month, as a plain number string)
      //   jw_quota_premium    -> e.g. "10"  (premium docs/month, as a plain number string)
      // If metadata is omitted, this falls back to the matching plans
      // row's quota_standard/quota_premium (logged as a warning) — admin
      // corrects it afterward via the admin client-detail quota editor.
      const subscription = event.data.object as Stripe.Subscription;
      const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer?.id;
      if (!customerId) {
        console.error(`[stripe-webhook] customer.subscription.created with no customer id (subscription ${subscription.id})`);
        break;
      }

      // Phase 24: Legal Monitoring subscriptions are fully handled by
      // checkout.session.completed above — this event fires for them too
      // (every new subscription does), but they carry no jw_plan metadata
      // and must never fall into the manual-Enterprise-onboarding guess
      // below. Recognized by price id since the subscription itself
      // (unlike the Checkout Session) doesn't carry the "kind" metadata.
      if (subscription.items.data[0]?.price?.id === MONITORING_PRICE_ID) break;

      // customer.subscription.created fires for EVERY new subscription,
      // including the ones self-serve Checkout just created — those are
      // already fully handled by checkout.session.completed above, and
      // don't carry jw_plan metadata (that's only set on the Checkout
      // Session, not copied onto the resulting subscription). Without
      // this guard, this handler would treat that "no metadata" case as
      // an implicit Enterprise-onboarding signal and clobber the plan
      // checkout.session.completed just set — confirmed live during
      // Phase 9 testing (a Business checkout got overwritten to
      // Enterprise 50/50 immediately after). Skip entirely when the
      // subscription's price belongs to a self-serve plan.
      const selfServePriceId = subscription.items.data[0]?.price?.id;
      const selfServePlan = await planRowByPriceId(admin, selfServePriceId);
      if (selfServePlan?.self_serve_checkout) {
        break;
      }

      let profile = await findProfileByCustomerId(admin, customerId);
      if (!profile) {
        // Expected for a brand-new manually-created customer — fall back
        // to matching by the Stripe customer's email against profiles.email.
        const customer = await stripe.customers.retrieve(customerId);
        const email = "email" in customer ? customer.email : null;
        if (email) {
          const { data: byEmail } = await admin
            .from("profiles")
            .select("id, stripe_customer_id")
            .eq("email", email)
            .maybeSingle<ProfileMatch>();
          if (byEmail) {
            profile = byEmail;
            const { error: backfillError } = await admin
              .from("profiles")
              .update({ stripe_customer_id: customerId })
              .eq("id", byEmail.id);
            if (backfillError) console.error(`[stripe-webhook] Failed to backfill stripe_customer_id: ${backfillError.message}`);
          }
        }
      }

      if (!profile) {
        console.error(
          `[stripe-webhook] customer.subscription.created for Stripe customer ${customerId} matched no JurisWoo profile by customer id or email — likely an operational mistake (subscription created for an email with no matching client). Subscription ${subscription.id} was NOT applied to any profile.`,
        );
        break;
      }

      const metadata = subscription.metadata ?? {};
      const jwPlan = metadata["jw_plan"];
      const planId = jwPlan && jwPlan.trim() ? jwPlan : "enterprise";

      let standard: number;
      let premium: number;
      const metaStandard = metadata["jw_quota_standard"];
      const metaPremium = metadata["jw_quota_premium"];
      if (metaStandard && metaPremium && !Number.isNaN(Number(metaStandard)) && !Number.isNaN(Number(metaPremium))) {
        standard = Number(metaStandard);
        premium = Number(metaPremium);
      } else {
        const fallback = (await planRowById(admin, planId)) ?? (await planRowById(admin, "enterprise"));
        standard = fallback?.quota_standard ?? 0;
        premium = fallback?.quota_premium ?? 0;
        console.warn(
          `[stripe-webhook] customer.subscription.created (subscription ${subscription.id}, profile ${profile.id}) had no/invalid jw_quota_standard/jw_quota_premium metadata — applied plans table default ${standard}/${premium}. Admin must correct this via the client quota editor.`,
        );
      }

      const { error: applyError } = await admin
        .from("profiles")
        .update({
          plan: planId,
          stripe_subscription_id: subscription.id,
          subscription_status: "active",
          docs_quota_standard: standard,
          docs_quota_premium: premium,
        })
        .eq("id", profile.id);
      if (applyError) console.error(`[stripe-webhook] Failed to apply customer.subscription.created: ${applyError.message}`);
      break;
    }

    default:
      // Unhandled event types are fine to ignore — Stripe sends many more
      // than we act on.
      break;
  }

  return json({ received: true });
});
