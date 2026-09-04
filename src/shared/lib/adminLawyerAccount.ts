import { supabase } from '../../lib/supabaseClient';
import { extractFunctionErrorMessage } from './documentTransition';

export type AdminLawyerAccountAction =
  | 'create'
  | 'provision'
  | 'deactivate'
  | 'reactivate'
  | 'approve_application'
  | 'reject_application';

export interface AdminLawyerAccountPayload {
  name?: string;
  email?: string;
  specialization?: string[];
  jurisdictions?: string[];
  languages?: string[];
  lawyerId?: string;
  applicationId?: string;
  authUserId?: string;
}

export type AdminLawyerAccountResult =
  | { ok: true; lawyerId: string; tempPassword: string }
  | { ok: true; status: 'active' | 'inactive' }
  | { ok: true; lawyerId: string }
  | { ok: true }
  | { ok: false; message: string };

// Calls supabase/functions/admin-lawyer-account — Phase 6's real lawyer
// account provisioning (temp password, no SMTP). The temp password in a
// 'create'/'provision' result must be shown to the admin exactly once and
// never persisted client-side (no localStorage, no state that survives
// navigating away from the reveal modal) — enforced by callers, not here.
export async function callAdminLawyerAccount(
  action: AdminLawyerAccountAction,
  payload: AdminLawyerAccountPayload = {},
): Promise<AdminLawyerAccountResult> {
  const { data, error } = await supabase.functions.invoke('admin-lawyer-account', {
    body: { action, payload },
  });
  if (error) return { ok: false, message: await extractFunctionErrorMessage(error) };
  if (typeof data?.tempPassword === 'string' && typeof data?.lawyerId === 'string') {
    return { ok: true, lawyerId: data.lawyerId, tempPassword: data.tempPassword };
  }
  if (typeof data?.lawyerId === 'string') {
    return { ok: true, lawyerId: data.lawyerId };
  }
  if (data?.status === 'active' || data?.status === 'inactive') {
    return { ok: true, status: data.status };
  }
  return { ok: true };
}

export type FetchApplicantEmailResult = { ok: true; email: string } | { ok: false; message: string };

// Separate small helper (not folded into callAdminLawyerAccount's result
// union above) — a get_applicant_email call is display-only, not an
// account-changing action, and its `{ email }` shape doesn't overlap
// cleanly with the others.
export async function fetchApplicantEmail(authUserId: string): Promise<FetchApplicantEmailResult> {
  const { data, error } = await supabase.functions.invoke('admin-lawyer-account', {
    body: { action: 'get_applicant_email', payload: { authUserId } },
  });
  if (error) return { ok: false, message: await extractFunctionErrorMessage(error) };
  if (typeof data?.email !== 'string') return { ok: false, message: 'No email returned.' };
  return { ok: true, email: data.email };
}
