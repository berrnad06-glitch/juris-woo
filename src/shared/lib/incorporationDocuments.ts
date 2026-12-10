import { supabase } from '../../lib/supabaseClient';
import { extractFunctionErrorMessage } from './documentTransition';

// Calls supabase/functions/generate-incorporation-documents, which builds
// the France pack — statuts, liste des souscripteurs (each in a version
// with personal addresses and one without), attestation de filiation and
// the JurisWoo mandate — from the dossier's own answers.
//
// Deterministic templating end to end: nothing here or in the edge
// function asks a model to write a document that gets filed at the
// Greffe. generate-document (OpenAI) stays for commercial contracts.

/** A field the statuts need that the dossier has not supplied yet. */
export interface MissingField {
  key: string;
  label: string;
}

export interface GeneratedDocument {
  id: string;
  label: string;
  fileName: string;
  /** Storage path in the incorporation-documents bucket. Absent in preview. */
  path?: string;
  pageCount: number;
  /** True for the copy published at the RCS (the one without addresses). */
  published: boolean;
  signedByClient: boolean;
}

export interface GeneratedPack {
  preview: boolean;
  templateVersion: string;
  missing: MissingField[];
  generatedAt: string;
  documents: GeneratedDocument[];
}

export type GenerateDocumentsResult =
  | { ok: true; pack: GeneratedPack }
  | { ok: false; message: string };

/**
 * `preview` builds the pack without storing it, so a client part-way
 * through the wizard can see what they will get. The default stores each
 * PDF against the case.
 */
export async function callGenerateIncorporationDocuments(
  requestId: string,
  options: { preview?: boolean; filiation?: { fatherName?: string; motherMaidenName?: string } } = {},
): Promise<GenerateDocumentsResult> {
  const { data, error } = await supabase.functions.invoke('generate-incorporation-documents', {
    body: {
      requestId,
      preview: options.preview === true,
      filiation: options.filiation ?? {},
    },
  });
  if (error) return { ok: false, message: await extractFunctionErrorMessage(error) };
  if (!data || !Array.isArray(data.documents)) {
    return { ok: false, message: 'No documents were returned.' };
  }
  return {
    ok: true,
    pack: {
      preview: data.preview === true,
      templateVersion: typeof data.templateVersion === 'string' ? data.templateVersion : '',
      missing: Array.isArray(data.missing) ? (data.missing as MissingField[]) : [],
      generatedAt: typeof data.generatedAt === 'string' ? data.generatedAt : new Date().toISOString(),
      documents: data.documents as GeneratedDocument[],
    },
  };
}

/** Legal forms the generator has a statuts template for. */
export const GENERATABLE_LEGAL_FORMS = ['SASU', 'SAS', 'EURL', 'SARL'] as const;

export function canGenerateDocuments(
  country: string | null | undefined,
  legalForm: string | null | undefined,
): boolean {
  return (
    country === 'France' &&
    !!legalForm &&
    (GENERATABLE_LEGAL_FORMS as readonly string[]).includes(legalForm)
  );
}
