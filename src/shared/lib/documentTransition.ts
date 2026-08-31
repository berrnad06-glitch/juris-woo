import { supabase } from '../../lib/supabaseClient';

export type TransitionAction =
  | 'assign'
  | 'approve'
  | 'reject'
  | 'escalate'
  | 'deliver'
  | 'updateDraft'
  | 'updateReviewNotes'
  | 'requestReview'
  | 'updateVigilanceNote'
  | 'requestMinorRevision';

export interface TransitionPayload {
  lawyerId?: string;
  draftText?: string;
  reviewNotes?: string;
  reason?: string;
  vigilanceNote?: string;
  note?: string;
}

export type TransitionResult = { ok: true } | { ok: false; message: string };

// supabase-js's FunctionsHttpError.message is a generic "non-2xx status
// code" string — the actual `{ error: "..." }` body an edge function
// returns lives on `error.context` (the raw Response). Shared by every
// edge-function caller (document-transition, generate-document) so the
// real server-side message reaches the UI instead of a generic one.
export async function extractFunctionErrorMessage(error: { message: string; context?: Response }): Promise<string> {
  const context = error.context;
  if (context) {
    try {
      const body = await context.json();
      if (typeof body?.error === 'string') return body.error;
    } catch {
      // fall through to the generic message below
    }
  }
  return error.message;
}

// The one call site the frontend uses for every document_requests status
// change — see supabase/functions/document-transition. Authorization and
// the transition-graph check happen server-side; this just forwards the
// call and normalizes the error shape.
export async function callDocumentTransition(
  documentId: string,
  action: TransitionAction,
  payload: TransitionPayload = {},
): Promise<TransitionResult> {
  const { error } = await supabase.functions.invoke('document-transition', {
    body: { documentId, action, payload },
  });
  if (error) return { ok: false, message: await extractFunctionErrorMessage(error) };
  return { ok: true };
}
