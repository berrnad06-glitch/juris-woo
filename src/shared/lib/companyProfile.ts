import { supabase } from '../../lib/supabaseClient';

// Phase 25: standalone "My Company" profile — manually entered/edited by
// the client, not wired into document generation or Legal Monitoring yet
// (that's Phase 4). Deliberately separate from the older free-text
// `profiles.company` field (still used on the Account page and in the
// admin client editor) — this is a richer, structured record living in
// its own table, not a replacement for that field.
export interface CompanyProfile {
  client_id: string;
  company_name: string | null;
  legal_form: string | null;
  registration_number: string | null;
  country: string | null;
  director_name: string | null;
  activity: string | null;
  address: string | null;
  description: string | null;
  updated_at: string;
}

export async function fetchCompanyProfile(clientId: string): Promise<CompanyProfile | null> {
  const { data } = await supabase
    .from('client_company_profiles')
    .select('*')
    .eq('client_id', clientId)
    .maybeSingle<CompanyProfile>();
  return data ?? null;
}

export type CompanyProfileFields = Omit<CompanyProfile, 'client_id' | 'updated_at'>;

// Client can only ever write their own row (RLS) — upsert since the row
// doesn't exist until the first save.
export async function saveCompanyProfile(
  clientId: string,
  fields: CompanyProfileFields,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const { error } = await supabase
    .from('client_company_profiles')
    .upsert(
      { client_id: clientId, ...fields, updated_at: new Date().toISOString() },
      { onConflict: 'client_id' },
    );
  if (error) return { ok: false, message: error.message };
  return { ok: true };
}
