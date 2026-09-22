import { supabase } from '../../lib/supabaseClient';
import { extractFunctionErrorMessage } from './documentTransition';

export type MissionType = 'document_review' | 'company_incorporation';
export type PartnerMandateLanguage = 'fr' | 'en';

export type CreatePartnerMandateResult =
  | { ok: true; signingUrl: string; mandateId: string }
  | { ok: false; message: string };

// Calls supabase/functions/create-partner-mandate-request — admin-only.
// Creates (or reuses an in-flight) 2-signer SignWell document for the
// Admin<->Partner Mandate and returns JurisWoo's own embedded signing URL
// (the admin signs first, in the same session). No `lang` param — this is
// a legal document, always generated in French server-side now, never a
// per-generation admin choice (that used to let the signed, authoritative
// document itself end up entirely in English).
//
// `local`: forwards import.meta.env.LOCAL (see vite.config.ts's envPrefix
// and signwellMandate.ts's identical `local` forwarding) so the edge
// function can force test_mode: true when running against the shared
// cloud Supabase backend from local dev.
export async function callCreatePartnerMandateRequest(
  missionType: MissionType,
  missionId: string,
): Promise<CreatePartnerMandateResult> {
  const local = import.meta.env['LOCAL'] === 'true';
  const { data, error } = await supabase.functions.invoke('create-partner-mandate-request', {
    body: { missionType, missionId, local },
  });
  if (error) return { ok: false, message: await extractFunctionErrorMessage(error) };
  if (typeof data?.signingUrl !== 'string' || typeof data?.mandateId !== 'string') {
    return { ok: false, message: 'No signing link returned.' };
  }
  return { ok: true, signingUrl: data.signingUrl, mandateId: data.mandateId };
}

export type GetPartnerMandateSigningUrlResult =
  | { ok: true; signingUrl: string }
  | { ok: false; message: string };

// Calls supabase/functions/get-partner-mandate-signing-url — lawyer-only.
// Only succeeds once JurisWoo has signed (mandate status 'partner_pending').
export async function callGetPartnerMandateSigningUrl(mandateId: string): Promise<GetPartnerMandateSigningUrlResult> {
  const { data, error } = await supabase.functions.invoke('get-partner-mandate-signing-url', {
    body: { mandateId },
  });
  if (error) return { ok: false, message: await extractFunctionErrorMessage(error) };
  if (typeof data?.signingUrl !== 'string') return { ok: false, message: 'No signing link returned.' };
  return { ok: true, signingUrl: data.signingUrl };
}

export interface PartnerMandateRow {
  id: string;
  mission_type: MissionType;
  document_id: string | null;
  incorporation_id: string | null;
  lawyer_id: string;
  status: 'unsigned' | 'admin_pending' | 'partner_pending' | 'signed';
  signed_doc_path: string | null;
  language: PartnerMandateLanguage;
}

export const PARTNER_MANDATE_BUCKET = 'partner-mandate-documents';

// Short-lived signed URL for the signed Partner Mandate PDF — mirrors
// getIncorporationDocSignedUrl/getLawyerCredentialSignedUrl. RLS on this
// bucket (see the partner_mandate_storage migration) already grants admin
// full access and the assigned lawyer read access to their own mandate's
// folder, so a plain client-side createSignedUrl call is enough — no edge
// function needed.
export async function getPartnerMandateDocSignedUrl(path: string, download = false): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(PARTNER_MANDATE_BUCKET)
    .createSignedUrl(path, 3600, download ? { download: true } : undefined);
  if (error || !data) return null;
  return data.signedUrl;
}
