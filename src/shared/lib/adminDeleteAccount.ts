import { supabase } from '../../lib/supabaseClient';
import { extractFunctionErrorMessage } from './documentTransition';

export type DeleteAccountType = 'client' | 'lawyer';

export type DeleteAccountReasonCode =
  | 'active_subscription'
  | 'past_due_subscription'
  | 'active_monitoring'
  | 'trialing_monitoring'
  | 'signed_mandate'
  | 'paid_incorporation'
  | 'delivered_document'
  | 'signed_partner_mandate'
  | 'active_assignments';

export interface AccountDeletionSummary {
  accountType: DeleteAccountType;
  name: string;
  email: string;
  documentsCount: number;
  incorporationCount: number;
  monitoringAlertsCount: number;
  partnerMandatesCount: number;
  monitoringSubscriptionStatus: string | null;
  important: boolean;
  reasons: DeleteAccountReasonCode[];
}

export type AccountDeletionSummaryResult =
  | ({ ok: true } & AccountDeletionSummary)
  | { ok: false; message: string };

export type DeleteAccountResult = { ok: true } | { ok: false; message: string };

// Calls supabase/functions/admin-delete-account — the real hard-delete
// counterpart to admin-client-account/admin-lawyer-account's deactivate
// (auth ban only). `summary` is read-only and safe to call as soon as the
// confirmation modal opens; `delete` is the actual destructive action.
export async function fetchAccountDeletionSummary(
  accountType: DeleteAccountType,
  accountId: string,
): Promise<AccountDeletionSummaryResult> {
  const { data, error } = await supabase.functions.invoke('admin-delete-account', {
    body: { action: 'summary', payload: { accountType, accountId } },
  });
  if (error) return { ok: false, message: await extractFunctionErrorMessage(error) };
  return { ok: true, ...(data as AccountDeletionSummary) };
}

export async function deleteAccount(
  accountType: DeleteAccountType,
  accountId: string,
): Promise<DeleteAccountResult> {
  const { data, error } = await supabase.functions.invoke('admin-delete-account', {
    body: { action: 'delete', payload: { accountType, accountId } },
  });
  if (error) return { ok: false, message: await extractFunctionErrorMessage(error) };
  if (data?.ok === true) return { ok: true };
  return { ok: false, message: 'Unexpected response from the server.' };
}
