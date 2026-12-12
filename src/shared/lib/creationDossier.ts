import { supabase } from "../../lib/supabaseClient";
import { INCORPORATION_BUCKET } from "./incorporationUpload";
import type { MkFile } from "./creationMaquetteApi";

// Emplacements de stockage du parcours « Créer mon entreprise » :
//   {dossier}/{pièce}/{fichier}        pièces déposées par le client (id, dom, trad…)
//   {dossier}/jw-{document}/{fichier}  documents transmis par JurisWoo (annonce, gu, gube, kbis)
// Les dossiers numériques (0, 1, 2…) appartiennent à l'ancien parcours et sont ignorés.
export const CLIENT_PIECES = [
  "id",
  "idAssoc",
  "ts",
  "dom",
  "idHeb",
  "domHeb",
  "trad",
  "domic",
  "bail",
  "depot",
  "fonds",
  "regl",
];
export const JW_DOCS = ["annonce", "gu", "gube", "kbis"];

/** Fichiers réellement présents dans le stockage : la source de vérité, y compris après paiement. */
export async function listDossierFiles(
  requestId: string,
): Promise<{ files: Record<string, MkFile>; jwFiles: Record<string, MkFile> }> {
  const files: Record<string, MkFile> = {};
  const jwFiles: Record<string, MkFile> = {};
  const { data: top } = await supabase.storage
    .from(INCORPORATION_BUCKET)
    .list(requestId, { limit: 100 });
  const folders = (top ?? []).filter((e) => !e.id).map((e) => e.name);
  await Promise.all(
    folders.map(async (folder) => {
      const isJw = folder.startsWith("jw-") && JW_DOCS.includes(folder.slice(3));
      if (!isJw && !CLIENT_PIECES.includes(folder)) return;
      const { data } = await supabase.storage
        .from(INCORPORATION_BUCKET)
        .list(`${requestId}/${folder}`, {
          limit: 20,
          sortBy: { column: "created_at", order: "desc" },
        });
      const f = (data ?? []).find((e) => e.id);
      if (!f) return;
      const entry: MkFile = {
        name: f.name,
        path: `${requestId}/${folder}/${f.name}`,
        at: f.created_at ?? undefined,
      };
      if (isJw) jwFiles[folder.slice(3)] = entry;
      else files[folder] = entry;
    }),
  );
  return { files, jwFiles };
}

/** Nom de fichier sûr pour le stockage (accents et caractères spéciaux retirés). */
export function safeFileName(name: string): string {
  const dot = name.lastIndexOf(".");
  const base =
    (dot > 0 ? name.slice(0, dot) : name)
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^A-Za-z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "document";
  return `${base}.pdf`;
}

/** Reprend un brouillon de l'ancien parcours dans le nouveau (champs équivalents seulement). */
export function legacyToMk(a: Record<string, string>): Record<string, unknown> {
  const yes = a["isResidentOfCreationCountry"];
  const name = (a["director"] || "").trim();
  const sp = name.lastIndexOf(" ");
  const forme = ["SASU", "SAS"].includes(a["legalForm"] || "") ? a["legalForm"] : null;
  return {
    residence: yes === "yes" ? "FR" : yes === "no" ? "ETR" : null,
    nat: ["fr", "ue", "autre"].includes(a["founderNationality"] || "")
      ? a["founderNationality"]
      : null,
    nb: ["seul", "plusieurs"].includes(a["partnerCount"] || "") ? a["partnerCount"] : null,
    forme,
    soc: {
      denom: a["company"] || "",
      sigle: "",
      activite: "Conseil aux entreprises",
      objet: a["purpose"] || "",
      duree: a["durationYears"] || "99",
      banque: a["depositaryBank"] || "",
    },
    siege: {
      type: ["domicile", "domiciliation", "local"].includes(a["domiciliation"] || "")
        ? a["domiciliation"]
        : null,
      adresse: a["address"] || "",
      cp: a["zip"] || "",
      ville: a["headCity"] || "",
      occup: "Propriétaire",
      hebNom: "",
    },
    dir: {
      civ: a["civility"] === "Mme" ? "Mme" : "M.",
      prenom: sp > 0 ? name.slice(0, sp) : name,
      nom: sp > 0 ? name.slice(sp + 1) : "",
      naiss: a["birthDate"] || "",
      lieu: a["birthPlace"] || "",
      nat: a["nationality"] || "",
      adresse: a["directorAddress"] || "",
      pays: a["founderResidenceCountry"] || "",
      pere: a["directorFatherName"] || "",
      mere: a["directorMotherMaidenName"] || "",
      email: "",
    },
    fisc: {
      regime: a["taxRegime"] === "ir" ? "IR" : "IS",
      tva: "franchise",
      cloture: a["yearEnd"] || "31 décembre",
      premier: a["firstYearEnd"] || "",
    },
    liberation: a["paidUpPercent"] || "100",
  };
}
