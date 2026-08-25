import { supabase } from '../../lib/supabaseClient';
import { extractFunctionErrorMessage } from './documentTransition';

export type AdminLawyerAccountAction = 'create' | 'provision' | 'deactivate' | 'reactivate';

export interface AdminLawyerAccountPayload {
  name?: string;
  email?: string;
  specialization?: string[];
  jurisdictions?: string[];
  languages?: string[];
  lawyerId?: string;
}

export type AdminLawyerAccountResult =
  | { ok: true; lawyerId: string; tempPassword: string }
  | { ok: true; status: 'active' | 'inactive' }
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
  return { ok: true, status: data?.status === 'inactive' ? 'inactive' : 'active' };
}
