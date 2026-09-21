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
//
// Real Mandate template build (2026-09-10): replaces the old short
// generic paragraph with the client-confirmed reference document
// (Mandat_de_formalités_de_création_d_entreprise.pdf) — 8 numbered
// sections (Mandant/Mandataire/Objet/Étendue des pouvoirs/Limites/
// Déclaration/Durée/Signature), sections 3-7 transcribed verbatim,
// sections 1-2/8 built from the client's pasted reference text. Purely
// deterministic template substitution — no AI/OpenAI call, same
// "AI generates legal content, deterministic code inserts factual
// fields" split used for document generation, just with no AI half
// needed here since the legal text itself is fixed. Personal fields
// (name/role/DOB/place of birth/nationality/address) come from the new
// `answers` keys the wizard now collects (see MandatePersonFields in
// CompanyIncorporationWizard.tsx); company name/legal form/registered
// office reuse the existing `answers['company'|'project']`/`legal_form`/
// `answers['address']` values already collected earlier in the flow.
//
// Updated specimen (2026-09-21, content-only — signing mechanism
// untouched): Turkey added to the jurisdiction coverage in the Objet
// clause; new "Recours à des partenaires locaux" section inserted after
// Étendue des pouvoirs (renumbers Limites/Déclaration/Durée/Signature
// from 5-8 to 6-9); Limites du mandat and Durée du mandat replaced with
// the client's new exact wording; the Mandataire section now fills in
// JurisWoo's real entity details (legal form, registered office, SIREN)
// instead of showing only the bare name + tagline. Mirrored in
// create-signwell-request/index.ts and mandate-translation/index.ts —
// keep all three in sync by hand (same cross-function-import gotcha).
import { createClient } from "npm:@supabase/supabase-js@2";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "npm:pdf-lib@1.17.1";

const YOUSIGN_BASE = "https://api-sandbox.yousign.app/v3";

// Bumped whenever the template's legal text/structure changes — stored on
// the incorporation row (mandate_template_version) at request-creation
// time so a signed document can always be traced back to the exact
// template version that produced it (audit-trail completeness item).
const MANDATE_TEMPLATE_VERSION = "mandat-v3-turkey-partners-2026-09-21";

// JurisWoo's real entity details (Mandataire section) — factual, never
// translated between fr/en.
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

// ─── Mandate templates, one per platform language ─────────────────────────
// Scoped to fr/en for now — see file header.
type LangCode = "fr" | "en";

function resolveLang(input: string | undefined): LangCode {
  return input === "en" ? "en" : "fr";
}

const dash = (v: string | null | undefined) => (v && v.trim() ? v : "—");

// Canonical role/capacity keys — must match MANDATE_ROLE_KEYS in
// src/shared/lib/companyIncorporation.ts exactly (single source of truth
// duplicated here since this Deno function can't import the frontend's
// TS module).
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

// Sections 3-7 transcribed verbatim (French) from the client-confirmed
// reference document (Mandat_de_formalités_de_création_d_entreprise.pdf).
// Sections 1/2/8 built from the same reference's pasted text. Numbering
// used here is the clean 1-8 sequence — not the PDF-extraction-artifact
// numbering (14/28) the source's own OCR/parsing produced.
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

  // ── Section 9 — Signature (kept together on one page: heading, two
  // label lines, principal name line, signature box and footer) ──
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
    signatureFieldY: PAGE_H - boxTop, // Yousign's Fields API measures y from the top-left
    signatureFieldHeight: boxHeight,
    signatureFieldWidth: boxWidth,
  };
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
    const pdf = await buildMandatePdf(incorp, profile.name, lang);
    const form = new FormData();
    form.append("file", new Blob([pdf.bytes], { type: "application/pdf" }), "mandat-juriswoo.pdf");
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

    // 4. Place the signature field on the page the signature block actually
    // landed on — the template is now multi-page, unlike the old
    // single-page generic paragraph, so this is no longer a fixed page: 1.
    const fieldRes = await yousignFetch(`/signature_requests/${signatureRequestId}/documents/${documentId}/fields`, apiKey, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "signature",
        signer_id: signerId,
        page: pdf.signaturePage,
        x: 50,
        // Yousign's Fields API requires integer coordinates — the PDF
        // layout math above works in fractional points.
        y: Math.round(pdf.signatureFieldY),
        width: Math.round(pdf.signatureFieldWidth),
        height: Math.round(pdf.signatureFieldHeight),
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
        // Audit-trail completeness: snapshot signer identity and template
        // version at request-creation time, rather than relying solely on
        // the opaque Yousign signer id and hoping the linked profile never
        // changes name/email later.
        mandate_signer_name: profile.name,
        mandate_signer_email: profile.email,
        mandate_template_version: MANDATE_TEMPLATE_VERSION,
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
