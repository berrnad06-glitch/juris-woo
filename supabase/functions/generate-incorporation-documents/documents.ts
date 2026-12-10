// The rest of the incorporation pack, from the client's own PDF models
// (sent 2026-12-07): liste des souscripteurs, attestation de filiation /
// declaration de non-condamnation, and the JurisWoo mandate.
//
// Each is their wording with the dotted blanks replaced by merge fields.
// Where a value is missing, a visible rule is printed instead, so an
// incomplete document reads as incomplete rather than as a finished one
// with a silent gap.
//
// The mandate here is NOT a replacement for create-signwell-request's
// buildMandatePdf(). That one is live, bilingual, and carries the
// signature-field geometry SignWell already relies on. This is the
// client's shorter French model for the France pack; which of the two the
// France flow signs is their call, so both stay.
import { bold, type RenderBlock, type RenderDocumentInput, type SignatureSlot } from "./render.ts";
import {
  FORM_LABEL,
  directorTitleOf,
  fullNameOf,
  type LegalForm,
  type StatutsInput,
} from "./statuts.ts";

const EUR = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const NUM = new Intl.NumberFormat("fr-FR");
const eur = (n: number) => EUR.format(n);
const num = (n: number) => NUM.format(n);

const RULE = "______________";
const val = (v: string | number | undefined | null): string => {
  const s = typeof v === "number" ? num(v) : (v ?? "").toString().trim();
  return bold(s || RULE);
};

const frDate = (iso: string) => (iso ? new Date(`${iso}T12:00`).toLocaleDateString("fr-FR") : "");
const today = () =>
  new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

/** The centred company block every document in the pack carries. */
export function companyHeader(i: StatutsInput): string[] {
  return [
    i.companyName || RULE,
    FORM_LABEL[i.form].replace(/^./, (c) => c.toUpperCase()),
    `Capital : ${eur(i.capital)}`,
    `Siège social : ${i.registeredAddress || RULE}`,
  ];
}

const sharesWord = (form: LegalForm) =>
  form === "SAS" || form === "SASU" ? "actions" : "parts sociales";

// --- liste des souscripteurs ------------------------------------------

export interface ListeSouscripteursOptions {
  /** Drops the `demeurant ...` line from each subscriber, for the published copy. */
  withoutPersonalAddresses?: boolean;
  /** Number of original copies, printed in the closing line. */
  copies?: number;
}

export function buildListeSouscripteurs(
  i: StatutsInput,
  options: ListeSouscripteursOptions = {},
): RenderDocumentInput {
  const anon = options.withoutPersonalAddresses ?? i.withoutPersonalAddresses ?? false;
  const word = sharesWord(i.form);
  const paidRatio = i.paidUpPercent / 100;

  const rows = i.associates.map((a) => {
    const paid = a.contribution * paidRatio;
    const outstanding = a.contribution - paid;
    const who = `${a.firstName} ${a.lastName}`.trim() || RULE;
    return [
      anon ? who : `${who}\ndemeurant ${a.address || RULE}`,
      `${num(a.contribution)} ${word}`,
      eur(a.contribution),
      eur(paid),
      eur(0),
      eur(outstanding),
    ];
  });

  const total = i.associates.reduce((s, a) => s + (a.contribution || 0), 0);
  const totalPaid = total * paidRatio;

  const table: RenderBlock = {
    tag: "table",
    table: {
      head: [
        "Souscripteurs",
        `Nombre d'${word} souscrites`,
        "Montant total des souscriptions",
        "Apports en numéraire versés",
        "Apports en nature",
        "Solde restant à libérer",
      ],
      rows,
      total: [
        "TOTAL",
        `${num(total)} ${word}`,
        eur(total),
        eur(totalPaid),
        eur(0),
        eur(total - totalPaid),
      ],
      widths: [2.6, 1.2, 1.2, 1.2, 1, 1.1],
      alignRight: [1, 2, 3, 4, 5],
    },
  };

  const blocks: RenderBlock[] = [
    table,
    {
      tag: "p",
      text:
        `Le présent état, qui constate la souscription de ${val(total)} ${word} de la société, ` +
        `réparties entre les associés comme indiqué ci-dessus, ainsi que le versement de la ` +
        `somme de ${val(eur(totalPaid))} correspondant à la libération des apports en numéraire, ` +
        `dans les proportions visées ci-dessus, est certifié exact, sincère et véritable par le ` +
        `${directorTitleOf(i)} désigné dans les statuts constitutifs de la société.`,
    },
    { tag: "spacer" },
    { tag: "p", text: `Fait à ${val(i.registeredCity)}, le ${today()}.` },
    { tag: "p", text: `En ${val(options.copies ?? i.associates.length + 2)} exemplaires.` },
  ];

  return {
    title: "LISTE DES SOUSCRIPTEURS",
    headerLines: companyHeader(i),
    blocks,
    signatures: [{ name: `${fullNameOf(i)}, ${directorTitleOf(i)}` }],
  };
}

// --- attestation de filiation / non-condamnation -----------------------

export interface FiliationInput {
  /** First name and surname of the director's father, as filed. */
  fatherName: string;
  /** First name and maiden surname of the director's mother, as filed. */
  motherMaidenName: string;
}

export function buildAttestationFiliation(
  i: StatutsInput,
  filiation: Partial<FiliationInput> = {},
): RenderDocumentInput {
  const D = directorTitleOf(i);
  const e = i.civility === "Mme" ? "e" : "";

  const blocks: RenderBlock[] = [
    {
      tag: "center",
      text: "(Souscrite en application de l'article A.123-51 du Code de commerce)",
    },
    { tag: "spacer" },
    { tag: "p", text: `Je soussigné${e},` },
    { tag: "p", text: val(fullNameOf(i)) },
    { tag: "p", text: `Né${e} le : ${val(frDate(i.directorBirthDate))}` },
    { tag: "p", text: `À : ${val(i.directorBirthPlace)}` },
    { tag: "p", text: `De nationalité : ${val(i.directorNationality)}` },
    { tag: "p", text: `Demeurant : ${val(i.directorAddress)}` },
    {
      tag: "p",
      text:
        `Agissant en qualité de ${D} de la société ${val(i.companyName)}, ` +
        `${FORM_LABEL[i.form]} au capital de ${val(eur(i.capital))}, dont le siège social est ` +
        `situé ${val(i.registeredAddress)} (société en cours d'immatriculation),`,
    },
    { tag: "spacer" },
    { tag: "p", text: "Atteste avoir la filiation suivante :" },
    { tag: "p", text: `Prénom et Nom du Père : ${val(filiation.fatherName)}` },
    {
      tag: "p",
      text: `Prénom et Nom de jeune fille de la Mère : ${val(filiation.motherMaidenName)}`,
    },
    { tag: "spacer" },
    {
      tag: "p",
      text:
        `Déclare sur l'honneur, conformément à l'article A.123-51 du Code de commerce, n'avoir ` +
        `fait l'objet d'aucune condamnation pénale, ni de sanction civile ou administrative de ` +
        `nature à m'interdire de gérer, d'administrer ou de diriger une personne morale, ou ` +
        `d'exercer une activité commerciale.`,
    },
    { tag: "spacer" },
    { tag: "p", text: `Fait à ${val(i.registeredCity)}, le ${today()}.` },
  ];

  return {
    title: "ATTESTATION DE FILIATION\nDÉCLARATION DE NON-CONDAMNATION",
    blocks,
    signatures: [{ name: `${fullNameOf(i)}, ${D}` }],
  };
}

// --- mandat JurisWoo ---------------------------------------------------

/**
 * JurisWoo's own details, as the client's model prints them. These are
 * facts about the mandataire, not dossier data, so they are constants —
 * but they are also the kind of fact that changes (an address, a share
 * capital), so they live here and nowhere else.
 */
export const MANDATAIRE = {
  name: "JurisWoo",
  form: "Société par actions simplifiée à associé unique au capital de 5 euros",
  rcs: "Immatriculée au RCS de Paris sous le numéro 108 733 486",
  sites: "(société éditrice des sites juriswoo.com et juriswoo.my)",
  representedBy: "représentée par son Président, M. Berrahma Mohammed Nadir",
  addressLines: ["8 bis Rue Abel", "75012 PARIS"],
  signatory: "Pour JurisWoo, M. Berrahma Mohammed Nadir, Président",
} as const;

export function buildMandat(i: StatutsInput): RenderDocumentInput {
  const D = directorTitleOf(i);
  const e = i.civility === "Mme" ? "e" : "";

  const blocks: RenderBlock[] = [
    { tag: "p", text: `Je soussigné${e},` },
    {
      tag: "p",
      text:
        `${val(fullNameOf(i))}, ${D} de la société ${val(i.companyName)}, ` +
        `${FORM_LABEL[i.form]} au capital de ${val(eur(i.capital))}, dont le siège social est ` +
        `situé ${val(i.registeredAddress)}, agissant au nom et pour le compte de ladite société ` +
        `et de ses associés, reconnais que la société JurisWoo agit en mon nom et pour mon ` +
        `compte dans le cadre des formalités d'immatriculation de la société ` +
        `${val(i.companyName)}.`,
    },
    { tag: "spacer" },
    { tag: "p", text: "Donne mandat à :" },
    { tag: "p", text: bold(MANDATAIRE.name) },
    { tag: "p", text: MANDATAIRE.form },
    { tag: "p", text: MANDATAIRE.rcs },
    { tag: "p", text: MANDATAIRE.sites },
    { tag: "p", text: MANDATAIRE.representedBy },
    ...MANDATAIRE.addressLines.map((line): RenderBlock => ({ tag: "p", text: line })),
    { tag: "spacer" },
    {
      tag: "p",
      text:
        `aux fins d'effectuer toutes les formalités prescrites par les dispositions législatives ` +
        `et réglementaires en vigueur auprès de l'INPI, du Greffe du Tribunal de Commerce ou de ` +
        `toute autre administration, en ce compris toute formalité d'inscription, de création, ` +
        `de modification, de radiation, de demande de confidentialité au RCS, de ` +
        `correction/complétion auprès du Registre National des Entreprises, du registre du ` +
        `Commerce et des Sociétés ou du registre des bénéficiaires effectifs, et notamment la ` +
        `déclaration de l'ensemble des associés et bénéficiaires effectifs de la société.`,
    },
    { tag: "spacer" },
    { tag: "p", text: `Fait à ${val(i.registeredCity)}, le ${today()}.` },
  ];

  const signatures: SignatureSlot[] = [
    { name: `${fullNameOf(i)}, ${D}`, note: "Le mandant" },
    { name: MANDATAIRE.signatory, note: "Le mandataire — bon pour acceptation du mandat" },
  ];

  return { title: "MANDAT", blocks, signatures };
}
