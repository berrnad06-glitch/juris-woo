// The France incorporation pack: which documents a dossier produces, and
// building all of them in one pass.
//
// Twelve outputs from ten documents. The statuts and the liste des
// souscripteurs are each produced twice — once with personal addresses
// and once without — because the copy published at the RCS is the one
// without, filed alongside the JUSTIFICATIF DE CONFIDENTIALITÉ. The
// client spelled this out with the pair of PDF models whose names end
// "_modele" and "_sans_adresses_persos_modele".
import { renderDocument, type RenderedDocument } from "./render.ts";
import { buildStatuts, type LegalForm, type MissingField, type StatutsInput } from "./statuts.ts";
import {
  buildAttestationFiliation,
  buildListeSouscripteurs,
  buildMandat,
  type FiliationInput,
} from "./documents.ts";
import { isGeneratableForm, statutsInputFromAnswers, type Answers } from "./fromAnswers.ts";

export type PackDocumentId =
  | "statuts"
  | "statuts-sans-adresses"
  | "liste-souscripteurs"
  | "liste-souscripteurs-sans-adresses"
  | "attestation-filiation"
  | "mandat";

export interface PackDocument {
  id: PackDocumentId;
  /** File name, without the extension. */
  fileName: string;
  /** Shown to the client in the documents list. */
  label: string;
  /** True when this copy is the one published at the RCS. */
  published: boolean;
  /** True when the client signs it. */
  signedByClient: boolean;
  bytes: Uint8Array;
  pageCount: number;
  signatureFields: RenderedDocument["signatureFields"];
}

export interface BuiltPack {
  documents: PackDocument[];
  templateVersion: string;
  /** Fields the dossier is missing. Non-empty means do not send to signing. */
  missing: MissingField[];
}

const slug = (name: string) =>
  (name || "societe")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, 48) || "societe";

/**
 * Builds every document in the pack from one dossier.
 *
 * `missing` is reported but does not stop the build: a client part-way
 * through the wizard should still be able to preview what their statuts
 * will look like, with rules where the answers are not in yet. Refusing
 * to send an incomplete pack to signature is the caller's decision, and
 * it has `missing` to make it with.
 */
export async function buildFrancePack(
  answers: Answers,
  form: LegalForm,
  filiation: Partial<FiliationInput> = {},
): Promise<BuiltPack> {
  const withAddresses = statutsInputFromAnswers(answers, form);
  const withoutAddresses: StatutsInput = { ...withAddresses, withoutPersonalAddresses: true };
  const base = slug(withAddresses.companyName);

  const statuts = buildStatuts(withAddresses);
  const statutsAnon = buildStatuts(withoutAddresses);

  const specs: {
    id: PackDocumentId;
    fileName: string;
    label: string;
    published: boolean;
    signedByClient: boolean;
    input: Parameters<typeof renderDocument>[0];
  }[] = [
    {
      id: "statuts",
      fileName: `${base}-statuts`,
      label: "Statuts constitutifs",
      published: false,
      signedByClient: true,
      input: statuts.document,
    },
    {
      id: "statuts-sans-adresses",
      fileName: `${base}-statuts-sans-adresses-personnelles`,
      label: "Statuts constitutifs (sans adresses personnelles)",
      published: true,
      signedByClient: true,
      input: statutsAnon.document,
    },
    {
      id: "liste-souscripteurs",
      fileName: `${base}-liste-des-souscripteurs`,
      label: "Liste des souscripteurs",
      published: false,
      signedByClient: true,
      input: buildListeSouscripteurs(withAddresses),
    },
    {
      id: "liste-souscripteurs-sans-adresses",
      fileName: `${base}-liste-des-souscripteurs-sans-adresses-personnelles`,
      label: "Liste des souscripteurs (sans adresses personnelles)",
      published: true,
      signedByClient: true,
      input: buildListeSouscripteurs(withoutAddresses),
    },
    {
      id: "attestation-filiation",
      fileName: `${base}-attestation-filiation-non-condamnation`,
      label: "Attestation de filiation et déclaration de non-condamnation",
      published: false,
      signedByClient: true,
      input: buildAttestationFiliation(withAddresses, filiation),
    },
    {
      id: "mandat",
      fileName: `${base}-mandat-juriswoo`,
      label: "Mandat JurisWoo",
      published: false,
      signedByClient: true,
      input: buildMandat(withAddresses),
    },
  ];

  const documents: PackDocument[] = [];
  for (const spec of specs) {
    const out = await renderDocument(spec.input);
    documents.push({
      id: spec.id,
      fileName: spec.fileName,
      label: spec.label,
      published: spec.published,
      signedByClient: spec.signedByClient,
      bytes: out.bytes,
      pageCount: out.pageCount,
      signatureFields: out.signatureFields,
    });
  }

  return { documents, templateVersion: statuts.templateVersion, missing: statuts.missing };
}

/** Why a dossier cannot be generated at all, or null when it can. */
export function packBlockedReason(form: string | null | undefined): string | null {
  if (!form) return "legal_form_not_chosen";
  if (!isGeneratableForm(form)) return "legal_form_has_no_template";
  return null;
}
