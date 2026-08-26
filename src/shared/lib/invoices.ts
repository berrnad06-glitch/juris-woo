import { supabase } from '../../lib/supabaseClient';
import { extractFunctionErrorMessage } from './documentTransition';

export type InvoiceStatus = 'paid' | 'open' | 'void' | 'uncollectible' | 'draft' | string;

export interface Invoice {
  id: string;
  number: string | null;
  amountPaid: number; // cents — format with formatInvoiceAmount, don't assume €
  currency: string;
  status: InvoiceStatus;
  created: number; // unix timestamp
  periodStart: number;
  periodEnd: number;
  planLabel: string | null;
  hostedInvoiceUrl: string | null;
  invoicePdf: string | null;
}

export type ListInvoicesResult = { ok: true; invoices: Invoice[] } | { ok: false; message: string };

// Calls supabase/functions/list-invoices — real Stripe invoices, no local
// table (Stripe stays the source of truth, per Audit 7 / this phase).
export async function callListInvoices(clientId?: string): Promise<ListInvoicesResult> {
  const { data, error } = await supabase.functions.invoke('list-invoices', {
    body: clientId ? { clientId } : {},
  });
  if (error) return { ok: false, message: await extractFunctionErrorMessage(error) };
  return { ok: true, invoices: (data?.invoices as Invoice[] | undefined) ?? [] };
}

export function formatInvoiceAmount(amountCents: number, currency: string): string {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: currency.toUpperCase() }).format(
    amountCents / 100,
  );
}

export function formatInvoiceDate(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}

// Reuses the existing clt-status--* classes already defined for document
// statuses (juriswoo.css) rather than inventing new invoice-specific CSS.
// Bare 'clt-status' (no modifier) has no dot color set, which reads as a
// neutral/grey state — used for 'draft' and anything unrecognized.
// Shared between the client Billing page and the admin client-detail
// invoice view so both render statuses identically.
export function invoiceStatusClass(status: string): string {
  switch (status) {
    case 'paid':
      return 'clt-status--delivered';
    case 'open':
      return 'clt-status--submitted';
    case 'void':
    case 'uncollectible':
      return 'clt-status--rejected';
    default:
      return '';
  }
}
