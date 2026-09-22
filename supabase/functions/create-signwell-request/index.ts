// Yousign -> SignWell migration for the "Mandat JurisWoo" step's client
// signature. Replaces create-yousign-request for NEW signings only —
// create-yousign-request/yousign-webhook are left completely untouched
// (rollback path, same no-deletion pattern as everywhere else in this
// project). See that function's header comment for the original Yousign
// integration notes; every buildMandatePdf()/MANDATE_TEXT/etc. block below
// is an exact copy of that file's PDF-generation logic (cross-function
// imports don't survive the Supabase MCP deploy bundler, same
// _shared-inlining gotcha as sendEmail.ts/generationCore.ts) — only the
// signing-request creation (the final third of this file) is new.
//
// Uses SignWell's live API host directly (unlike Yousign's original,
// permanent api-sandbox host). `test_mode` is omitted from the request
// body by default (see the flagged comments near the document-creation
// call below) — same as create-partner-mandate-request — so this produces
// real, legally valid documents, no "NOT VALID" watermark, except in local
// dev (LOCAL=true), where it's forced on.
//
// Field-placement coordinates: SignWell's Fields API measures x/y in
// pixels from the page's top-left corner (y = top edge of the field, down
// from the top) — the same top-down convention buildMandatePdf() already
// computes for Yousign's Fields API (see signatureFieldY below), so the
// only conversion needed is the units: PDF points -> SignWell pixels via
// the documented 96/72 factor. No vertical-origin flip needed, unlike a
// bottom-up PDF y-coordinate would require.
import { createClient } from "npm:@supabase/supabase-js@2";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "npm:pdf-lib@1.17.1";

const SIGNWELL_BASE = "https://www.signwell.com/api/v1";

// Kept identical to create-yousign-request's constant — both providers
// produce the exact same template/content, only the signing mechanics differ.
// Updated specimen (2026-09-21, content-only): Turkey added to the Objet
// clause, new "Recours à des partenaires locaux" section, updated Limites/
// Durée wording, real JurisWoo entity details in the Mandataire section.
// See create-yousign-request/index.ts's header comment for the full list —
// kept in sync by hand.
const MANDATE_TEMPLATE_VERSION = "mandat-v3-turkey-partners-2026-09-21";

const MANDATAIRE_LEGAL_NAME = "JurisWoo SAS";
const MANDATAIRE_ADDRESS = "8 bis rue Abel, 75012 Paris, France";
const MANDATAIRE_REGISTRY = "SIREN : 108733486";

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

// ─── Mandate templates, one per platform language (exact copy — see file header) ───
// MANDATE_TEXT keeps both fr/en entries even though this file now always
// builds 'fr' (see the flagged LOCAL/language comment near Deno.serve) —
// the 'en' entry is dead here on purpose, kept only so this stays an exact
// copy of create-yousign-request/index.ts's/mandate-translation's own
// MANDATE_TEXT, per this file's header comment on why those stay in sync.
type LangCode = "fr" | "en";

const dash = (v: string | null | undefined) => (v && v.trim() ? v : "—");

const MANDATE_ROLE_ORDER = [
  "founder_partner",
  "president",
  "manager",
  "legal_representative",
  "sole_trader",
  "other",
] as const;
type MandateRoleKey = (typeof MANDATE_ROLE_ORDER)[number];

const MANDATE_ROLE_LABELS: Record<LangCode, Record<MandateRoleKey, string>> = {
  fr: {
    founder_partner: "Associé(e) / Fondateur(trice)",
    president: "Président(e)",
    manager: "Gérant(e)",
    legal_representative: "Représentant(e) légal(e)",
    sole_trader: "Entrepreneur individuel",
    other: "Autre",
  },
  en: {
    founder_partner: "Partner / Founder",
    president: "President",
    manager: "Manager",
    legal_representative: "Legal representative",
    sole_trader: "Sole trader",
    other: "Other",
  },
};

interface MandateText {
  dateLocale: string;
  title: string;
  subtitle: string;
  s1Heading: string;
  iAmUndersigned: string;
  fullNameLabel: string;
  birthLabel: string;
  addressLabel: string;
  nationalityLabel: string;
  actingAs: string;
  asPartOf: string;
  companyNameLabel: string;
  legalFormLabel: string;
  registeredAddressLabel: string;
  principalDesignation: string;
  s2Heading: string;
  iGrantMandateTo: string;
  jurisWooTagline: string;
  mandataireLegalFormLabel: string;
  mandataireAddressLabel: string;
  mandataireRegistryLabel: string;
  agentDesignation: string;
  s3Heading: string;
  s3Body: string;
  s4Heading: string;
  s4Intro: string;
  s4Bullets: string[];
  partnersHeading: string;
  partnersBody: string;
  s5Heading: string;
  s5Paragraphs: string[];
  s6Heading: string;
  s6Intro: string;
  s6Bullets: string[];
  s7Heading: string;
  s7Body: string;
  s8Heading: string;
  signedAtLabel: string;
  dateLabel: string;
  principalAgainLabel: string;
  signatureLabel: string;
  footer: string;
}

const MANDATE_TEXT: Record<LangCode, MandateText> = {
  fr: {
    dateLocale: "fr-FR",
    title: "MANDAT DE FORMALITÉS",
    subtitle: "Création et immatriculation d'une entreprise en France",
    s1Heading: "1. MANDANT",
    iAmUndersigned: "Je soussigné(e) :",
    fullNameLabel: "Nom et prénom",
    birthLabel: "Date et lieu de naissance",
    addressLabel: "Adresse",
    nationalityLabel: "Nationalité",
    actingAs: "Agissant en qualité de :",
    asPartOf: "Dans le cadre de la constitution de :",
    companyNameLabel: "Dénomination / Nom de l'entreprise",
    legalFormLabel: "Forme juridique",
    registeredAddressLabel: "Adresse du siège social",
    principalDesignation: "Ci-après dénommé(e) « le Mandant ».",
    s2Heading: "2. MANDATAIRE",
    iGrantMandateTo: "Je donne mandat à :",
    jurisWooTagline: "Plateforme d'accompagnement aux formalités et services juridiques",
    mandataireLegalFormLabel: "Forme juridique",
    mandataireAddressLabel: "Adresse du siège",
    mandataireRegistryLabel: "Identifiant / Registre",
    agentDesignation: "Ci-après dénommée « le Mandataire ».",
    s3Heading: "3. OBJET DU MANDAT",
    s3Body:
      "Par le présent mandat, le Mandant autorise le Mandataire à effectuer, en son nom et pour son compte, " +
      "les démarches et formalités nécessaires à la création et à l'immatriculation de son entreprise dans le " +
      "pays sélectionné sur la plateforme JurisWoo, notamment en France, en Algérie ou en Turquie. " +
      "Le présent mandat peut notamment permettre au Mandataire de préparer, compléter, transmettre et suivre " +
      "les formalités nécessaires auprès des organismes et administrations compétents.",
    s4Heading: "4. ÉTENDUE DES POUVOIRS",
    s4Intro:
      "Dans le cadre de la mission confiée, le Mandataire est autorisé, dans la limite des informations et " +
      "documents communiqués par le Mandant, à :",
    s4Bullets: [
      "préparer et transmettre le dossier de création de l'entreprise ;",
      "effectuer les formalités nécessaires sur le Guichet unique des formalités des entreprises ;",
      "transmettre les informations et pièces justificatives nécessaires à l'immatriculation ;",
      "effectuer les démarches auprès des organismes, administrations, greffes et registres compétents lorsque cela est nécessaire à la formalité ;",
      "suivre l'avancement du dossier ;",
      "recevoir les demandes de complément ou de correction relatives au dossier ;",
      "transmettre au Mandant les demandes d'informations ou de pièces complémentaires ;",
      "effectuer, lorsque cela est nécessaire, les corrections ou compléments demandés par les organismes compétents ;",
      "accomplir les formalités relatives à l'inscription de l'entreprise aux registres concernés, notamment au Registre national des entreprises (RNE) et, lorsque cela est applicable, au Registre du commerce et des sociétés (RCS) ;",
      "accomplir les formalités relatives à la déclaration des bénéficiaires effectifs lorsque celles-ci sont nécessaires ;",
      "assurer le suivi administratif de la formalité jusqu'à son aboutissement.",
    ],
    partnersHeading: "5. RECOURS À DES PARTENAIRES LOCAUX",
    partnersBody:
      "Le Mandant autorise expressément JurisWoo à recourir à des professionnels, juristes, avocats, " +
      "experts-comptables, prestataires administratifs ou autres partenaires locaux qualifiés, lorsque cela " +
      "est nécessaire ou utile à l'accomplissement de la mission. JurisWoo pourra confier à ces partenaires, " +
      "sous sa coordination, tout ou partie des démarches relevant de leur compétence.",
    s5Heading: "6. LIMITES DU MANDAT",
    s5Paragraphs: [
      "Le présent mandat est limité aux démarches nécessaires à la réalisation de la mission de création et " +
        "d'accompagnement administratif souscrite par le Mandant. Sauf autorisation écrite distincte du " +
        "Mandant, ce mandat n'autorise pas JurisWoo à engager le Mandant dans des actes étrangers à la " +
        "mission, à disposer librement de ses biens ou de ses fonds, ni à signer en son nom des contrats " +
        "autres que ceux strictement nécessaires à l'accomplissement des formalités prévues par la mission. " +
        "Le Mandant demeure responsable de l'exactitude, de la sincérité et de l'authenticité des informations " +
        "et documents communiqués à JurisWoo.",
    ],
    s6Heading: "7. DÉCLARATION DU MANDANT",
    s6Intro: "Le Mandant déclare :",
    s6Bullets: [
      "avoir fourni des informations exactes et complètes ;",
      "être habilité à effectuer la démarche concernée ;",
      "avoir pris connaissance des informations et documents constituant son dossier ;",
      "autoriser le Mandataire à utiliser les informations et pièces communiquées dans la seule mesure nécessaire à l'accomplissement des formalités faisant l'objet du présent mandat.",
    ],
    s7Heading: "8. DURÉE DU MANDAT",
    s7Body:
      "Le présent mandat prend effet à compter de sa signature électronique et demeure valable jusqu'à " +
      "l'accomplissement des démarches couvertes par la mission, sauf révocation anticipée conformément aux " +
      "dispositions applicables.",
    s8Heading: "9. SIGNATURE",
    signedAtLabel: "Fait à",
    dateLabel: "Le",
    principalAgainLabel: "Le Mandant",
    signatureLabel: "Signature :",
    footer: "Mandat établi électroniquement par l'intermédiaire de JurisWoo.",
  },
  en: {
    dateLocale: "en-GB",
    title: "FORMALITIES MANDATE",
    subtitle: "Incorporation and registration of a company in France",
    s1Heading: "1. PRINCIPAL",
    iAmUndersigned: "I, the undersigned:",
    fullNameLabel: "Full name",
    birthLabel: "Date and place of birth",
    addressLabel: "Address",
    nationalityLabel: "Nationality",
    actingAs: "Acting in the capacity of:",
    asPartOf: "As part of the incorporation of:",
    companyNameLabel: "Company name",
    legalFormLabel: "Legal form",
    registeredAddressLabel: "Registered office address",
    principalDesignation: 'Hereinafter referred to as the "Principal".',
    s2Heading: "2. AGENT",
    iGrantMandateTo: "I hereby grant a mandate to:",
    jurisWooTagline: "Platform supporting business formalities and legal services",
    mandataireLegalFormLabel: "Legal form",
    mandataireAddressLabel: "Registered office address",
    mandataireRegistryLabel: "Registration ID",
    agentDesignation: 'Hereinafter referred to as the "Agent".',
    s3Heading: "3. PURPOSE OF THE MANDATE",
    s3Body:
      "Under this mandate, the Principal authorizes the Agent to carry out, in the Principal's name and on the " +
      "Principal's behalf, the steps and formalities required for the incorporation and registration of the " +
      "Principal's company in the country selected on the JurisWoo platform, notably France, Algeria or " +
      "Turkey. This mandate may notably enable the Agent to prepare, complete, submit " +
      "and follow up on the formalities required with the relevant bodies and administrations.",
    s4Heading: "4. SCOPE OF AUTHORITY",
    s4Intro:
      "As part of the assignment entrusted to it, and within the limits of the information and documents " +
      "provided by the Principal, the Agent is authorized to:",
    s4Bullets: [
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
    ],
    partnersHeading: "5. USE OF LOCAL PARTNERS",
    partnersBody:
      "The Principal expressly authorizes JurisWoo to engage professionals, jurists, lawyers, chartered " +
      "accountants, administrative service providers or other qualified local partners, when necessary or " +
      "useful to carry out the assignment. JurisWoo may entrust to these partners, under its coordination, " +
      "all or part of the steps within their area of expertise.",
    s5Heading: "6. LIMITS OF THE MANDATE",
    s5Paragraphs: [
      "This mandate is limited to the steps necessary to carry out the incorporation and administrative " +
        "support assignment subscribed by the Principal. Unless the Principal gives separate written " +
        "authorization, this mandate does not authorize JurisWoo to commit the Principal to acts unrelated " +
        "to the assignment, to freely dispose of the Principal's assets or funds, or to sign contracts in " +
        "the Principal's name other than those strictly necessary to carry out the formalities provided for " +
        "by the assignment. The Principal remains responsible for the accuracy, truthfulness and " +
        "authenticity of the information and documents provided to JurisWoo.",
    ],
    s6Heading: "7. PRINCIPAL'S DECLARATION",
    s6Intro: "The Principal declares:",
    s6Bullets: [
      "having provided accurate and complete information;",
      "being authorized to carry out the relevant step;",
      "having reviewed the information and documents making up the file;",
      "authorizing the Agent to use the information and documents provided only to the extent necessary to carry out the formalities covered by this mandate.",
    ],
    s7Heading: "8. DURATION OF THE MANDATE",
    s7Body:
      "This mandate takes effect upon its electronic signature and remains valid until the completion of " +
      "the steps covered by the assignment, unless revoked early in accordance with the applicable " +
      "provisions.",
    s8Heading: "9. SIGNATURE",
    signedAtLabel: "Signed at",
    dateLabel: "Date",
    principalAgainLabel: "The Principal",
    signatureLabel: "Signature:",
    footer: "Mandate established electronically through JurisWoo.",
  },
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

interface MandatePdfResult {
  bytes: Uint8Array;
  signaturePage: number;
  signatureFieldY: number;
  signatureFieldHeight: number;
  signatureFieldWidth: number;
}

async function buildMandatePdf(row: IncorpRow, clientName: string, lang: LangCode): Promise<MandatePdfResult> {
  const t = MANDATE_TEXT[lang];
  const roleLabels = MANDATE_ROLE_LABELS[lang];
  const a = row.answers ?? {};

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

  // ── Title ──
  page.drawText(t.title, { x: ML, y, size: 18, font: bold, color: ink });
  y -= 22;
  page.drawText(t.subtitle, { x: ML, y, size: 11, font: regular, color: muted });
  y -= 30;

  // ── Resolve dynamic fields ──
  const personName = a["director"] || clientName;
  const birthDateRaw = a["birthDate"];
  const birthDateFormatted = birthDateRaw ? new Date(birthDateRaw).toLocaleDateString(t.dateLocale) : "";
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
  const legalFormDisplay = row.legal_form === "Micro" ? "Micro-entreprise" : (row.legal_form ?? "—");
  const registeredAddress = a["address"] || "—";
  const city = a["headCity"] || "—";
  const mandateDate = new Date().toLocaleDateString(t.dateLocale);

  // ── Section 1 — Mandant ──
  heading(t.s1Heading);
  paragraph(t.iAmUndersigned);
  spacer(4);
  labelValue(t.fullNameLabel, dash(personName));
  labelValue(t.birthLabel, birthCombined);
  labelValue(t.addressLabel, dash(personAddress));
  labelValue(t.nationalityLabel, dash(nationality));
  spacer(8);
  paragraph(t.actingAs);
  spacer(2);
  checkboxList(
    MANDATE_ROLE_ORDER.map((key) => ({
      label: key === "other" && selectedRoleKey === "other"
        ? `${roleLabels[key]} : ${dash(roleOtherText)}`
        : roleLabels[key],
      checked: selectedRoleKey === key,
    })),
  );
  spacer(10);
  paragraph(t.asPartOf);
  spacer(2);
  labelValue(t.companyNameLabel, dash(company));
  labelValue(t.legalFormLabel, dash(legalFormDisplay));
  labelValue(t.registeredAddressLabel, dash(registeredAddress));
  spacer(8);
  paragraph(t.principalDesignation);

  spacer(16);

  // ── Section 2 — Mandataire (fixed JurisWoo text + real entity details) ──
  heading(t.s2Heading);
  paragraph(t.iGrantMandateTo);
  spacer(4);
  ensureSpace(18);
  page.drawText("JurisWoo", { x: ML, y, size: 12, font: bold, color: ink });
  y -= 17;
  paragraph(t.jurisWooTagline);
  spacer(6);
  labelValue(t.mandataireLegalFormLabel, MANDATAIRE_LEGAL_NAME);
  labelValue(t.mandataireAddressLabel, MANDATAIRE_ADDRESS);
  labelValue(t.mandataireRegistryLabel, MANDATAIRE_REGISTRY);
  spacer(6);
  paragraph(t.agentDesignation);

  spacer(16);

  // ── Section 3 — Objet du mandat ──
  heading(t.s3Heading);
  paragraph(t.s3Body);
  spacer(12);

  // ── Section 4 — Étendue des pouvoirs ──
  heading(t.s4Heading);
  paragraph(t.s4Intro);
  spacer(2);
  bulletList(t.s4Bullets);
  spacer(12);

  // ── Section 5 — Recours à des partenaires locaux ──
  heading(t.partnersHeading);
  paragraph(t.partnersBody);
  spacer(12);

  // ── Section 6 — Limites du mandat ──
  heading(t.s5Heading);
  for (const p of t.s5Paragraphs) {
    paragraph(p);
    spacer(4);
  }
  spacer(8);

  // ── Section 7 — Déclaration du mandant ──
  heading(t.s6Heading);
  paragraph(t.s6Intro);
  spacer(2);
  bulletList(t.s6Bullets);
  spacer(12);

  // ── Section 8 — Durée du mandat ──
  heading(t.s7Heading);
  paragraph(t.s7Body);

  // ── Section 9 — Signature ──
  ensureSpace(230);
  const signaturePage = pageNumber;
  heading(t.s8Heading);
  labelValue(t.signedAtLabel, dash(city));
  labelValue(t.dateLabel, mandateDate);
  spacer(8);
  page.drawText(t.principalAgainLabel, { x: ML, y, size: 10.5, font: bold, color: ink });
  y -= 16;
  labelValue(t.fullNameLabel, dash(personName));
  spacer(12);

  const sigLabelY = y;
  page.drawText(t.signatureLabel, { x: ML, y, size: 10, font: bold, color: muted });
  const boxTop = sigLabelY - 8;
  const boxHeight = 80;
  const boxWidth = 220;
  const boxBottom = boxTop - boxHeight;
  y = boxBottom - 18;
  page.drawText(t.footer, { x: ML, y, size: 8.5, font: regular, color: muted });

  const bytes = await pdfDoc.save();
  return {
    bytes,
    signaturePage,
    signatureFieldY: PAGE_H - boxTop, // top-down y — matches both Yousign's and SignWell's Fields API convention
    signatureFieldHeight: boxHeight,
    signatureFieldWidth: boxWidth,
  };
}

// ─── SignWell-specific: request creation ───────────────────────────────────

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

// Same clean-error contract as create-yousign-request's failStep —
// SignWell's raw error JSON never reaches the client.
const SIGNING_UNAVAILABLE_MESSAGE = "We couldn't start the signing process. Please try again or contact support.";

async function failStep(step: string, res: Response): Promise<Response> {
  const detail = await res.text().catch(() => "<no body>");
  console.error(`[create-signwell-request] SignWell error at step "${step}" (status ${res.status}): ${detail}`);
  return json({ error: SIGNING_UNAVAILABLE_MESSAGE }, 502);
}

// PDF points -> SignWell pixels (SignWell's Fields API uses pixels; pdf-lib
// works in points at 72/inch). buildMandatePdf's signatureFieldY/Width/Height
// are already top-down (see its own comment), matching SignWell's "y is the
// top edge, measured from the top of the page" convention directly — only
// the unit conversion below is needed, no vertical flip.
const PT_TO_PX = 96 / 72;
const SIGNATURE_FIELD_X_PT = 50; // matches ML in buildMandatePdf

// ⚠️ FLAGGED, NOT A SILENT DECISION.
// test_mode was previously forced to TEST MODE by default here (via a
// SIGNWELL_TEST_MODE env toggle, opt-in to real documents) as a temporary
// workaround for a 401 "you need to verify your email" error that real
// (non-test) document creation triggered on an unverified SignWell
// account. That made every "signed" Client Mandate a SignWell test
// document — showing a "NOT VALID" watermark — which is backwards for a
// real client-facing signature. Reverted: `test_mode` is omitted from the
// request body by default now, same as create-partner-mandate-request (the
// Admin<->Partner Mandate, which was never test-mode and has no
// watermark). If the account-verification 401 resurfaces, that's a
// SignWell account issue to resolve on their side — not something to
// paper over with test_mode again.
//
// LOCAL override (2026-09-22): local dev and production/Vercel preview all
// talk to the same single cloud Supabase project — there's no separate
// local backend to isolate test_mode automatically, and an edge function
// secret would apply project-wide (i.e. to production too), which is
// exactly what must NOT happen. So the frontend forwards whether
// import.meta.env.LOCAL is set (see vite.config.ts's envPrefix and
// signwellMandate.ts) as `local` in the request body; when true, force
// test_mode: true so local dev never creates a real, chargeable,
// legally-binding document. LOCAL is only ever set in .env.local, which
// isn't deployed to Vercel, so this is a no-op in preview/production.
// Trust note: `local` is a client-supplied flag with no independent
// server-side verification — the worst case of it being forced/spoofed is
// an extra unwanted TEST-mode document, never a bypass of a real one, so
// this is acceptable for a dev-convenience toggle.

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

  let body: { requestId?: string; local?: boolean };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }
  const { requestId } = body;
  if (!requestId) return json({ error: "requestId is required" }, 400);
  // Client Mandate is a legal document — always generated in French,
  // completely decoupled from the caller's platform UI language. This used
  // to follow a client-supplied `lang` (sourced from i18n.language), which
  // meant a client using the English UI got an English document signed as
  // the authoritative original — contradicting the specimen and the
  // post-sign disclaimer, which both assume French is always the binding
  // version. English stays available separately via mandate-translation,
  // gated only on the mandate being signed, never on platform language.
  const lang: LangCode = "fr";
  // See the flagged LOCAL comment below (near PT_TO_PX/test_mode).
  const forceTestMode = body.local === true;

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

  // Kept for parity with create-yousign-request's splitName use, even
  // though SignWell's recipients only take a single `name` field.
  splitName(profile.name);

  try {
    const pdf = await buildMandatePdf(incorp, profile.name, lang);
    const fileBase64 = uint8ToBase64(pdf.bytes);

    const recipientId = "1";
    const signwellX = Math.round(SIGNATURE_FIELD_X_PT * PT_TO_PX);
    const signwellY = Math.round(pdf.signatureFieldY * PT_TO_PX);
    const signwellWidth = Math.round(pdf.signatureFieldWidth * PT_TO_PX);
    const signwellHeight = Math.round(pdf.signatureFieldHeight * PT_TO_PX);

    // Single POST creates the document, uploads the file, places the
    // signer + signature field, and (via embedded_signing: true) returns
    // the embeddable signing URL directly in the response — no separate
    // activate/upload steps like Yousign's multi-request flow.
    const createRes = await signwellFetch("/documents", apiKey, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: `Mandat JurisWoo — ${incorp.answers["company"] || incorp.id}`,
        embedded_signing: true,
        // Real by default (field omitted) — see the flagged LOCAL comment
        // above for why forceTestMode is the one exception.
        ...(forceTestMode ? { test_mode: true } : {}),
        files: [{ name: "mandat-juriswoo.pdf", file_base64: fileBase64 }],
        recipients: [
          {
            id: recipientId,
            name: profile.name,
            email: profile.email,
            // Embedded flow only — no separate email notification with a
            // signing link, same intent as Yousign's delivery_mode: "none".
            send_email: false,
          },
        ],
        fields: [
          [
            {
              x: signwellX,
              y: signwellY,
              page: pdf.signaturePage,
              recipient_id: recipientId,
              type: "signature",
              required: true,
              width: signwellWidth,
              height: signwellHeight,
            },
          ],
        ],
      }),
    });
    if (!createRes.ok) return failStep("create document", createRes);
    const created = await createRes.json();
    const documentId: string | undefined = created?.id;
    const embeddedSigningUrl: string | undefined = created?.recipients?.[0]?.embedded_signing_url;
    if (!documentId || !embeddedSigningUrl) {
      console.error(`[create-signwell-request] SignWell document creation succeeded but returned no id/embedded_signing_url: ${JSON.stringify(created)}`);
      return json({ error: SIGNING_UNAVAILABLE_MESSAGE }, 502);
    }

    const { error: updateError } = await admin
      .from("company_incorporation_requests")
      .update({
        mandate_signature_status: "pending",
        mandate_signature_request_id: documentId,
        mandate_signer_id: recipientId,
        // Audit-trail completeness, same as create-yousign-request: snapshot
        // signer identity and template version at request-creation time.
        mandate_signer_name: profile.name,
        mandate_signer_email: profile.email,
        mandate_template_version: MANDATE_TEMPLATE_VERSION,
        updated_at: new Date().toISOString(),
      })
      .eq("id", incorp.id);
    if (updateError) return json({ error: updateError.message }, 500);

    return json({ signingUrl: embeddedSigningUrl });
  } catch (err) {
    console.error(`[create-signwell-request] Unexpected error calling SignWell: ${err instanceof Error ? err.stack ?? err.message : String(err)}`);
    return json({ error: SIGNING_UNAVAILABLE_MESSAGE }, 500);
  }
});
