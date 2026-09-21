import { supabase } from '../../lib/supabaseClient';

export type DeleteItemType = 'document' | 'incorporation';

export type ItemDeletionReasonCode =
  | 'delivered_document'
  | 'approved_document'
  | 'paid_incorporation'
  | 'delivered_incorporation'
  | 'signed_mandate'
  | 'signed_partner_mandate';

export interface ItemDeletionSummary {
  partnerMandatesCount: number;
  mandateSignatureStatus: string | null; // incorporation only
  important: boolean;
  reasons: ItemDeletionReasonCode[];
}

// Read-only, admin-only preview of what deleting a document/case would
// remove — plain client-side reads, not routed through an edge function,
// same reasoning as fetchPendingRequests() in deletionRequests.ts: admin
// already has full SELECT-all RLS on partner_mandates and
// company_incorporation_requests, so an edge function would add nothing
// here. The actual delete still goes through adminDeleteItem() (deletion-
// requests edge function, service role) since deleting needs to bypass RLS
// and also clean up Storage.
export async function fetchItemDeletionSummary(
  itemType: DeleteItemType,
  itemId: string,
  basics: { status: string; paymentStatus?: 'unpaid' | 'paid' },
): Promise<ItemDeletionSummary> {
  const fkColumn = itemType === 'document' ? 'document_id' : 'incorporation_id';
  const [pmResult, incorpResult] = await Promise.all([
    supabase.from('partner_mandates').select('status').eq(fkColumn, itemId),
    itemType === 'incorporation'
      ? supabase.from('company_incorporation_requests').select('mandate_signature_status').eq('id', itemId).maybeSingle()
      : Promise.resolve({ data: null as { mandate_signature_status: string } | null }),
  ]);

  const partnerMandates = pmResult.data ?? [];
  const hasSignedPartnerMandate = partnerMandates.some(r => r.status === 'signed');
  const mandateSignatureStatus = incorpResult.data?.mandate_signature_status ?? null;

  const reasons: ItemDeletionReasonCode[] = [];
  if (itemType === 'document') {
    if (basics.status === 'delivered') reasons.push('delivered_document');
    if (basics.status === 'approved') reasons.push('approved_document');
  } else {
    if (basics.paymentStatus === 'paid') reasons.push('paid_incorporation');
    if (basics.status === 'delivered') reasons.push('delivered_incorporation');
    if (mandateSignatureStatus === 'signed') reasons.push('signed_mandate');
  }
  if (hasSignedPartnerMandate) reasons.push('signed_partner_mandate');

  return {
    partnerMandatesCount: partnerMandates.length,
    mandateSignatureStatus,
    important: reasons.length > 0,
    reasons,
  };
}
