// Admin<->Partner (Lawyer) Mandate — lawyer-side. The lawyer reads their
// own pending partner_mandates rows directly (RLS already grants
// "select own" via partner_mandates_lawyer_select_own), but the actual
// embedded_signing_url can only be fetched with the SIGNWELL_API_KEY
// secret, hence this small privileged endpoint rather than exposing that
// key to the client.
//
// Re-fetches the SignWell document fresh on every call instead of storing
// the lawyer's embedded_signing_url at creation time — SignWell's
// sequential signing (apply_signing_order) means that URL may not be
// live/usable until JurisWoo's own signature actually lands, and a fresh
// GET is the simplest way to always hand back a currently-valid link.
import { createClient } from "npm:@supabase/supabase-js@2";

const SIGNWELL_BASE = "https://www.signwell.com/api/v1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const apiKey = Deno.env.get("SIGNWELL_API_KEY");
  if (!apiKey) return json({ error: "SignWell is not configured (missing SIGNWELL_API_KEY)" }, 500);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "Missing Authorization header" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userError } = await callerClient.auth.getUser();
  if (userError || !userData?.user) return json({ error: "Invalid session" }, 401);
  const caller = userData.user;

  let body: { mandateId?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }
  const { mandateId } = body;
  if (!mandateId) return json({ error: "mandateId is required" }, 400);

  const admin = createClient(supabaseUrl, serviceKey);

  const { data: lawyer, error: lawyerError } = await admin
    .from("lawyers")
    .select("id")
    .eq("auth_user_id", caller.id)
    .maybeSingle<{ id: string }>();
  if (lawyerError) return json({ error: lawyerError.message }, 500);
  if (!lawyer) return json({ error: "Forbidden — not a lawyer account" }, 403);

  const { data: mandate, error: mandateError } = await admin
    .from("partner_mandates")
    .select("id, lawyer_id, status, signwell_document_id, lawyer_recipient_id")
    .eq("id", mandateId)
    .maybeSingle<{
      id: string;
      lawyer_id: string;
      status: string;
      signwell_document_id: string | null;
      lawyer_recipient_id: string | null;
    }>();
  if (mandateError) return json({ error: mandateError.message }, 500);
  if (!mandate) return json({ error: "Mandate not found" }, 404);
  if (mandate.lawyer_id !== lawyer.id) return json({ error: "Forbidden — not your mandate" }, 403);
  if (mandate.status === "signed") return json({ error: "This mandate has already been signed." }, 409);
  if (mandate.status !== "partner_pending" || !mandate.signwell_document_id || !mandate.lawyer_recipient_id) {
    return json({ error: "JurisWoo hasn't signed this mandate yet — it's not your turn." }, 409);
  }

  const res = await fetch(`${SIGNWELL_BASE}/documents/${mandate.signwell_document_id}`, {
    headers: { "X-Api-Key": apiKey },
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "<no body>");
    console.error(`[get-partner-mandate-signing-url] SignWell GET failed (status ${res.status}): ${detail}`);
    return json({ error: "Couldn't retrieve the signing link. Please try again or contact support." }, 502);
  }
  const doc = await res.json();
  const recipient = (doc?.recipients ?? []).find((r: { id?: string }) => r.id === mandate.lawyer_recipient_id);
  const signingUrl: string | undefined = recipient?.embedded_signing_url;
  if (!signingUrl) {
    console.error(`[get-partner-mandate-signing-url] No embedded_signing_url for recipient ${mandate.lawyer_recipient_id} on document ${mandate.signwell_document_id}`);
    return json({ error: "Couldn't retrieve the signing link. Please try again or contact support." }, 502);
  }

  return json({ signingUrl });
});
