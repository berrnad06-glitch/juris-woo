// Statuts constitutifs: wizard answers -> render blocks.
//
// Two templates, because the client supplied two:
//
//  - SASU uses STATUTS_SASU, the 25-article text their lawyer wrote,
//    merged field by field. Nothing here rewords it.
//  - SAS, SARL and EURL use the 17-article text from the same file, which
//    is written as conditionals rather than as four separate documents:
//    SAS/SARL switch the share vocabulary and the Code de commerce
//    citation, single/multiple partners switch who takes the decisions.
//
// Anything a form needs but the wizard does not ask yet comes back in
// `missing` instead of being invented. A statuts with a guessed capital
// or a guessed closing date is worse than no statuts at all: it gets
// signed, filed, and rejected.
import { STATUTS_SASU, STATUTS_SASU_VERSION, type StatutsBlock } from "./statutsSasu.ts";
import {
  STATUTS_SAS,
  STATUTS_SAS_ANNEXE,
  STATUTS_SAS_VERSION,
  type SasBlock,
} from "./statutsSas.ts";
import { bold, type RenderBlock, type RenderDocumentInput, type SignatureSlot } from "./render.ts";

export type LegalForm = "SASU" | "SAS" | "EURL" | "SARL";

export const FORM_LABEL: Record<LegalForm, string> = {
  SASU: "société par actions simplifiée unipersonnelle",
  SAS: "société par actions simplifiée",
  EURL: "entreprise unipersonnelle à responsabilité limitée",
  SARL: "société à responsabilité limitée",
};

export interface Associate {
  firstName: string;
  lastName: string;
  /** Contribution in euros. One euro of nominal value = one share. */
  contribution: number;
  address: string;
  /** True for the associate who also takes the Président/Gérant role. */
  isDirector?: boolean;
  // The SAS text names every founder in full in Article 1, so these are
  // required there and unused by the shorter templates.
  nationality?: string;
  birthDate?: string; // ISO yyyy-mm-dd
  birthPlace?: string;
}

export interface StatutsInput {
  form: LegalForm;
  civility: "M" | "Mme";
  directorFirstName: string;
  directorLastName: string;
  directorBirthDate: string; // ISO yyyy-mm-dd
  directorBirthPlace: string;
  directorNationality: string;
  directorAddress: string;
  companyName: string;
  acronym?: string;
  purpose: string;
  registeredAddress: string;
  registeredCity: string;
  /** Years, capped at 99 by law. */
  durationYears: number;
  capital: number;
  /** Percentage of the capital paid up at incorporation, 100 or less. */
  paidUpPercent: number;
  depositaryBank: string;
  /** Financial-year end as written in the statuts, e.g. "31 décembre". */
  yearEnd: string;
  /** End of the first financial year, ISO yyyy-mm-dd. */
  firstYearEnd: string;
  taxRegime: "IS" | "IR";
  associates: Associate[];
  hasDomiciliationContract?: boolean;
  /** Monthly domiciliation fee in euros, printed in Annexe 1. */
  domiciliationMonthlyFee?: number;
  /**
   * Suppresses every personal address. The published copies of the statuts
   * and of the liste des souscripteurs use this, alongside the
   * JUSTIFICATIF DE CONFIDENTIALITÉ — see the client's SASU PDF pair
   * ("avec" / "sans_adresses_persos").
   */
  withoutPersonalAddresses?: boolean;
}

/** A field the template needs and the dossier has not supplied. */
export interface MissingField {
  key: keyof StatutsInput | string;
  label: string;
}

export interface BuiltStatuts {
  document: RenderDocumentInput;
  templateVersion: string;
  missing: MissingField[];
}

// --- small helpers -----------------------------------------------------

const EUR = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const NUM = new Intl.NumberFormat("fr-FR");

const eur = (n: number) => EUR.format(n);
const num = (n: number) => NUM.format(n);

const frDate = (iso: string): string =>
  iso ? new Date(`${iso}T12:00`).toLocaleDateString("fr-FR") : "";

const frLongDate = (iso: string): string =>
  iso
    ? new Date(`${iso}T12:00`).toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "";

const today = () => frLongDate(new Date().toISOString().slice(0, 10));

/** The day after the financial-year end, as the statuts phrase it. */
const YEAR_START: Record<string, string> = {
  "31 décembre": "1er janvier",
  "31 mars": "1er avril",
  "30 juin": "1er juillet",
  "30 septembre": "1er octobre",
};

const isSAS = (f: LegalForm) => f === "SAS" || f === "SASU";
const isSingle = (f: LegalForm) => f === "SASU" || f === "EURL";

/** Président / Présidente / Gérant / Gérante. */
function directorTitle(form: LegalForm, civility: "M" | "Mme"): string {
  const base = isSAS(form) ? "Président" : "Gérant";
  return civility === "Mme" ? `${base}e` : base;
}

const fullName = (i: StatutsInput) =>
  `${i.civility === "Mme" ? "Madame" : "Monsieur"} ${i.directorFirstName} ${i.directorLastName}`.trim();

/** The other documents in the pack need the same two, so re-export them. */
export const directorTitleOf = (i: StatutsInput) => directorTitle(i.form, i.civility);
export const fullNameOf = fullName;

/** "né" / "née", matching the director's civility. */
const born = (civility: "M" | "Mme") => (civility === "Mme" ? "née" : "né");

const blank = "______________";

/** A value that must appear, or a visible blank if the dossier lacks it. */
function val(v: string | number | undefined | null): string {
  const s = typeof v === "number" ? num(v) : (v ?? "").toString().trim();
  return s ? bold(s) : bold(blank);
}

// --- SASU: the client's 25-article template ----------------------------

function sasuFields(i: StatutsInput): Record<string, string> {
  const paid = (i.capital * i.paidUpPercent) / 100;
  return {
    pres: val(fullName(i)),
    nat: val(i.directorNationality),
    naiss: val(frDate(i.directorBirthDate)),
    lieu: val(i.directorBirthPlace),
    adr: i.withoutPersonalAddresses ? "" : `, demeurant ${val(i.directorAddress)}`,
    objet: val(i.purpose),
    denom: val(i.companyName),
    siege: val(i.registeredAddress),
    debut: YEAR_START[i.yearEnd] ?? "1er janvier",
    fin: i.yearEnd,
    premier: `${val(frLongDate(i.firstYearEnd))}.`,
    capital: num(i.capital),
    nb: num(i.capital),
    nominal: "1",
    deposant: val(fullName(i)),
    banque: val(i.depositaryBank),
    liber:
      i.paidUpPercent >= 100
        ? "Les actions ont été souscrites et libérées en totalité."
        : `Les actions ont été souscrites en totalité et libérées à hauteur de ${i.paidUpPercent} %, ` +
          `soit ${eur(paid)} ; le solde sera libéré dans un délai maximum de cinq (5) ans à compter ` +
          `de l'immatriculation de la Société.`,
  };
}

function mergeSasu(i: StatutsInput): RenderBlock[] {
  const fields = sasuFields(i);
  const ne = born(i.civility);
  return (STATUTS_SASU as readonly StatutsBlock[]).map(([tag, text]) => ({
    tag,
    text: text
      .replace(/\{\{(\w+)\}\}/g, (_m, key: string) => fields[key] ?? "")
      .replace(/né\(e\)/g, ne),
  }));
}

// --- SAS (multi-associate): the client's 29-article PDF model ----------

function sasFields(i: StatutsInput): Record<string, string> {
  const paid = (i.capital * i.paidUpPercent) / 100;
  return {
    denom: val(i.companyName),
    siege: val(i.registeredAddress),
    debut: YEAR_START[i.yearEnd] ?? "1er janvier",
    fin: val(i.yearEnd),
    premier: val(frLongDate(i.firstYearEnd)),
    capital: num(i.capital),
    nb: num(i.capital),
    nominal: "1",
    deposant: val(fullName(i)),
    banque: val(i.depositaryBank),
    pres: val(fullName(i)),
    nat: val(i.directorNationality),
    naiss: val(frDate(i.directorBirthDate)),
    lieu: val(i.directorBirthPlace),
    libere: val(eur(paid)),
    domiciliation: i.domiciliationMonthlyFee ? num(i.domiciliationMonthlyFee) : blank,
  };
}

/** Per-founder values for the blocks marked `repeat: "associates"`. */
function associateFields(a: Associate, index: number, capital: number): Record<string, string> {
  const pct = capital ? Math.round((a.contribution / capital) * 10000) / 100 : 0;
  return {
    "a.index": String(index + 1),
    "a.name": val(`${a.firstName} ${a.lastName}`.trim()),
    "a.nat": val(a.nationality),
    "a.naiss": val(frDate(a.birthDate ?? "")),
    "a.lieu": val(a.birthPlace),
    "a.amount": val(eur(a.contribution)),
    "a.shares": num(a.contribution),
    "a.pct": num(pct),
    "a.address": a.address ? val(a.address) : blank,
  };
}

function mergeSas(i: StatutsInput, source: readonly SasBlock[]): RenderBlock[] {
  const fields = sasFields(i);
  const ne = born(i.civility);
  const out: RenderBlock[] = [];

  const fill = (text: string, extra: Record<string, string> = {}) =>
    text
      .replace(/\{\{([\w.]+)\}\}/g, (_m, key: string) => extra[key] ?? fields[key] ?? "")
      .replace(/né\(e\)/g, ne);

  for (const block of source) {
    const [tag, text, repeat] = block as [StatutsBlock[0], string, "associates" | undefined];
    if (repeat === "associates") {
      i.associates.forEach((a, index) => {
        out.push({ tag, text: fill(text, associateFields(a, index, i.capital)) });
      });
      continue;
    }
    out.push({ tag, text: fill(text) });
  }
  return out;
}

// --- SARL / EURL: the 17-article template ------------------------------

function buildGeneric(i: StatutsInput): RenderBlock[] {
  const sas = isSAS(i.form);
  const single = isSingle(i.form);
  const shares = sas ? "actions" : "parts sociales";
  const share = sas ? "action" : "part sociale";
  const D = directorTitle(i.form, i.civility);
  const d = D.toLowerCase();
  const who = single ? "l'associé unique" : "les associés";
  const byWhom = single ? "l'associé unique" : "la collectivité des associés";
  const paid = Math.round(i.capital * i.paidUpPercent) / 100;
  const b: RenderBlock[] = [];
  const p = (text: string) => b.push({ tag: "p", text });
  const h2 = (text: string) => b.push({ tag: "h2", text });
  const li = (text: string) => b.push({ tag: "li", text });

  if (single) {
    p(
      `Le soussigné, ${val(fullName(i))}, demeurant ${
        i.withoutPersonalAddresses ? "[adresse personnelle non publiée]" : val(i.directorAddress)
      }, a établi ainsi qu'il suit les statuts de la société qu'il a décidé de constituer.`,
    );
  } else {
    p("Les soussignés :");
    for (const a of i.associates) {
      li(
        `${val(`${a.firstName} ${a.lastName}`)}, demeurant ${
          i.withoutPersonalAddresses ? "[adresse personnelle non publiée]" : val(a.address)
        }`,
      );
    }
    p(
      "ont établi ainsi qu'il suit les statuts de la société qu'ils ont décidé de constituer entre eux.",
    );
  }

  h2("Article 1 — Forme");
  p(
    `Il est institué une ${FORM_LABEL[i.form]} régie par les dispositions légales et ` +
      `réglementaires en vigueur, notamment les articles ${
        sas ? "L.227-1 et suivants" : "L.223-1 et suivants"
      } du Code de commerce, ainsi que par les présents statuts.`,
  );

  h2("Article 2 — Objet");
  p(
    `La société a pour objet, en France et à l'étranger : ${val(i.purpose)} ; et plus ` +
      `généralement toutes opérations industrielles, commerciales, financières, mobilières ou ` +
      `immobilières se rattachant directement ou indirectement à cet objet ou susceptibles d'en ` +
      `faciliter la réalisation.`,
  );

  h2("Article 3 — Dénomination");
  p(
    `La société a pour dénomination : ${val(i.companyName)}${
      i.acronym ? ` ; sigle : ${val(i.acronym)}` : ""
    }. Dans tous les actes et documents émanant de la société, la dénomination doit être ` +
      `précédée ou suivie des mots « ${
        sas ? "Société par actions simplifiée" : "Société à responsabilité limitée"
      } » ou des initiales « ${sas ? "SAS" : "SARL"} » et de l'énonciation du capital social.`,
  );

  h2("Article 4 — Siège social");
  p(
    `Le siège social est fixé au ${val(i.registeredAddress)}. Il pourra être transféré en tout ` +
      `autre lieu par décision du ${d}, sous réserve de ratification par ${who}.`,
  );

  h2("Article 5 — Durée");
  p(
    `La durée de la société est fixée à ${val(i.durationYears)} années à compter de son ` +
      `immatriculation au registre du commerce et des sociétés, sauf dissolution anticipée ou ` +
      `prorogation.`,
  );

  h2("Article 6 — Apports");
  p("Il est fait apport à la société de sommes en numéraire, soit :");
  for (const a of i.associates) {
    li(`${val(`${a.firstName} ${a.lastName}`)} : ${eur(a.contribution)}`);
  }
  p(
    `Soit un total de ${eur(i.capital)}, libéré à hauteur de ${i.paidUpPercent} %, soit ` +
      `${eur(paid)}, ainsi qu'il résulte de l'attestation du dépositaire, ${val(i.depositaryBank)}, ` +
      `auprès duquel les fonds ont été déposés au nom de la société en formation.` +
      (i.paidUpPercent < 100
        ? ` Le solde sera libéré sur appel du ${d} dans un délai maximum de cinq ans à compter de ` +
          `l'immatriculation.`
        : ""),
  );

  h2("Article 7 — Capital social");
  p(
    `Le capital social est fixé à ${eur(i.capital)}. Il est divisé en ${num(i.capital)} ${shares} ` +
      `de 1 € de valeur nominale chacune, ${
        sas ? "souscrites" : "souscrites et réparties"
      } comme suit :`,
  );
  for (const a of i.associates) {
    li(`${val(`${a.firstName} ${a.lastName}`)} : ${num(a.contribution)} ${shares}`);
  }

  h2(`Article 8 — ${sas ? "Forme et transmission des actions" : "Cession des parts sociales"}`);
  if (sas) {
    p(
      `Les actions sont nominatives et inscrites en compte au nom de leur titulaire. ` +
        (single
          ? "Les actions détenues par l'associé unique sont librement cessibles."
          : "Toute cession d'actions à un tiers non associé est soumise à l'agrément préalable de " +
            "la collectivité des associés statuant à la majorité des deux tiers des droits de vote."),
    );
  } else {
    p(
      single
        ? "Les parts sociales de l'associé unique sont librement cessibles."
        : "Les parts sociales ne peuvent être cédées à des tiers qu'avec le consentement de la " +
            "majorité des associés représentant au moins la moitié des parts sociales, dans les " +
            "conditions de l'article L.223-14 du Code de commerce. Elles sont librement cessibles " +
            "entre associés.",
    );
  }

  h2(`Article 9 — ${D}`);
  p(
    sas
      ? `La société est représentée à l'égard des tiers par un ${D}, personne physique ou morale, ` +
          `associé ou non, désigné par ${who}. Le ${D} est investi des pouvoirs les plus étendus ` +
          `pour agir en toute circonstance au nom de la société, dans la limite de l'objet social ` +
          `(art. L.227-6 du Code de commerce).`
      : `La société est gérée par un ou plusieurs gérants, personnes physiques, associés ou non, ` +
          `nommés par ${who}. Dans les rapports avec les tiers, le ${d} est investi des pouvoirs ` +
          `les plus étendus pour agir au nom de la société, dans la limite de l'objet social ` +
          `(art. L.223-18 du Code de commerce).`,
  );

  h2(`Article 10 — Décisions ${single ? "de l'associé unique" : "collectives"}`);
  p(
    single
      ? `L'associé unique exerce les pouvoirs dévolus par la loi à la collectivité des associés. ` +
          `Ses décisions sont répertoriées dans un registre.`
      : sas
        ? `Les décisions ordinaires sont prises à la majorité simple des droits de vote des associés ` +
          `présents ou représentés ; les décisions extraordinaires (modification des statuts, ` +
          `augmentation ou réduction du capital, fusion, dissolution) à la majorité des deux tiers. ` +
          `Chaque ${share} donne droit à une voix.`
        : `Les décisions sont prises dans les conditions des articles L.223-27 et suivants du Code ` +
          `de commerce. Chaque ${share} donne droit à une voix.`,
  );

  h2("Article 11 — Commissaires aux comptes");
  p(
    `La désignation d'un commissaire aux comptes est obligatoire lorsque les seuils légaux sont ` +
      `dépassés ; elle est facultative dans les autres cas.`,
  );

  h2("Article 12 — Exercice social");
  p(
    `L'exercice social commence le ${YEAR_START[i.yearEnd] ?? "1er janvier"} et se termine le ` +
      `${val(i.yearEnd)} de chaque année. Par exception, le premier exercice commencera à la date ` +
      `d'immatriculation et sera clos le ${val(frLongDate(i.firstYearEnd))}.`,
  );

  h2("Article 13 — Affectation des résultats");
  p(
    `Sur le bénéfice de l'exercice, diminué le cas échéant des pertes antérieures, il est prélevé ` +
      `5 % pour constituer la réserve légale, jusqu'à ce que celle-ci atteigne le dixième du ` +
      `capital. Le solde est affecté sur décision de ${byWhom}.`,
  );

  h2("Article 14 — Régime fiscal");
  p(
    `La société est soumise ${
      i.taxRegime === "IS" ? "à l'impôt sur les sociétés" : "à l'impôt sur le revenu"
    }${
      i.form === "EURL"
        ? i.taxRegime === "IS"
          ? ", sur option exercée par l'associé unique"
          : ", régime de droit commun de l'EURL dont l'associé unique est une personne physique"
        : i.taxRegime === "IR"
          ? ", sur option exercée dans les conditions de l'article 239 bis AB du Code général des impôts"
          : ""
    }.`,
  );

  h2(`Article 15 — Nomination ${sas ? "du premier Président" : "du premier gérant"}`);
  p(
    `Est nommé${i.civility === "Mme" ? "e" : ""} en qualité de premier ${d} de la société, pour ` +
      `une durée illimitée : ${val(fullName(i))}, ${born(i.civility)} le ` +
      `${val(frDate(i.directorBirthDate))} à ${val(i.directorBirthPlace)}, de nationalité ` +
      `${val(i.directorNationality)}, demeurant ${
        i.withoutPersonalAddresses ? "[adresse personnelle non publiée]" : val(i.directorAddress)
      }, qui déclare accepter ces fonctions et n'être frappé${
        i.civility === "Mme" ? "e" : ""
      } d'aucune mesure susceptible de lui en interdire l'exercice.`,
  );

  h2("Article 16 — Actes accomplis pour le compte de la société en formation");
  p(
    `Un état des actes accomplis pour le compte de la société en formation est annexé aux ` +
      `présents statuts. L'immatriculation emportera reprise de ces engagements par la société.`,
  );

  h2("Article 17 — Formalités");
  p(
    `Tous pouvoirs sont donnés au porteur d'un original des présentes, ainsi qu'à la société ` +
      `JurisWoo, pour accomplir les formalités de publicité, de dépôt et d'immatriculation.`,
  );

  b.push({ tag: "spacer" });
  p(
    `Fait à ${val(i.registeredCity)}, le ${today()}, en ${
      i.associates.length + 2
    } exemplaires originaux.`,
  );

  return b;
}

// --- annexe 1 ----------------------------------------------------------

function annexBlocks(i: StatutsInput): RenderBlock[] {
  const b: RenderBlock[] = [
    {
      tag: "center",
      text:
        "État des actes accomplis au nom et pour le compte de la Société en formation " +
        "avant la signature des Statuts",
    },
    { tag: "li", text: `Dépôt du capital social auprès de ${val(i.depositaryBank)}.` },
    {
      tag: "li",
      text: `Ouverture d'un compte au nom de la Société en formation auprès de ${val(
        i.depositaryBank,
      )}.`,
    },
  ];
  if (i.hasDomiciliationContract) {
    b.push({
      tag: "li",
      text: `Contrat de domiciliation pour un montant mensuel de ${blank} euros.`,
    });
  }
  b.push({
    tag: "p",
    text:
      "Autres actes : néant, sauf ceux portés à la connaissance de la Société avant son " +
      "immatriculation.",
  });
  return b;
}

// --- signatures --------------------------------------------------------

function signatureSlots(i: StatutsInput): SignatureSlot[] {
  const D = directorTitle(i.form, i.civility);
  if (isSingle(i.form)) {
    return [
      { name: `${fullName(i)}, Associé unique` },
      { name: `${fullName(i)}, ${D}`, note: `Bon pour acceptation des fonctions de ${D}` },
    ];
  }
  const slots: SignatureSlot[] = i.associates.map((a) => ({
    name: `${a.firstName} ${a.lastName}`,
    note: a.isDirector ? undefined : "Lien de signature électronique envoyé par e-mail",
  }));
  const director = i.associates.find((a) => a.isDirector);
  slots.push({
    name: director ? `${director.firstName} ${director.lastName}, ${D}` : `${fullName(i)}, ${D}`,
    note: `Bon pour acceptation des fonctions de ${D}`,
  });
  return slots;
}

// --- validation --------------------------------------------------------

const REQUIRED: { key: keyof StatutsInput; label: string }[] = [
  { key: "directorFirstName", label: "Prénom du dirigeant" },
  { key: "directorLastName", label: "Nom du dirigeant" },
  { key: "directorBirthDate", label: "Date de naissance du dirigeant" },
  { key: "directorBirthPlace", label: "Lieu de naissance du dirigeant" },
  { key: "directorNationality", label: "Nationalité du dirigeant" },
  { key: "directorAddress", label: "Adresse personnelle du dirigeant" },
  { key: "companyName", label: "Dénomination sociale" },
  { key: "purpose", label: "Objet social" },
  { key: "registeredAddress", label: "Adresse du siège social" },
  { key: "registeredCity", label: "Ville du siège social" },
  { key: "capital", label: "Capital social" },
  { key: "depositaryBank", label: "Banque dépositaire du capital" },
  { key: "yearEnd", label: "Date de clôture de l'exercice social" },
  { key: "firstYearEnd", label: "Clôture du premier exercice" },
];

function findMissing(i: StatutsInput): MissingField[] {
  const missing: MissingField[] = REQUIRED.filter(({ key }) => {
    const v = i[key];
    return v === undefined || v === null || v === "" || v === 0;
  }).map(({ key, label }) => ({ key, label }));

  if (!i.associates.length) {
    missing.push({ key: "associates", label: "Liste des associés et de leurs apports" });
  } else {
    const total = i.associates.reduce((s, a) => s + (a.contribution || 0), 0);
    if (i.capital && total !== i.capital) {
      missing.push({
        key: "associates",
        label: `Les apports (${eur(total)}) ne totalisent pas le capital (${eur(i.capital)})`,
      });
    }
  }
  if (!isSingle(i.form) && i.associates.length < 2) {
    missing.push({
      key: "associates",
      label: `Une ${i.form} exige au moins deux associés`,
    });
  }
  if (isSingle(i.form) && i.associates.length > 1) {
    missing.push({
      key: "associates",
      label: `Une ${i.form} n'admet qu'un seul associé`,
    });
  }
  return missing;
}

// --- entry point -------------------------------------------------------

export function buildStatuts(input: StatutsInput): BuiltStatuts {
  const headerLines = [
    input.companyName,
    FORM_LABEL[input.form].replace(/^./, (c) => c.toUpperCase()),
    `Capital : ${eur(input.capital)}`,
    `Siège social : ${input.registeredAddress}`,
  ];

  // SASU and SAS each have a full text from the client; SARL and EURL do
  // not yet, and fall back to the shorter 17-article version from their
  // prototype. That fallback is thinner than what a Greffe filing wants —
  // see the note in buildGeneric.
  let blocks: RenderBlock[];
  let annexBody: RenderBlock[];
  let templateVersion: string;
  if (input.form === "SASU") {
    blocks = mergeSasu(input);
    annexBody = annexBlocks(input);
    templateVersion = STATUTS_SASU_VERSION;
  } else if (input.form === "SAS") {
    blocks = mergeSas(input, STATUTS_SAS);
    annexBody = mergeSas(input, STATUTS_SAS_ANNEXE);
    templateVersion = STATUTS_SAS_VERSION;
  } else {
    blocks = buildGeneric(input);
    annexBody = annexBlocks(input);
    templateVersion = "statuts-generic-prototype-2026-12-05";
  }

  return {
    document: {
      title: "STATUTS CONSTITUTIFS",
      headerLines,
      blocks,
      signatures: signatureSlots(input),
      annex: { title: "ANNEXE 1", headerLines, blocks: annexBody },
    },
    templateVersion,
    missing: findMissing(input),
  };
}
