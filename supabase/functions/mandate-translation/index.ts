// English Mandate Download (2026-09-10) — informational-translation
// download layered on top of the real, French-signed Mandate. Design
// decision (client-confirmed): the signed Mandate stays French — that's
// the document actually presented to and signed by the client via
// Yousign, and the one referenced by every audit-trail column
// (mandate_signed_at/mandate_signer_name/mandate_signed_via/
// mandate_signed_doc_path). This function never touches any of that.
// It only reads the same stored `answers`/`legal_form` plus the
// already-recorded signature facts (signer name, signed-at timestamp)
// to render an English translation on demand, purely for download —
// never uploaded to Yousign, never given a signature field, never
// stored anywhere. Gated on the mandate already being signed, so this
// can never be mistaken for (or used as) a second signable version.
//
// Sections 3-7's fixed legal text is the same human-authored English
// translation used for the pre-signature English draft in
// create-yousign-request/index.ts (kept in sync manually — cross-
// function imports don't resolve with the Supabase MCP deploy tool,
// see that file's header comment for why every edge function here
// duplicates its own copy of shared logic instead).
//
// Updated specimen (2026-09-21, content-only): Turkey added to the
// Purpose clause, new "Use of local partners" section (5), Limits/
// Duration wording updated, and the Agent section now states JurisWoo's
// real entity details — mirrors create-yousign-request/index.ts and
// create-signwell-request/index.ts exactly; keep all three in sync.
import { createClient } from "npm:@supabase/supabase-js@2";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "npm:pdf-lib@1.17.1";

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
  legal_form: string | null;
  answers: Record<string, string>;
  mandate_signature_status: "unsigned" | "pending" | "signed";
  mandate_signer_name: string | null;
  mandate_signed_at: string | null;
  mandate_signed_via: "yousign" | "dev_bypass" | "signwell" | null;
}

const dash = (v: string | null | undefined) => (v && v.trim() ? v : "—");

// Records signed before the SignWell migration (2026-09-21) genuinely went
// through Yousign — reflect the real per-record provider rather than a
// hardcoded name, so old Yousign-signed Mandates keep saying Yousign and
// everything signed since correctly says SignWell. dev_bypass has no real
// provider, so it gets a neutral phrase instead of naming a tool the
// client never actually interacted with.
function signingProviderLabel(via: IncorpRow["mandate_signed_via"]): string {
  if (via === "signwell") return "SignWell";
  if (via === "yousign") return "Yousign";
  return "JurisWoo's electronic signature process";
}

// Same canonical role keys as create-yousign-request/index.ts and
// src/shared/lib/companyIncorporation.ts's MANDATE_ROLE_KEYS.
const MANDATE_ROLE_ORDER = [
  "founder_partner",
  "president",
  "manager",
  "legal_representative",
  "sole_trader",
  "other",
] as const;
type MandateRoleKey = (typeof MANDATE_ROLE_ORDER)[number];

// English labels only — this function only ever produces the English
// translation (the French signed original is downloaded straight from
// storage, unchanged, via the existing signed-URL flow).
const ROLE_LABELS: Record<MandateRoleKey, string> = {
  founder_partner: "Partner / Founder",
  president: "President",
  manager: "Manager",
  legal_representative: "Legal representative",
  sole_trader: "Sole trader",
  other: "Other",
};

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

async function buildEnglishTranslationPdf(row: IncorpRow): Promise<Uint8Array> {
  const a = row.answers ?? {};

  const PAGE_W = 595.28;
  const PAGE_H = 841.89;
  const ML = 50;
  const MR = 50;
  const BOTTOM = 70;
  const contentWidth = PAGE_W - ML - MR;
  const ink = rgb(0.06, 0.1, 0.18);
  const muted = rgb(0.29, 0.33, 0.41);
  const warn = rgb(0.55, 0.24, 0.02);

  const pdfDoc = await PDFDocument.create();
  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const italic = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);

  let page: PDFPage = pdfDoc.addPage([PAGE_W, PAGE_H]);
  let y = 780;

  function ensureSpace(need: number) {
    if (y - need < BOTTOM) {
      page = pdfDoc.addPage([PAGE_W, PAGE_H]);
      y = 780;
    }
  }

  function heading(text: string) {
    ensureSpace(28);
    page.drawText(text, { x: ML, y, size: 12, font: bold, color: ink });
    y -= 20;
  }

  function labelValue(label: string, value: string) {
    const valueX = ML + 210;
    const lines = wrapLine(value, regular, 10, PAGE_W - MR - valueX);
    ensureSpace(15 * Math.max(lines.length, 1));
    page.drawText(`${label} :`, { x: ML, y, size: 10, font: bold, color: muted });
    (lines.length ? lines : [""]).forEach((line, i) => {
      if (i > 0) ensureSpace(15);
      page.drawText(line, { x: valueX, y, size: 10, font: regular, color: ink });
      y -= 15;
    });
  }

  function paragraph(text: string, size = 10.5, lineHeight = 15, font: PDFFont = regular, color = ink) {
    const lines = wrapLine(text, font, size, contentWidth);
    for (const line of lines) {
      ensureSpace(lineHeight);
      page.drawText(line, { x: ML, y, size, font, color });
      y -= lineHeight;
    }
  }

  function bulletList(items: string[], size = 10.5, lineHeight = 15) {
    const indent = 14;
    for (const item of items) {
      const lines = wrapLine(item, regular, size, contentWidth - indent);
      lines.forEach((line, i) => {
        ensureSpace(lineHeight);
        if (i === 0) page.drawText("•", { x: ML, y, size, font: regular, color: ink });
        page.drawText(line, { x: ML + indent, y, size, font: regular, color: ink });
        y -= lineHeight;
      });
    }
  }

  function checkboxList(items: { label: string; checked: boolean }[], size = 10.5, lineHeight = 16) {
    const indent = 22;
    for (const item of items) {
      const lines = wrapLine(item.label, regular, size, contentWidth - indent);
      lines.forEach((line, i) => {
        ensureSpace(lineHeight);
        if (i === 0) page.drawText(item.checked ? "[x]" : "[ ]", { x: ML, y, size, font: bold, color: ink });
        page.drawText(line, { x: ML + indent, y, size, font: regular, color: ink });
        y -= lineHeight;
      });
    }
  }

  function spacer(h: number) {
    y -= h;
  }

  // ── Title + prominent translation disclaimer ──
  page.drawText("FORMALITIES MANDATE", { x: ML, y, size: 18, font: bold, color: ink });
  y -= 22;
  page.drawText("Incorporation and registration of a company in France", { x: ML, y, size: 11, font: regular, color: muted });
  y -= 24;

  ensureSpace(50);
  const noticeTop = y;
  paragraph(
    "INFORMATIONAL TRANSLATION — NOT THE BINDING DOCUMENT",
    10,
    14,
    bold,
    warn,
  );
  paragraph(
    "This is an English translation of the signed Mandate, provided for convenience only. The original " +
      `French version, signed electronically via ${signingProviderLabel(row.mandate_signed_via)}, is the ` +
      "sole legally binding document.",
    9.5,
    13,
    italic,
    warn,
  );
  page.drawRectangle({
    x: ML - 8,
    y: y - 4,
    width: contentWidth + 16,
    height: noticeTop - y + 12,
    borderColor: warn,
    borderWidth: 1,
  });
  spacer(16);

  // ── Resolve dynamic fields (same source data as the signed French PDF) ──
  const personName = a["director"] || row.mandate_signer_name || "—";
  const birthDateRaw = a["birthDate"];
  const birthDateFormatted = birthDateRaw ? new Date(birthDateRaw).toLocaleDateString("en-GB") : "";
  const birthPlace = a["birthPlace"] || "";
  const birthCombined = birthDateFormatted && birthPlace
    ? `${birthDateFormatted}, ${birthPlace}`
    : (birthDateFormatted || birthPlace || "—");
  const personAddress = a["directorAddress"] || "";
  const nationality = a["nationality"] || "";

  const rawRole = a["role"] || "";
  const isKnownRole = (MANDATE_ROLE_ORDER as readonly string[]).includes(rawRole);
  const selectedRoleKey: MandateRoleKey | "" = isKnownRole ? (rawRole as MandateRoleKey) : (rawRole ? "other" : "");
  const roleOtherText = isKnownRole ? (a["roleOther"] || "") : rawRole;

  const company = a["company"] || a["project"] || "—";
  // Legal form codes (SAS/SASU/SARL/EURL/EI/...) and official institution
  // names (Guichet unique des formalités des entreprises, RNE, RCS) stay
  // in French even in the English translation — same convention as the
  // rest of this project (legal form codes are never translated).
  const legalFormDisplay = row.legal_form === "Micro" ? "Micro-entreprise" : (row.legal_form ?? "—");
  const registeredAddress = a["address"] || "—";
  const city = a["headCity"] || "—";

  // ── Section 1 — Principal ──
  heading("1. PRINCIPAL");
  paragraph("I, the undersigned:");
  spacer(4);
  labelValue("Full name", dash(personName));
  labelValue("Date and place of birth", birthCombined);
  labelValue("Address", dash(personAddress));
  labelValue("Nationality", dash(nationality));
  spacer(8);
  paragraph("Acting in the capacity of:");
  spacer(2);
  checkboxList(
    MANDATE_ROLE_ORDER.map((key) => ({
      label: key === "other" && selectedRoleKey === "other"
        ? `${ROLE_LABELS[key]} : ${dash(roleOtherText)}`
        : ROLE_LABELS[key],
      checked: selectedRoleKey === key,
    })),
  );
  spacer(10);
  paragraph("As part of the incorporation of:");
  spacer(2);
  labelValue("Company name", dash(company));
  labelValue("Legal form", dash(legalFormDisplay));
  labelValue("Registered office address", dash(registeredAddress));
  spacer(8);
  paragraph('Hereinafter referred to as the "Principal".');

  spacer(16);

  // ── Section 2 — Agent (fixed JurisWoo text + real entity details) ──
  heading("2. AGENT");
  paragraph("I hereby grant a mandate to:");
  spacer(4);
  ensureSpace(18);
  page.drawText("JurisWoo", { x: ML, y, size: 12, font: bold, color: ink });
  y -= 17;
  paragraph("Platform supporting business formalities and legal services");
  spacer(6);
  labelValue("Legal form", "JurisWoo SAS");
  labelValue("Registered office address", "8 bis rue Abel, 75012 Paris, France");
  labelValue("Registration ID", "SIREN: 108733486");
  spacer(6);
  paragraph('Hereinafter referred to as the "Agent".');

  spacer(16);

  // ── Section 3 — Purpose of the mandate ──
  heading("3. PURPOSE OF THE MANDATE");
  paragraph(
    "Under this mandate, the Principal authorizes the Agent to carry out, in the Principal's name and on " +
      "the Principal's behalf, the steps and formalities required for the incorporation and registration of " +
      "the Principal's company in the country selected on the JurisWoo platform, notably France, Algeria or " +
      "Turkey. This mandate may notably enable the Agent to prepare, complete, " +
      "submit and follow up on the formalities required with the relevant bodies and administrations.",
  );
  spacer(12);

  // ── Section 4 — Scope of authority ──
  heading("4. SCOPE OF AUTHORITY");
  paragraph(
    "As part of the assignment entrusted to it, and within the limits of the information and documents " +
      "provided by the Principal, the Agent is authorized to:",
  );
  spacer(2);
  bulletList([
    "prepare and submit the company incorporation file;",
    "carry out the formalities required on the Guichet unique des formalités des entreprises (the French business formalities single window);",
    "transmit the information and supporting documents required for registration;",
    "carry out the necessary steps with the relevant bodies, administrations, court registries and registers where required for the formality;",
    "follow up on the progress of the file;",
    "receive requests for additional information or correction relating to the file;",
    "forward to the Principal any requests for additional information or documents;",
    "make, where necessary, the corrections or additions requested by the relevant bodies;",
    "carry out the formalities relating to the company's registration in the relevant registers, notably the Registre national des entreprises (RNE) and, where applicable, the Registre du commerce et des sociétés (RCS);",
    "carry out the formalities relating to the declaration of beneficial owners where required;",
    "ensure administrative follow-up of the formality through to completion.",
  ]);
  spacer(12);

  // ── Section 5 — Use of local partners ──
  heading("5. USE OF LOCAL PARTNERS");
  paragraph(
    "The Principal expressly authorizes JurisWoo to engage professionals, jurists, lawyers, chartered " +
      "accountants, administrative service providers or other qualified local partners, when necessary or " +
      "useful to carry out the assignment. JurisWoo may entrust to these partners, under its coordination, " +
      "all or part of the steps within their area of expertise.",
  );
  spacer(12);

  // ── Section 6 — Limits of the mandate ──
  heading("6. LIMITS OF THE MANDATE");
  for (const p of [
    "This mandate is limited to the steps necessary to carry out the incorporation and administrative " +
      "support assignment subscribed by the Principal. Unless the Principal gives separate written " +
      "authorization, this mandate does not authorize JurisWoo to commit the Principal to acts unrelated " +
      "to the assignment, to freely dispose of the Principal's assets or funds, or to sign contracts in " +
      "the Principal's name other than those strictly necessary to carry out the formalities provided for " +
      "by the assignment. The Principal remains responsible for the accuracy, truthfulness and " +
      "authenticity of the information and documents provided to JurisWoo.",
  ]) {
    paragraph(p);
    spacer(4);
  }
  spacer(8);

  // ── Section 7 — Principal's declaration ──
  heading("7. PRINCIPAL'S DECLARATION");
  paragraph("The Principal declares:");
  spacer(2);
  bulletList([
    "having provided accurate and complete information;",
    "being authorized to carry out the relevant step;",
    "having reviewed the information and documents making up the file;",
    "authorizing the Agent to use the information and documents provided only to the extent necessary to carry out the formalities covered by this mandate.",
  ]);
  spacer(12);

  // ── Section 8 — Duration of the mandate ──
  heading("8. DURATION OF THE MANDATE");
  paragraph(
    "This mandate takes effect upon its electronic signature and remains valid until the completion of " +
      "the steps covered by the assignment, unless revoked early in accordance with the applicable " +
      "provisions.",
  );

  // ── Section 9 — Signature record (historical fact, not a signable box:
  // the mandate is already signed — in French — by the time this
  // translation can be downloaded at all, so this reports that fact
  // rather than presenting anything that could look like a second,
  // independently signable copy). ──
  ensureSpace(160);
  heading("9. SIGNATURE");
  labelValue("Signed at", dash(city));
  const signedAtFormatted = row.mandate_signed_at
    ? new Date(row.mandate_signed_at).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" })
    : "—";
  labelValue("Signed on", signedAtFormatted);
  spacer(8);
  page.drawText("The Principal", { x: ML, y, size: 10.5, font: bold, color: ink });
  y -= 16;
  labelValue("Full name", dash(row.mandate_signer_name || personName));
  spacer(8);
  paragraph(
    `This mandate was signed electronically via ${signingProviderLabel(row.mandate_signed_via)} on ` +
      `${signedAtFormatted}. The signed French original is the authoritative record of that signature; ` +
      "this translation reproduces its content for information only and carries no signature of its own.",
    9.5,
    14,
    italic,
    muted,
  );

  spacer(16);
  ensureSpace(24);
  paragraph(
    "This is an informational translation. The French version is the legally binding document.",
    8.5,
    12,
    italic,
    muted,
  );

  return pdfDoc.save();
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

  let body: { requestId?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }
  const { requestId } = body;
  if (!requestId) return json({ error: "requestId is required" }, 400);

  const admin = createClient(supabaseUrl, serviceKey);

  const { data: incorp, error: incorpError } = await admin
    .from("company_incorporation_requests")
    .select("id, client_id, legal_form, answers, mandate_signature_status, mandate_signer_name, mandate_signed_at, mandate_signed_via")
    .eq("id", requestId)
    .maybeSingle<IncorpRow>();
  if (incorpError) return json({ error: incorpError.message }, 500);
  if (!incorp) return json({ error: "Incorporation request not found" }, 404);
  if (incorp.client_id !== caller.id) return json({ error: "Forbidden — not your incorporation request" }, 403);

  // Only offered once the real (French) Mandate is actually signed — this
  // translation reports on a real signature event, it doesn't invite one.
  if (incorp.mandate_signature_status !== "signed") {
    return json({ error: "The Mandate has not been signed yet — the English translation is only available afterward." }, 409);
  }

  try {
    const bytes = await buildEnglishTranslationPdf(incorp);
    return new Response(bytes, {
      status: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="mandat-juriswoo-en-translation.pdf"',
      },
    });
  } catch (err) {
    console.error(`[mandate-translation] Failed to build English translation: ${err instanceof Error ? err.stack ?? err.message : String(err)}`);
    return json({ error: "Failed to generate the English translation. Please try again." }, 500);
  }
});
