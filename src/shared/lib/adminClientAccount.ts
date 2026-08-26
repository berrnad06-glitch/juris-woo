import { supabase } from '../../lib/supabaseClient';
import { extractFunctionErrorMessage } from './documentTransition';

export type AdminClientAccountAction = 'deactivate' | 'reactivate';

export interface AdminClientAccountPayload {
  clientId: string;
}

export type AdminClientAccountResult =
  | { ok: true; status: 'active' | 'deactivated' }
  | { ok: false; message: string };

// Calls supabase/functions/admin-client-account — Phase 7's client
// soft-delete/deactivate. Deactivating bans the auth account (the real
// "delete" from the client's perspective) while their profiles row and
// document_requests history stay fully intact.
export async function callAdminClientAccount(
  action: AdminClientAccountAction,
  payload: AdminClientAccountPayload,
): Promise<AdminClientAccountResult> {
  const { data, error } = await supabase.functions.invoke('admin-client-account', {
    body: { action, payload },
  });
  if (error) return { ok: false, message: await extractFunctionErrorMessage(error) };
  return { ok: true, status: data?.status === 'deactivated' ? 'deactivated' : 'active' };
}
