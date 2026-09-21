import { supabase } from '../../lib/supabaseClient';
import { extractFunctionErrorMessage } from './documentTransition';

export type MissionType = 'document_review' | 'company_incorporation';

export type CreatePartnerMandateResult =
  | { ok: true; signingUrl: string; mandateId: string }
  | { ok: false; message: string };

// Calls supabase/functions/create-partner-mandate-request — admin-only.
// Creates (or reuses an in-flight) 2-signer SignWell document for the
// Admin<->Partner Mandate and returns JurisWoo's own embedded signing URL
// (the admin signs first, in the same session).
export async function callCreatePartnerMandateRequest(missionType: MissionType, missionId: string): Promise<CreatePartnerMandateResult> {
  const { data, error } = await supabase.functions.invoke('create-partner-mandate-request', {
    body: { missionType, missionId },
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
}
