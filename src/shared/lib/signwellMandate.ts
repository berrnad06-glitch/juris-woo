import { supabase } from '../../lib/supabaseClient';
import { extractFunctionErrorMessage } from './documentTransition';

export type CreateSignwellRequestResult =
  | { ok: true; signingUrl: string }
  | { ok: false; message: string };

// Calls supabase/functions/create-signwell-request — replaces
// callCreateYousignRequest (yousignMandate.ts, left in place unused) for
// new Mandate signings. `lang` is the client's current platform language
// (fr/en) — the generated Mandate document follows it, same as before.
//
// `local`: forwards import.meta.env.LOCAL (see vite.config.ts's envPrefix)
// so the edge function can force test_mode: true when running against the
// shared cloud Supabase backend from local dev — there's no separate local
// Supabase project to isolate this automatically, so the frontend has to
// tell the edge function explicitly. Absent/false in Vercel preview and
// production (LOCAL is only ever set in .env.local, which isn't deployed).
export async function callCreateSignwellRequest(requestId: string, lang: string): Promise<CreateSignwellRequestResult> {
  const local = import.meta.env['LOCAL'] === 'true';
  const { data, error } = await supabase.functions.invoke('create-signwell-request', {
    body: { requestId, lang, local },
  });
  if (error) return { ok: false, message: await extractFunctionErrorMessage(error) };
  if (typeof data?.signingUrl !== 'string') return { ok: false, message: 'No signing link returned.' };
  return { ok: true, signingUrl: data.signingUrl };
}
