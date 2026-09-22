// Admin<->Partner (Lawyer) Mandate — new, separate from the Client Mandate
// (create-signwell-request/index.ts). JurisWoo (the admin acting on its
// behalf) signs first as Mandant, then the assigned lawyer signs as
// Mandataire — a genuine 2-recipient, sequential SignWell document, unlike
// the Client Mandate's single-signer flow.
//
// One template, two possible mission clauses — Section "Création et
// constitution d'entreprise" when missionType is a company incorporation
// case, or "Vérification juridique des documents" when it's a document
// review case. Never both in the same document. Everything else (Objet,
// Relations avec JurisWoo, Relation avec le client final, Limites, Durée,
// signature block) is fixed/shared text.
//
// Always generated in French (2026-09-22) — this is a legal document, same
// as the Client Mandate, and must never follow platform UI language or an
// admin's per-generation language pick (that briefly existed 2026-09-27 to
// 2026-09-22 and made it possible for the signed, authoritative document
// itself to be entirely in English with no French version ever created).
// `language` is still stored on the partner_mandates row for audit-trail
// purposes — always 'fr' now — kept as the basis for a future English-
// translation artifact mirroring the Client Mandate's mandate-translation
// function. No AI/OpenAI call: the mission clause and every other section
// is fixed legal text (human-translated, not generated), selected
// deterministically by `missionType`/`lang`. Proper nouns/legal-form codes
// stay untranslated (JurisWoo, SAS) — same convention as the Client
// Mandate's own fr/en split.
//
// PDF-generation engine reused from create-signwell-request/index.ts
// (same pdf-lib layout helpers: wrapLine/heading/labelValue/paragraph/
// bulletList) — inlined here rather than imported, same cross-function
// gotcha as every other edge function in this project.
import { createClient } from "npm:@supabase/supabase-js@2";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "npm:pdf-lib@1.17.1";

const SIGNWELL_BASE = "https://www.signwell.com/api/v1";
const PARTNER_MANDATE_TEMPLATE_VERSION = "partner-mandat-v2-bilingual-2026-09-27";

const JURISWOO_LEGAL_FORM = "JurisWoo SAS";
const JURISWOO_ADDRESS = "8 bis rue Abel, 75012 Paris, France";
const JURISWOO_REGISTRY = "SIREN : 108733486";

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
// PARTNER_MANDATE_TEXT keeps both fr/en entries even though generation is
// now always forced to 'fr' (see the flagged comment near Deno.serve) —
// the 'en' entry stays as the basis for a future English-translation
// artifact, mirroring the Client Mandate's mandate-translation function.
type LangCode = "fr" | "en";

interface LawyerInfo {
  id: string;
  name: string;
  email: string;
  jurisdictions: string[];
  bar_registration_number: string | null;
}

const dash = (v: string | null | undefined) => (v && v.trim() ? v : "—");

function lawyerQualite(lawyer: LawyerInfo, lang: LangCode): string {
  const jur = (lawyer.jurisdictions ?? []).join(", ");
  if (lang === "en") {
    return lawyer.bar_registration_number
      ? `Registered lawyer${jur ? ` — ${jur}` : ""} — No. ${lawyer.bar_registration_number}`
      : `Registered legal professional${jur ? ` — ${jur}` : ""}`;
  }
  return lawyer.bar_registration_number
    ? `Avocat inscrit${jur ? ` — ${jur}` : ""} — N° ${lawyer.bar_registration_number}`
    : `Juriste inscrit${jur ? ` — ${jur}` : ""}`;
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

interface SignatureBox {
  page: number;
  y: number; // top-down, points
  width: number;
  height: number;
}

interface PartnerMandatePdfResult {
  bytes: Uint8Array;
  adminSignature: SignatureBox;
  lawyerSignature: SignatureBox;
}

interface MissionClause {
  heading: string;
  intro: string;
  bullets: string[];
  outro?: string;
}

interface PartnerMandateText {
  title: string;
  subtitle: string;
  s1Heading: string;
  s1Body: string;
  s2Heading: string;
  s2NameLabel: string;
  s2QualiteLabel: string;
  s2AddressLabel: string;
  s2RegistryLabel: string;
  s2ContactLabel: string;
  s2Designation: string;
  s3Heading: string;
  s3Body: string;
  missionClauses: Record<MissionType, MissionClause>;
  s5Heading: string;
  s5Body: string;
  s6Heading: string;
  s6Body: string;
  s7Heading: string;
  s7Body: string;
  s8Heading: string;
  s8Body: string;
  s9Heading: string;
  adminRoleLabel: string;
  adminQualite: string;
  partnerRoleLabel: string;
  nameLabel: string;
  qualiteLabel: string;
  dateLabel: string;
  signatureLabel: string;
  dateLocale: string;
}

// Human-translated (not AI-generated) — English mirrors the French
// specimen sentence-for-sentence, same standard as the Client Mandate's
// own fr/en split. "JurisWoo"/legal-form codes ("SAS") stay untranslated,
// same convention used throughout this project's i18n work.
const PARTNER_MANDATE_TEXT: Record<LangCode, PartnerMandateText> = {
  fr: {
    title: "MANDAT DE PARTENARIAT",
    subtitle: "Entre JurisWoo et son Partenaire professionnel",
    s1Heading: "1. MANDANT",
    s1Body:
      `JurisWoo ${JURISWOO_LEGAL_FORM}, ${JURISWOO_ADDRESS}, ${JURISWOO_REGISTRY}, représentée par son ` +
      "représentant légal, ci-après dénommée « JurisWoo » ou « le Mandant ».",
    s2Heading: "2. MANDATAIRE",
    s2NameLabel: "Nom / Dénomination",
    s2QualiteLabel: "Qualité",
    s2AddressLabel: "Adresse",
    s2RegistryLabel: "Registre (barreau / ordre)",
    s2ContactLabel: "Contact",
    s2Designation: "Ci-après dénommé « le Partenaire » ou « le Mandataire ».",
    s3Heading: "3. OBJET DU MANDAT",
    s3Body:
      "JurisWoo mandate le Partenaire afin d'accomplir, dans le cadre de la mission qui lui est confiée, les " +
      "démarches et prestations relevant de ses compétences professionnelles et du droit applicable dans le " +
      "pays concerné.",
    missionClauses: {
      company_incorporation: {
        heading: "4. CRÉATION ET CONSTITUTION D'ENTREPRISE",
        intro: "Le Partenaire est mandaté, lorsque cette mission lui est confiée, afin de :",
        bullets: [
          "préparer et constituer les dossiers nécessaires à la création de l'entreprise ;",
          "accomplir les formalités administratives et d'immatriculation ;",
          "déposer et transmettre les documents auprès des autorités, administrations, registres et organismes compétents ;",
          "effectuer les démarches nécessaires auprès des registres compétents ;",
          "assurer le suivi des demandes et formalités ;",
          "recevoir les récépissés, notifications, attestations et documents relatifs aux démarches ;",
          "effectuer les corrections, compléments ou mises à jour demandés par les administrations ;",
          "informer JurisWoo de l'avancement de la mission et lui transmettre les documents obtenus.",
        ],
      },
      document_review: {
        heading: "4. VÉRIFICATION JURIDIQUE DES DOCUMENTS",
        intro: "Lorsque la mission concerne la vérification juridique d'un document, le Partenaire est mandaté afin de :",
        bullets: [
          "examiner le document qui lui est transmis ;",
          "vérifier sa conformité au regard du droit applicable dans la juridiction concernée ;",
          "identifier les éventuelles irrégularités, omissions ou modifications nécessaires ;",
          "formuler ses observations et recommandations professionnelles ;",
          "proposer, lorsque cela relève de sa mission, les modifications nécessaires ;",
          "confirmer à JurisWoo le résultat de la vérification.",
        ],
        outro:
          "La vérification est réalisée conformément au droit applicable dans la juridiction concernée et dans les " +
          "limites des compétences professionnelles du Partenaire.",
      },
    },
    s5Heading: "5. RELATIONS AVEC JURISWOO",
    s5Body:
      "Le Partenaire s'engage à réaliser la mission conformément aux instructions transmises par JurisWoo, " +
      "respecter les délais convenus, informer JurisWoo de toute difficulté ou demande complémentaire des " +
      "autorités compétentes, transmettre les documents et informations nécessaires et préserver la " +
      "confidentialité des informations et documents auxquels il a accès.",
    s6Heading: "6. RELATION AVEC LE CLIENT FINAL",
    s6Body:
      "Lorsque le Partenaire intervient pour le compte d'un client de JurisWoo, il reconnaît que son " +
      "intervention s'inscrit dans le cadre de la mission coordonnée par JurisWoo. Sauf accord contraire " +
      "écrit, le Partenaire ne pourra pas modifier l'objet de la mission, engager le client sur une " +
      "prestation supplémentaire ou lui facturer directement des prestations qui ne sont pas prévues dans " +
      "le cadre convenu avec JurisWoo.",
    s7Heading: "7. LIMITES DU MANDAT",
    s7Body:
      "Le présent mandat est limité aux missions expressément confiées au Partenaire. Le Partenaire ne peut " +
      "engager JurisWoo au-delà des pouvoirs qui lui sont expressément accordés par le présent mandat ou par " +
      "les instructions écrites relatives à la mission. Toute mission supplémentaire ou tout acte dépassant " +
      "le périmètre défini devra faire l'objet d'une autorisation préalable de JurisWoo.",
    s8Heading: "8. DURÉE",
    s8Body:
      "Le présent mandat prend effet à compter de sa signature électronique et demeure valable pendant la " +
      "durée nécessaire à l'accomplissement de la mission qui lui est confiée, sauf révocation anticipée ou " +
      "expiration de la mission.",
    s9Heading: "9. SIGNATURES",
    adminRoleLabel: "Pour JurisWoo (Mandant)",
    adminQualite: "Représentant légal de JurisWoo",
    partnerRoleLabel: "Pour le Partenaire (Mandataire)",
    nameLabel: "Nom",
    qualiteLabel: "Qualité",
    dateLabel: "Date",
    signatureLabel: "Signature :",
    dateLocale: "fr-FR",
  },
  en: {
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
    },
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
  },
};

async function buildPartnerMandatePdf(
  missionType: MissionType,
  lawyer: LawyerInfo,
  adminName: string,
  lang: LangCode,
): Promise<PartnerMandatePdfResult> {
  const t = PARTNER_MANDATE_TEXT[lang];
  const PAGE_W = 595.28;
  const PAGE_H = 841.89;
  const ML = 50;
  const MR = 50;
  const BOTTOM = 70;
  const contentWidth = PAGE_W - ML - MR;
  const ink = rgb(0.06, 0.1, 0.18);
  const muted = rgb(0.29, 0.33, 0.41);

  const pdfDoc = await PDFDocument.create();
  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let page: PDFPage = pdfDoc.addPage([PAGE_W, PAGE_H]);
  let pageNumber = 1;
  let y = 780;

  function ensureSpace(need: number) {
    if (y - need < BOTTOM) {
      page = pdfDoc.addPage([PAGE_W, PAGE_H]);
      pageNumber += 1;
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

  function paragraph(text: string, size = 10.5, lineHeight = 15) {
    const lines = wrapLine(text, regular, size, contentWidth);
    for (const line of lines) {
      ensureSpace(lineHeight);
      page.drawText(line, { x: ML, y, size, font: regular, color: ink });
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

  function signatureBlock(roleLabel: string, name: string, qualite: string): SignatureBox {
    ensureSpace(110);
    page.drawText(roleLabel, { x: ML, y, size: 10.5, font: bold, color: ink });
    y -= 16;
    labelValue(t.nameLabel, dash(name));
    labelValue(t.qualiteLabel, dash(qualite));
    labelValue(t.dateLabel, new Date().toLocaleDateString(t.dateLocale));
    spacer(8);
    const sigLabelY = y;
    page.drawText(t.signatureLabel, { x: ML, y, size: 10, font: bold, color: muted });
    const boxTop = sigLabelY - 8;
    const boxHeight = 60;
    const boxWidth = 220;
    const box: SignatureBox = {
      page: pageNumber,
      y: PAGE_H - boxTop, // top-down, matches SignWell's Fields API convention
      width: boxWidth,
      height: boxHeight,
    };
    y = boxTop - boxHeight - 18;
    return box;
  }

  // ── Title ──
  page.drawText(t.title, { x: ML, y, size: 18, font: bold, color: ink });
  y -= 22;
  page.drawText(t.subtitle, { x: ML, y, size: 11, font: regular, color: muted });
  y -= 30;

  // ── Section 1 — Mandant/Principal (JurisWoo) ──
  heading(t.s1Heading);
  paragraph(t.s1Body);
  spacer(16);

  // ── Section 2 — Mandataire/Agent (Partner/Lawyer, dynamic) ──
  heading(t.s2Heading);
  labelValue(t.s2NameLabel, dash(lawyer.name));
  labelValue(t.s2QualiteLabel, lawyerQualite(lawyer, lang));
  labelValue(t.s2AddressLabel, "—");
  labelValue(t.s2RegistryLabel, dash(lawyer.bar_registration_number));
  labelValue(t.s2ContactLabel, dash(lawyer.email));
  paragraph(t.s2Designation, 10.5, 15);
  spacer(16);

  // ── Section 3 — Objet du mandat / Purpose (fixed) ──
  heading(t.s3Heading);
  paragraph(t.s3Body);
  spacer(16);

  // ── Section 4 — Mission clause (dynamic: exactly one of the two) ──
  const clause = t.missionClauses[missionType];
  heading(clause.heading);
  paragraph(clause.intro);
  spacer(2);
  bulletList(clause.bullets);
  if (clause.outro) {
    spacer(8);
    paragraph(clause.outro);
  }
  spacer(16);

  // ── Section 5 — Relations avec JurisWoo / Relationship with JurisWoo (fixed) ──
  heading(t.s5Heading);
  paragraph(t.s5Body);
  spacer(16);

  // ── Section 6 — Relation avec le client final / End client (fixed) ──
  heading(t.s6Heading);
  paragraph(t.s6Body);
  spacer(16);

  // ── Section 7 — Limites du mandat / Limits (fixed) ──
  heading(t.s7Heading);
  paragraph(t.s7Body);
  spacer(16);

  // ── Section 8 — Durée / Duration (fixed) ──
  heading(t.s8Heading);
  paragraph(t.s8Body);
  spacer(16);

  // ── Section 9 — Signatures (JurisWoo first, then the Partner) ──
  heading(t.s9Heading);
  const adminBox = signatureBlock(t.adminRoleLabel, adminName, t.adminQualite);
  spacer(10);
  const lawyerBox = signatureBlock(t.partnerRoleLabel, lawyer.name, lawyerQualite(lawyer, lang));

  const bytes = await pdfDoc.save();
  return { bytes, adminSignature: adminBox, lawyerSignature: lawyerBox };
}

// ─── SignWell request creation ──────────────────────────────────────────────

async function signwellFetch(path: string, apiKey: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${SIGNWELL_BASE}${path}`, {
    ...init,
    headers: {
      "X-Api-Key": apiKey,
      ...(init.headers ?? {}),
    },
  });
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

const REQUEST_UNAVAILABLE_MESSAGE = "We couldn't start the partner mandate signing process. Please try again or contact support.";

async function failStep(step: string, res: Response): Promise<Response> {
  const detail = await res.text().catch(() => "<no body>");
  console.error(`[create-partner-mandate-request] SignWell error at step "${step}" (status ${res.status}): ${detail}`);
  return json({ error: REQUEST_UNAVAILABLE_MESSAGE }, 502);
}

// Same PDF-points -> SignWell-pixels conversion as create-signwell-request.
const PT_TO_PX = 96 / 72;
const SIGNATURE_FIELD_X_PT = 50;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const apiKey = Deno.env.get("SIGNWELL_API_KEY");
  if (!apiKey) return json({ error: "SignWell is not configured (missing SIGNWELL_API_KEY)" }, 500);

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
  const role = (caller.user_metadata as Record<string, unknown> | null)?.["role"];
  if (role !== "admin") return json({ error: "Forbidden — admin only" }, 403);

  let body: { missionType?: MissionType; missionId?: string; local?: boolean };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }
  const { missionType, missionId } = body;
  if (missionType !== "document_review" && missionType !== "company_incorporation") {
    return json({ error: "missionType must be 'document_review' or 'company_incorporation'" }, 400);
  }
  if (!missionId) return json({ error: "missionId is required" }, 400);
  // Legal document, same as the Client Mandate — always generated in
  // French now, never a per-generation admin choice or tied to platform
  // UI language. (2026-09-22: previously let the admin pick fr/en per
  // generation; that made it possible for the signed, authoritative
  // Partner Mandate itself to be entirely in English, with no French
  // version ever created — a real legal problem once actually signed.)
  const lang: LangCode = "fr";
  // LOCAL override — see create-signwell-request/index.ts's matching
  // comment for why this has to be forwarded by the frontend rather than
  // read from an edge function secret (this project has one shared cloud
  // Supabase backend for local dev, Vercel preview and production alike).
  // Forces test_mode: true only when the caller's local dev process has
  // LOCAL=true in .env.local — never set in Vercel/production.
  const forceTestMode = body.local === true;

  const admin = createClient(supabaseUrl, serviceKey);

  // Resolve the assigned lawyer from the mission row itself — never trust
  // a client-supplied lawyerId, same principle as every other privileged
  // action in this project.
  let lawyerId: string | null = null;
  if (missionType === "document_review") {
    const { data: doc, error: docError } = await admin
      .from("document_requests")
      .select("id, assigned_lawyer_id")
      .eq("id", missionId)
      .maybeSingle<{ id: string; assigned_lawyer_id: string | null }>();
    if (docError) return json({ error: docError.message }, 500);
    if (!doc) return json({ error: "Document not found" }, 404);
    lawyerId = doc.assigned_lawyer_id;
  } else {
    const { data: incorp, error: incorpError } = await admin
      .from("company_incorporation_requests")
      .select("id, assigned_staff_id")
      .eq("id", missionId)
      .maybeSingle<{ id: string; assigned_staff_id: string | null }>();
    if (incorpError) return json({ error: incorpError.message }, 500);
    if (!incorp) return json({ error: "Incorporation request not found" }, 404);
    lawyerId = incorp.assigned_staff_id;
  }
  if (!lawyerId) return json({ error: "This mission has no assigned lawyer yet." }, 409);

  const { data: lawyer, error: lawyerError } = await admin
    .from("lawyers")
    .select("id, name, email, jurisdictions, bar_registration_number")
    .eq("id", lawyerId)
    .maybeSingle<LawyerInfo>();
  if (lawyerError) return json({ error: lawyerError.message }, 500);
  if (!lawyer) return json({ error: "Assigned lawyer not found" }, 404);

  // Idempotency: reuse an in-flight mandate for the same mission+lawyer
  // rather than creating a duplicate SignWell document every time this is
  // called again (e.g. the admin re-opens the assignment screen).
  const missionColumn = missionType === "document_review" ? "document_id" : "incorporation_id";
  const { data: existing } = await admin
    .from("partner_mandates")
    .select("id, status, signwell_document_id, admin_recipient_id, language")
    .eq(missionColumn, missionId)
    .eq("lawyer_id", lawyerId)
    .in("status", ["admin_pending", "partner_pending"])
    .maybeSingle<{ id: string; status: string; signwell_document_id: string | null; admin_recipient_id: string | null; language: string | null }>();
  if (existing?.signwell_document_id && existing.language === lang) {
    if (existing.status === "partner_pending") {
      return json({ error: "JurisWoo has already signed this mandate — waiting on the Partner to sign." }, 409);
    }
    // Still admin_pending, same language already requested — fetch the
    // current signing URL again rather than creating a second SignWell
    // document for the same mandate. A different `lang` than what's
    // already in flight deliberately skips this reuse path below and
    // generates a fresh document in the newly-requested language instead.
    const getRes = await signwellFetch(`/documents/${existing.signwell_document_id}`, apiKey);
    if (!getRes.ok) return failStep("re-fetch existing mandate document", getRes);
    const doc = await getRes.json();
    const recipient = (doc?.recipients ?? []).find((r: { id?: string }) => r.id === existing.admin_recipient_id);
    if (recipient?.embedded_signing_url) {
      return json({ signingUrl: recipient.embedded_signing_url, mandateId: existing.id });
    }
    // Fall through to creating a fresh one if the existing document is
    // somehow no longer usable.
  }

  const adminName = (caller.user_metadata as Record<string, unknown> | null)?.["name"] as string | undefined;
  const adminDisplayName = adminName?.trim() || caller.email || "Représentant JurisWoo";
  const adminEmail = caller.email;
  if (!adminEmail) return json({ error: "Your account has no email on file — cannot sign as JurisWoo." }, 500);

  try {
    const pdf = await buildPartnerMandatePdf(missionType, lawyer, adminDisplayName, lang);
    const fileBase64 = uint8ToBase64(pdf.bytes);

    const adminRecipientId = "1";
    const lawyerRecipientId = "2";

    const toField = (recipientId: string, box: typeof pdf.adminSignature) => ({
      x: Math.round(SIGNATURE_FIELD_X_PT * PT_TO_PX),
      y: Math.round(box.y * PT_TO_PX),
      page: box.page,
      recipient_id: recipientId,
      type: "signature",
      required: true,
      width: Math.round(box.width * PT_TO_PX),
      height: Math.round(box.height * PT_TO_PX),
    });

    const createRes = await signwellFetch("/documents", apiKey, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: `Mandat de partenariat JurisWoo — ${missionType === "company_incorporation" ? "Création d'entreprise" : "Vérification juridique"}`,
        embedded_signing: true,
        // Recipient array order = signing order when apply_signing_order
        // is set — JurisWoo (admin) signs first, then the Partner.
        apply_signing_order: true,
        // Real by default (field omitted) — see the flagged LOCAL comment
        // near forceTestMode above for why this is the one exception.
        ...(forceTestMode ? { test_mode: true } : {}),
        files: [{ name: "mandat-partenariat-juriswoo.pdf", file_base64: fileBase64 }],
        recipients: [
          {
            id: adminRecipientId,
            name: adminDisplayName,
            email: adminEmail,
            // Admin signs immediately, in the same session, via the
            // embedded iframe — no separate email notification needed.
            send_email: false,
          },
          {
            id: lawyerRecipientId,
            name: lawyer.name,
            email: lawyer.email,
            // The lawyer signs later, from their own portal session —
            // they do need the notification email once it's their turn.
            send_email: true,
          },
        ],
        fields: [[toField(adminRecipientId, pdf.adminSignature), toField(lawyerRecipientId, pdf.lawyerSignature)]],
      }),
    });
    if (!createRes.ok) return failStep("create document", createRes);
    const created = await createRes.json();
    const documentId: string | undefined = created?.id;
    const adminRecipient = (created?.recipients ?? []).find((r: { id?: string }) => r.id === adminRecipientId);
    const adminSigningUrl: string | undefined = adminRecipient?.embedded_signing_url;
    if (!documentId || !adminSigningUrl) {
      console.error(`[create-partner-mandate-request] SignWell document creation succeeded but returned no id/embedded_signing_url: ${JSON.stringify(created)}`);
      return json({ error: REQUEST_UNAVAILABLE_MESSAGE }, 502);
    }

    const row = {
      mission_type: missionType,
      document_id: missionType === "document_review" ? missionId : null,
      incorporation_id: missionType === "company_incorporation" ? missionId : null,
      lawyer_id: lawyerId,
      status: "admin_pending",
      signwell_document_id: documentId,
      admin_recipient_id: adminRecipientId,
      lawyer_recipient_id: lawyerRecipientId,
      admin_signer_name: adminDisplayName,
      admin_signer_email: adminEmail,
      lawyer_signer_name: lawyer.name,
      lawyer_signer_email: lawyer.email,
      language: lang,
      template_version: PARTNER_MANDATE_TEMPLATE_VERSION,
      updated_at: new Date().toISOString(),
    };

    let mandateId: string;
    if (existing) {
      const { error: updateError } = await admin.from("partner_mandates").update(row).eq("id", existing.id);
      if (updateError) return json({ error: updateError.message }, 500);
      mandateId = existing.id;
    } else {
      const { data: inserted, error: insertError } = await admin
        .from("partner_mandates")
        .insert(row)
        .select("id")
        .single();
      if (insertError || !inserted) return json({ error: insertError?.message ?? "Failed to create partner mandate" }, 500);
      mandateId = inserted.id;
    }

    return json({ signingUrl: adminSigningUrl, mandateId });
  } catch (err) {
    console.error(`[create-partner-mandate-request] Unexpected error calling SignWell: ${err instanceof Error ? err.stack ?? err.message : String(err)}`);
    return json({ error: REQUEST_UNAVAILABLE_MESSAGE }, 500);
  }
});
