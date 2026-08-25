import { supabase } from '../../lib/supabaseClient';
import { extractFunctionErrorMessage } from './documentTransition';
import type { RequestStatus } from './dbRows';

export type GenerateDocumentResult =
  | { ok: true; status: RequestStatus; generatedDraft: string }
  | { ok: false; message: string };

// Calls supabase/functions/generate-document — Phase 5's template-fallback
// draft generation + quota check + (for review_type:'none') auto-delivery.
// Called once, right after the Phase 3 insert succeeds, as part of the
// same submit action (not a separate user-facing step).
export async function generateDocument(documentId: string): Promise<GenerateDocumentResult> {
  const { data, error } = await supabase.functions.invoke('generate-document', {
    body: { documentId },
  });
  if (error) return { ok: false, message: await extractFunctionErrorMessage(error) };
  const doc = data?.document;
  return { ok: true, status: doc?.status ?? 'submitted', generatedDraft: doc?.generated_draft ?? '' };
}
