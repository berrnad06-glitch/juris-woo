import { supabase } from '../../lib/supabaseClient';
import { extractFunctionErrorMessage } from './documentTransition';

export type CreateSignwellRequestResult =
  | { ok: true; signingUrl: string }
  | { ok: false; message: string };

// Calls supabase/functions/create-signwell-request — replaces
// callCreateYousignRequest (yousignMandate.ts, left in place unused) for
// new Mandate signings. `lang` is the client's current platform language
// (fr/en) — the generated Mandate document follows it, same as before.
export async function callCreateSignwellRequest(requestId: string, lang: string): Promise<CreateSignwellRequestResult> {
  const { data, error } = await supabase.functions.invoke('create-signwell-request', {
    body: { requestId, lang },
  });
  if (error) return { ok: false, message: await extractFunctionErrorMessage(error) };
  if (typeof data?.signingUrl !== 'string') return { ok: false, message: 'No signing link returned.' };
  return { ok: true, signingUrl: data.signingUrl };
}
