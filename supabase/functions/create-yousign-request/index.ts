// Phase 23 — real Yousign integration for the "Mandat JurisWoo" step's
// client signature (replaces nothing — no interim signature capture ever
// existed in this codebase; audited before starting, see
// project_phase3_services_hub_incorporation memory).
//
// Sandbox-only by design: the base URL below is hardcoded to
// api-sandbox.yousign.app, never the production host, so this can't
// accidentally fire a real signature request regardless of env config.
//
// Fix round 2: switched from AES to SES. AES mandatorily requires phone
// number + SMS OTP + ID document verification and is disabled by default
// on the account (needs a Yousign support request to activate) — not a
// config choice, confirmed via their own docs ("Updating the
// authentication for AES and QES is not permitted as the AES requires an
// OTP by SMS"). SES with signature_authentication_mode "no_otp" needs no
// phone number at all.
//
// Fix round 3: the Mandate document follows the client's platform
// language — scoped to French and English for now (client decision).
// Spanish and Arabic were prototyped but pulled back out: Arabic needs a
// font that actually carries glyphs for the Presentation-Forms codepoints
// arabic-reshaper produces (NotoNaskhArabic doesn't — it renders as tofu,
// since Noto expects OpenType GSUB shaping instead of the legacy
// presentation-forms codepoint approach reshaper-based PDF generation
// relies on) — real fix needs a proper reshaping-compatible font, left as
// a follow-up rather than shipping broken Arabic text on a legal document.
// French is the fallback for any other platform language.
import { createClient } from "npm:@supabase/supabase-js@2";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "npm:pdf-lib@1.17.1";

const YOUSIGN_BASE = "https://api-sandbox.yousign.app/v3";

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

interface IncorpRow {
  id: string;
  client_id: string;
  country: "France" | "Algérie";
  legal_form: string | null;
  answers: Record<string, string>;
  mandate_signature_status: "unsigned" | "pending" | "signed";
}

function splitName(name: string): { first: string; last: string } {
  const parts = name.trim().split(/\s+/);
  const first = parts[0] || "Client";
  const last = parts.slice(1).join(" ") || "JurisWoo";
  return { first, last };
}

// ─── Mandate templates, one per platform language ─────────────────────────
// Scoped to fr/en for now — see file header.
type LangCode = "fr" | "en";

const COUNTRY_NAMES: Record<LangCode, Record<IncorpRow["country"], string>> = {
  fr: { France: "France", Algérie: "Algérie" },
  en: { France: "France", Algérie: "Algeria" },
};

interface MandateTemplate {
  dateLocale: string;
  title: string;
  labels: { client: string; company: string; legalForm: string; country: string; caseRef: string; date: string };
  signatureLabel: string;
  body: (clientName: string, company: string, legalForm: string) => string;
}

const MANDATE_TEMPLATES: Record<LangCode, MandateTemplate> = {
  fr: {
    dateLocale: "fr-FR",
    title: "MANDAT JURISWOO",
    labels: { client: "Client", company: "Société", legalForm: "Forme juridique", country: "Pays", caseRef: "Référence dossier", date: "Date" },
    signatureLabel: "Signature du client :",
    body: (clientName, company, legalForm) =>
      `Je soussigné(e), ${clientName}, mandate JurisWoo pour effectuer en mon nom et pour mon ` +
      `compte les démarches administratives et formalités nécessaires à la création de la ` +
      `société ${company} (${legalForm}), notamment le dépôt du dossier de constitution ` +
      `auprès des organismes compétents.`,
  },
  en: {
    dateLocale: "en-GB",
    title: "JURISWOO MANDATE",
    labels: { client: "Client", company: "Company", legalForm: "Legal form", country: "Country", caseRef: "Case reference", date: "Date" },
    signatureLabel: "Client signature:",
    body: (clientName, company, legalForm) =>
      `I, the undersigned, ${clientName}, hereby grant JurisWoo a mandate to carry out, in my ` +
      `name and on my behalf, the administrative steps and formalities required for the ` +
      `incorporation of the company ${company} (${legalForm}), including the filing of the ` +
      `incorporation file with the relevant authorities.`,
  },
};

function resolveLang(input: string | undefined): LangCode {
  return input === "en" ? "en" : "fr";
}

function wrapLine(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(trial, size) > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = trial;
    }
  }
  if (line) lines.push(line);
  return lines;
}

async function buildMandatePdf(row: IncorpRow, clientName: string, lang: LangCode): Promise<Uint8Array> {
  const t = MANDATE_TEMPLATES[lang];
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4, points
  const ML = 50;
  const MR = 50;
  const pageWidth = 595.28;
  const contentWidth = pageWidth - ML - MR;
  const ink = rgb(0.06, 0.1, 0.18);
  const muted = rgb(0.29, 0.33, 0.41);
  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let y = 780;
  page.drawText(t.title, { x: ML, y, size: 18, font: bold, color: ink });
  y -= 30;

  const company = row.answers["company"] || row.answers["project"] || "—";
  const legalForm = row.legal_form ?? "—";
  const countryLabel = COUNTRY_NAMES[lang][row.country];
  const fields: [string, string][] = [
    [t.labels.client, clientName],
    [t.labels.company, company],
    [t.labels.legalForm, legalForm],
    [t.labels.country, countryLabel],
    [t.labels.caseRef, row.id],
    [t.labels.date, new Date().toLocaleDateString(t.dateLocale)],
  ];
  for (const [label, value] of fields) {
    page.drawText(`${label} :`, { x: ML, y, size: 10, font: bold, color: muted });
    page.drawText(value, { x: 180, y, size: 10, font: regular, color: ink });
    y -= 18;
  }

  y -= 20;
  const body = t.body(clientName, company, legalForm);
  const lines = wrapLine(body, regular, 10.5, contentWidth);
  for (const line of lines) {
    page.drawText(line, { x: ML, y, size: 10.5, font: regular, color: ink });
    y -= 16;
  }

  // Reserved area for the Yousign signature field (placed via the Fields
  // API below at matching coordinates — page height 841.89pt, Yousign's
  // field y-origin is the top-left of the page).
  page.drawText(t.signatureLabel, { x: ML, y: 130, size: 10, font: bold, color: muted });

  return pdfDoc.save();
}

async function yousignFetch(path: string, apiKey: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${YOUSIGN_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      ...(init.headers ?? {}),
    },
  });
}

// Fix round 4: never forward Yousign's raw API response (JSON error
// objects like {"type":"about:blank","detail":"..."}) to the client — it
// was rendering as literal red-text JSON on the page. The technical detail
// goes to console.error (visible in Supabase function logs) so the real
// cause is still debuggable; the client only ever gets this one clean,
// generic message.
const SIGNING_UNAVAILABLE_MESSAGE = "We couldn't start the signing process. Please try again or contact support.";

async function failStep(step: string, res: Response): Promise<Response> {
  const detail = await res.text().catch(() => "<no body>");
  console.error(`[create-yousign-request] Yousign error at step "${step}" (status ${res.status}): ${detail}`);
  return json({ error: SIGNING_UNAVAILABLE_MESSAGE }, 502);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const apiKey = Deno.env.get("YOUSIGN_API_KEY");
  if (!apiKey) return json({ error: "Yousign is not configured (missing YOUSIGN_API_KEY)" }, 500);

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

  let body: { requestId?: string; lang?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }
  const { requestId } = body;
  if (!requestId) return json({ error: "requestId is required" }, 400);
  const lang = resolveLang(body.lang);

  const admin = createClient(supabaseUrl, serviceKey);

  const { data: incorp, error: incorpError } = await admin
    .from("company_incorporation_requests")
    .select("id, client_id, country, legal_form, answers, mandate_signature_status")
    .eq("id", requestId)
    .maybeSingle<IncorpRow>();
  if (incorpError) return json({ error: incorpError.message }, 500);
  if (!incorp) return json({ error: "Incorporation request not found" }, 404);
  if (incorp.client_id !== caller.id) return json({ error: "Forbidden — not your incorporation request" }, 403);
  if (incorp.mandate_signature_status === "signed") {
    return json({ error: "The mandate has already been signed." }, 409);
  }

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id, name, email")
    .eq("id", caller.id)
    .maybeSingle<{ id: string; name: string; email: string }>();
  if (profileError) return json({ error: profileError.message }, 500);
  if (!profile) return json({ error: "Profile not found" }, 404);

  const { first, last } = splitName(profile.name);

  try {
    // 1. Create the signature request (delivery_mode "none" — required for
    // embedded iframe signing, per Yousign's docs).
    const srRes = await yousignFetch("/signature_requests", apiKey, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: `Mandat JurisWoo — ${incorp.answers["company"] || incorp.id}`,
        delivery_mode: "none",
      }),
    });
    if (!srRes.ok) return failStep("create signature request", srRes);
    const sr = await srRes.json();
    const signatureRequestId: string = sr.id;

    // 2. Upload the Mandate document, in the client's current platform language.
    const pdfBytes = await buildMandatePdf(incorp, profile.name, lang);
    const form = new FormData();
    form.append("file", new Blob([pdfBytes], { type: "application/pdf" }), "mandat-juriswoo.pdf");
    form.append("nature", "signable_document");
    const docRes = await yousignFetch(`/signature_requests/${signatureRequestId}/documents`, apiKey, {
      method: "POST",
      body: form,
    });
    if (!docRes.ok) return failStep("upload document", docRes);
    const docData = await docRes.json();
    const documentId: string = docData.id;

    // 3. Add the client as signer, Simple Electronic Signature level.
    const signerRes = await yousignFetch(`/signature_requests/${signatureRequestId}/signers`, apiKey, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        info: { first_name: first, last_name: last, email: profile.email, locale: lang },
        signature_level: "electronic_signature",
        signature_authentication_mode: "no_otp",
        delivery_mode: "none",
      }),
    });
    if (!signerRes.ok) return failStep("add signer", signerRes);
    const signer = await signerRes.json();
    const signerId: string = signer.id;

    // 4. Place the signature field (coordinates match the reserved area
    // drawn in buildMandatePdf — page is 841.89pt tall, y measured from
    // the top-left per Yousign's field API).
    const fieldRes = await yousignFetch(`/signature_requests/${signatureRequestId}/documents/${documentId}/fields`, apiKey, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "signature",
        signer_id: signerId,
        page: 1,
        x: 200,
        y: 680,
        width: 170,
        height: 74,
      }),
    });
    if (!fieldRes.ok) return failStep("place signature field", fieldRes);

    // 5. Activate — response carries the embeddable signature_link.
    const activateRes = await yousignFetch(`/signature_requests/${signatureRequestId}/activate`, apiKey, {
      method: "POST",
    });
    if (!activateRes.ok) return failStep("activate signature request", activateRes);
    const activated = await activateRes.json();
    const signatureLink: string | undefined = activated?.signers?.[0]?.signature_link;
    if (!signatureLink) {
      console.error(`[create-yousign-request] Yousign activation succeeded but returned no signature_link: ${JSON.stringify(activated)}`);
      return json({ error: SIGNING_UNAVAILABLE_MESSAGE }, 502);
    }

    const { error: updateError } = await admin
      .from("company_incorporation_requests")
      .update({
        mandate_signature_status: "pending",
        mandate_signature_request_id: signatureRequestId,
        mandate_signer_id: signerId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", incorp.id);
    if (updateError) return json({ error: updateError.message }, 500);

    return json({ signatureLink, isSandbox: true });
  } catch (err) {
    console.error(`[create-yousign-request] Unexpected error calling Yousign: ${err instanceof Error ? err.stack ?? err.message : String(err)}`);
    return json({ error: SIGNING_UNAVAILABLE_MESSAGE }, 500);
  }
});
