// English informational-translation download for the Admin<->Partner
// Mandate — the exact same pattern as mandate-translation/index.ts (the
// Client Mandate's equivalent): generated on demand from the *already
// signed* record, purely for display/download, never stored, never a
// second signable document. The signed French PDF at
// partner_mandates.signed_doc_path is the sole authoritative record and is
// never touched by this function.
//
// Gated on status === "signed" (BOTH JurisWoo/admin and the Partner/lawyer
// have signed — see create-partner-mandate-request's apply_signing_order
// comment for why "signed" only happens after both), same spirit as
// mandate-translation gating on mandate_signature_status === "signed".
//
// Content: reuses PARTNER_MANDATE_TEXT.en verbatim from
// create-partner-mandate-request/index.ts (kept in sync by hand, same
// cross-function-imports-don't-survive-the-deploy-bundler gotcha as every
// other edge function here) — no AI/OpenAI call, no new legal text.
// Section 4's mission clause is selected by the mandate's own mission_type,
// exactly as it was when the French original was generated.
//
// Callable by either signer: the admin (any admin account) or the specific
// lawyer this mandate belongs to — mirrors get-partner-mandate-signing-url's
// own lawyer-identity check for the lawyer side.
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

type MissionType = "document_review" | "company_incorporation";

interface LawyerInfo {
  id: string;
  name: string;
  email: string;
  jurisdictions: string[];
  bar_registration_number: string | null;
}

interface MandateRow {
  id: string;
  mission_type: MissionType;
  lawyer_id: string;
  status: "unsigned" | "admin_pending" | "partner_pending" | "signed";
  admin_signer_name: string | null;
  admin_signed_at: string | null;
  lawyer_signed_at: string | null;
  signed_via: "signwell" | null;
}

const dash = (v: string | null | undefined) => (v && v.trim() ? v : "—");

// Same reasoning as create-signwell-request's/mandate-translation's own
// signingProviderLabel — partner_mandates.signed_via only ever allows
// 'signwell' (see the partner_mandate migration's check constraint), but
// this stays defensive/explicit rather than hardcoding the name.
function signingProviderLabel(via: MandateRow["signed_via"]): string {
  return via === "signwell" ? "SignWell" : "JurisWoo's electronic signature process";
}

function lawyerQualite(lawyer: LawyerInfo): string {
  const jur = (lawyer.jurisdictions ?? []).join(", ");
  return lawyer.bar_registration_number
    ? `Registered lawyer${jur ? ` — ${jur}` : ""} — No. ${lawyer.bar_registration_number}`
    : `Registered legal professional${jur ? ` — ${jur}` : ""}`;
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

interface MissionClause {
  heading: string;
  intro: string;
  bullets: string[];
  outro?: string;
}

// English-only copy of create-partner-mandate-request's PARTNER_MANDATE_TEXT.en
// — same exact-copy convention as every other edge function in this
// project (cross-function imports don't survive the deploy bundler).
const JURISWOO_LEGAL_FORM = "JurisWoo SAS";
const JURISWOO_ADDRESS = "8 bis rue Abel, 75012 Paris, France";
const JURISWOO_REGISTRY = "SIREN : 108733486";

const PARTNER_MANDATE_TEXT_EN = {
  title: "PARTNERSHIP MANDATE",
  subtitle: "Between JurisWoo and its professional Partner",
  s1Heading: "1. PRINCIPAL",
  s1Body:
    `JurisWoo ${JURISWOO_LEGAL_FORM}, ${JURISWOO_ADDRESS}, ${JURISWOO_REGISTRY}, represented by its ` +
    'legal representative, hereinafter referred to as "JurisWoo" or "the Principal".',
  s2Heading: "2. AGENT",
  s2NameLabel: "Name / Business name",
  s2QualiteLabel: "Capacity",
  s2AddressLabel: "Address",
  s2RegistryLabel: "Registration (bar / professional order)",
  s2ContactLabel: "Contact",
  s2Designation: 'Hereinafter referred to as "the Partner" or "the Agent".',
  s3Heading: "3. PURPOSE OF THE MANDATE",
  s3Body:
    "JurisWoo mandates the Partner to carry out, within the scope of the mission entrusted to it, the " +
    "steps and services falling within its professional competence and the law applicable in the country " +
    "concerned.",
  missionClauses: {
    company_incorporation: {
      heading: "4. INCORPORATION AND FORMATION OF THE COMPANY",
      intro: "The Partner is mandated, when this mission is entrusted to it, to:",
      bullets: [
        "prepare and put together the files necessary for the incorporation of the company;",
        "carry out the administrative and registration formalities;",
        "file and transmit documents to the relevant authorities, administrations, registers and bodies;",
        "carry out the necessary steps with the relevant registers;",
        "follow up on requests and formalities;",
        "receive receipts, notifications, certificates and documents relating to the formalities;",
        "make the corrections, additions or updates requested by the administrations;",
        "inform JurisWoo of the progress of the mission and forward to it the documents obtained.",
      ],
    },
    document_review: {
      heading: "4. LEGAL REVIEW OF DOCUMENTS",
      intro: "When the mission concerns the legal review of a document, the Partner is mandated to:",
      bullets: [
        "examine the document submitted to it;",
        "verify its compliance with the law applicable in the jurisdiction concerned;",
        "identify any irregularities, omissions or necessary amendments;",
        "provide its professional observations and recommendations;",
        "propose, where this falls within its mission, the necessary amendments;",
        "confirm to JurisWoo the outcome of the review.",
      ],
      outro:
        "The review is carried out in accordance with the law applicable in the jurisdiction concerned and " +
        "within the limits of the Partner's professional competence.",
    },
  } as Record<MissionType, MissionClause>,
  s5Heading: "5. RELATIONSHIP WITH JURISWOO",
  s5Body:
    "The Partner undertakes to carry out the mission in accordance with the instructions given by " +
    "JurisWoo, to comply with the agreed deadlines, to inform JurisWoo of any difficulty or additional " +
    "request from the competent authorities, to provide the necessary documents and information, and to " +
    "preserve the confidentiality of the information and documents to which it has access.",
  s6Heading: "6. RELATIONSHIP WITH THE END CLIENT",
  s6Body:
    "When the Partner acts on behalf of a JurisWoo client, it acknowledges that its involvement forms " +
    "part of the mission coordinated by JurisWoo. Unless otherwise agreed in writing, the Partner may not " +
    "change the purpose of the mission, commit the client to any additional service, or invoice the " +
    "client directly for services not provided for under the arrangement agreed with JurisWoo.",
  s7Heading: "7. LIMITS OF THE MANDATE",
  s7Body:
    "This mandate is limited to the missions expressly entrusted to the Partner. The Partner may not " +
    "commit JurisWoo beyond the powers expressly granted to it by this mandate or by the written " +
    "instructions relating to the mission. Any additional mission or any act exceeding the defined scope " +
    "must be subject to JurisWoo's prior authorization.",
  s8Heading: "8. DURATION",
  s8Body:
    "This mandate takes effect upon its electronic signature and remains valid for the time required to " +
    "carry out the mission entrusted to it, unless revoked early or upon expiry of the mission.",
  s9Heading: "9. SIGNATURES",
  adminRoleLabel: "For JurisWoo (Principal)",
  adminQualite: "Legal representative of JurisWoo",
  partnerRoleLabel: "For the Partner (Agent)",
  nameLabel: "Name",
  qualiteLabel: "Capacity",
  dateLabel: "Date",
  signatureLabel: "Signature:",
  dateLocale: "en-GB",
};

async function buildPartnerMandateTranslationPdf(
  mandate: MandateRow,
  lawyer: LawyerInfo,
): Promise<Uint8Array> {
  const t = PARTNER_MANDATE_TEXT_EN;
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

  function spacer(h: number) {
    y -= h;
  }

  // ── Title + prominent translation disclaimer (same pattern as
  // mandate-translation's own banner) ──
  page.drawText(t.title, { x: ML, y, size: 18, font: bold, color: ink });
  y -= 22;
  page.drawText(t.subtitle, { x: ML, y, size: 11, font: regular, color: muted });
  y -= 24;

  ensureSpace(50);
  const noticeTop = y;
  paragraph("INFORMATIONAL TRANSLATION — NOT THE BINDING DOCUMENT", 10, 14, bold, warn);
  paragraph(
    "This is an English translation of the signed Partner Mandate, provided for convenience only. The " +
      `original French version, signed electronically via ${signingProviderLabel(mandate.signed_via)}, is ` +
      "the sole legally binding document.",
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

  // ── Section 1 — Principal (JurisWoo) ──
  heading(t.s1Heading);
  paragraph(t.s1Body);
  spacer(16);

  // ── Section 2 — Agent (Partner/Lawyer, dynamic) ──
  heading(t.s2Heading);
  labelValue(t.s2NameLabel, dash(lawyer.name));
  labelValue(t.s2QualiteLabel, lawyerQualite(lawyer));
  labelValue(t.s2AddressLabel, "—");
  labelValue(t.s2RegistryLabel, dash(lawyer.bar_registration_number));
  labelValue(t.s2ContactLabel, dash(lawyer.email));
  paragraph(t.s2Designation, 10.5, 15);
  spacer(16);

  // ── Section 3 — Purpose (fixed) ──
  heading(t.s3Heading);
  paragraph(t.s3Body);
  spacer(16);

  // ── Section 4 — Mission clause (dynamic: exactly the one that applied
  // to this mandate's mission_type when the French original was signed) ──
  const clause = t.missionClauses[mandate.mission_type];
  heading(clause.heading);
  paragraph(clause.intro);
  spacer(2);
  bulletList(clause.bullets);
  if (clause.outro) {
    spacer(8);
    paragraph(clause.outro);
  }
  spacer(16);

  // ── Section 5 — Relationship with JurisWoo (fixed) ──
  heading(t.s5Heading);
  paragraph(t.s5Body);
  spacer(16);

  // ── Section 6 — End client (fixed) ──
  heading(t.s6Heading);
  paragraph(t.s6Body);
  spacer(16);

  // ── Section 7 — Limits (fixed) ──
  heading(t.s7Heading);
  paragraph(t.s7Body);
  spacer(16);

  // ── Section 8 — Duration (fixed) ──
  heading(t.s8Heading);
  paragraph(t.s8Body);
  spacer(16);

  // ── Section 9 — Signature record (historical fact for BOTH signers, not
  // signable boxes — same "already signed, this only reports it" spirit as
  // mandate-translation's own Section 9) ──
  ensureSpace(220);
  heading(t.s9Heading);
  page.drawText(t.adminRoleLabel, { x: ML, y, size: 10.5, font: bold, color: ink });
  y -= 16;
  labelValue(t.nameLabel, dash(mandate.admin_signer_name));
  labelValue(
    t.dateLabel,
    mandate.admin_signed_at ? new Date(mandate.admin_signed_at).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" }) : "—",
  );
  spacer(10);
  page.drawText(t.partnerRoleLabel, { x: ML, y, size: 10.5, font: bold, color: ink });
  y -= 16;
  labelValue(t.nameLabel, dash(lawyer.name));
  labelValue(t.qualiteLabel, lawyerQualite(lawyer));
  labelValue(
    t.dateLabel,
    mandate.lawyer_signed_at ? new Date(mandate.lawyer_signed_at).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" }) : "—",
  );
  spacer(10);
  paragraph(
    `This mandate was signed electronically via ${signingProviderLabel(mandate.signed_via)}. The signed ` +
      "French original is the authoritative record of both signatures; this translation reproduces its " +
      "content for information only and carries no signature of its own.",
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

  let body: { mandateId?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }
  const { mandateId } = body;
  if (!mandateId) return json({ error: "mandateId is required" }, 400);

  const admin = createClient(supabaseUrl, serviceKey);

  const { data: mandate, error: mandateError } = await admin
    .from("partner_mandates")
    .select("id, mission_type, lawyer_id, status, admin_signer_name, admin_signed_at, lawyer_signed_at, signed_via")
    .eq("id", mandateId)
    .maybeSingle<MandateRow>();
  if (mandateError) return json({ error: mandateError.message }, 500);
  if (!mandate) return json({ error: "Mandate not found" }, 404);

  // Callable by any admin, or by the specific lawyer this mandate belongs
  // to — same identity check as get-partner-mandate-signing-url's own
  // lawyer-side lookup.
  const role = (caller.user_metadata as Record<string, unknown> | null)?.["role"];
  const isAdmin = role === "admin";
  if (!isAdmin) {
    const { data: lawyerAccount, error: lawyerAccountError } = await admin
      .from("lawyers")
      .select("id")
      .eq("auth_user_id", caller.id)
      .maybeSingle<{ id: string }>();
    if (lawyerAccountError) return json({ error: lawyerAccountError.message }, 500);
    if (!lawyerAccount || lawyerAccount.id !== mandate.lawyer_id) {
      return json({ error: "Forbidden — not your mandate" }, 403);
    }
  }

  // Only offered once the Admin<->Partner Mandate is fully signed by BOTH
  // parties — this translation reports on a real, completed signature
  // event, it doesn't invite one. Same gating principle as
  // mandate-translation requiring mandate_signature_status === "signed".
  if (mandate.status !== "signed") {
    return json({ error: "The Partner Mandate has not been fully signed yet — the English translation is only available afterward." }, 409);
  }

  const { data: lawyer, error: lawyerError } = await admin
    .from("lawyers")
    .select("id, name, email, jurisdictions, bar_registration_number")
    .eq("id", mandate.lawyer_id)
    .maybeSingle<LawyerInfo>();
  if (lawyerError) return json({ error: lawyerError.message }, 500);
  if (!lawyer) return json({ error: "Assigned lawyer not found" }, 404);

  try {
    const bytes = await buildPartnerMandateTranslationPdf(mandate, lawyer);
    return new Response(bytes, {
      status: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="mandat-partenariat-juriswoo-en-translation.pdf"',
      },
    });
  } catch (err) {
    console.error(`[get-partner-mandate-translation] Failed to build English translation: ${err instanceof Error ? err.stack ?? err.message : String(err)}`);
    return json({ error: "Failed to generate the English translation. Please try again." }, 500);
  }
});
