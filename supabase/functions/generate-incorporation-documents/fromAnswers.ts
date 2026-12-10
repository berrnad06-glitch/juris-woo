// incorporation_cases.answers -> StatutsInput.
//
// `answers` is a flat Record<string, string> written by the wizard
// (src/client/components/CompanyIncorporationWizard.tsx). Every key read
// here is one the wizard actually writes; the France-only questions added
// on 2026-12-10 for the generated documents are marked below.
//
// Nothing is invented. A value the dossier does not carry stays empty and
// comes back from buildStatuts() in `missing`, which is what the caller
// shows the client. The one exception is the duration, which the law caps
// at 99 years and every French statuts defaults to.
import type { Associate, LegalForm, StatutsInput } from "./statuts.ts";

export type Answers = Record<string, string>;

/** Legal forms this generator can produce documents for. */
export const GENERATABLE_FORMS: LegalForm[] = ["SASU", "SAS", "EURL", "SARL"];

export function isGeneratableForm(form: string | null | undefined): form is LegalForm {
  return !!form && (GENERATABLE_FORMS as string[]).includes(form);
}

const str = (a: Answers, key: string): string => (a[key] ?? "").toString().trim();

const numeric = (a: Answers, key: string): number => {
  // Clients type "5 000", "5.000,00" and "5000 €" — all of which must come
  // out as 5000 rather than NaN, because this number ends up as the share
  // capital in a filed document.
  const raw = str(a, key).replace(/[^\d.,-]/g, "");
  if (!raw) return 0;
  const lastComma = raw.lastIndexOf(",");
  const lastDot = raw.lastIndexOf(".");
  let normalised: string;
  if (lastComma > lastDot) {
    // A comma followed by exactly three digits is a thousands separator,
    // not a decimal point: "5,000" is five thousand euros, not five. Two
    // digits or fewer ("5,00", "5,5") is the French decimal comma. Getting
    // this backwards would file a company with a thousandth of its capital.
    const after = raw.length - lastComma - 1;
    normalised = after === 3 ? raw.replace(/[.,]/g, "") : raw.replace(/\./g, "").replace(",", ".");
  } else {
    normalised = raw.replace(/,/g, "");
  }
  const n = Number(normalised);
  return Number.isFinite(n) ? n : 0;
};

/** "Marie Claire Dupont" -> { firstName: "Marie Claire", lastName: "Dupont" }. */
function splitName(full: string): { firstName: string; lastName: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: "", lastName: parts[0] };
  return { firstName: parts.slice(0, -1).join(" "), lastName: parts[parts.length - 1] };
}

interface RawAssociate {
  firstName?: string;
  lastName?: string;
  contribution?: string;
  address?: string;
  nationality?: string;
  birthDate?: string;
  birthPlace?: string;
  isDirector?: boolean;
}

/**
 * The founder list is stored as JSON under one key, because `answers` is
 * flat everywhere else — see the note on parseAssociates in the wizard.
 */
function readAssociates(a: Answers): Associate[] {
  const raw = str(a, "associates");
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return (parsed as RawAssociate[])
    .map((row) => ({
      firstName: (row.firstName ?? "").trim(),
      lastName: (row.lastName ?? "").trim(),
      contribution: Number(row.contribution) || 0,
      address: (row.address ?? "").trim(),
      nationality: (row.nationality ?? "").trim(),
      birthDate: (row.birthDate ?? "").trim(),
      birthPlace: (row.birthPlace ?? "").trim(),
      isDirector: row.isDirector === true,
    }))
    .filter((row) => row.firstName || row.lastName || row.contribution > 0);
}

/**
 * Falls back to a single founder built from the director's own answers.
 * A SASU or EURL has exactly one associate and it is always the director,
 * so making them fill the repeater as well would be asking twice.
 */
function associatesFor(a: Answers, form: LegalForm, capital: number): Associate[] {
  const listed = readAssociates(a);
  if (listed.length) return listed;
  const { firstName, lastName } = splitName(str(a, "director"));
  if (!firstName && !lastName) return [];
  return [
    {
      firstName,
      lastName,
      contribution: capital,
      address: str(a, "directorAddress"),
      nationality: str(a, "nationality"),
      birthDate: str(a, "birthDate"),
      birthPlace: str(a, "birthPlace"),
      isDirector: true,
    },
  ];
}

export function statutsInputFromAnswers(
  answers: Answers,
  form: LegalForm,
  options: { withoutPersonalAddresses?: boolean } = {},
): StatutsInput {
  const a = answers ?? {};
  const { firstName, lastName } = splitName(str(a, "director"));
  const capital = numeric(a, "capital");
  const civility = str(a, "civility") === "Mme" ? "Mme" : "M";

  // Street plus postcode and city, skipping the parts the client left out
  // rather than printing ", ," where a comma has nothing to join.
  const registeredAddress = [
    str(a, "address"),
    [str(a, "zip"), str(a, "headCity")].filter(Boolean).join(" "),
  ]
    .filter(Boolean)
    .join(", ");

  const paidUp = numeric(a, "paidUpPercent");
  const duration = numeric(a, "durationYears");

  return {
    form,
    civility,
    directorFirstName: firstName,
    directorLastName: lastName,
    directorBirthDate: str(a, "birthDate"),
    directorBirthPlace: str(a, "birthPlace"),
    directorNationality: str(a, "nationality"),
    directorAddress: str(a, "directorAddress"),
    companyName: str(a, "company"),
    acronym: str(a, "acronym") || undefined,
    purpose: str(a, "purpose") || str(a, "activity"),
    registeredAddress,
    registeredCity: str(a, "headCity"),
    // 99 years is the legal maximum and the near-universal choice; it is
    // the one value safe to default rather than ask twice for.
    durationYears: duration > 0 ? duration : 99,
    capital,
    paidUpPercent: paidUp > 0 ? paidUp : 100,
    depositaryBank: str(a, "depositaryBank"),
    yearEnd: str(a, "yearEnd"),
    firstYearEnd: str(a, "firstYearEnd"),
    taxRegime: str(a, "taxRegime") === "IR" ? "IR" : "IS",
    associates: associatesFor(a, form, capital),
    hasDomiciliationContract: str(a, "domiciliation").length > 0,
    withoutPersonalAddresses: options.withoutPersonalAddresses === true,
  };
}
