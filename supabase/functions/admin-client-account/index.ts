// Phase 7: client soft-delete/deactivate. Same action-based pattern as
// admin-lawyer-account. Deactivating a client bans their auth account
// (the real "delete" from their perspective — they can no longer log in
// or use the account) while profiles and document_requests rows stay
// fully intact. No hard-delete path exists or is added here.
import { createClient } from "npm:@supabase/supabase-js@2";

type Action = "deactivate" | "reactivate";

interface RequestBody {
  action?: Action;
  payload?: {
    clientId?: string;
  };
}

const ACTIONS: Action[] = ["deactivate", "reactivate"];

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
  const role = (caller.user_metadata as Record<string, unknown> | null)?.["role"];
  if (role !== "admin") return json({ error: "Forbidden — admin only" }, 403);

  let body: RequestBody;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }
  const { action, payload = {} } = body;
  if (!action || !ACTIONS.includes(action)) return json({ error: "Unknown action" }, 400);

  const { clientId } = payload;
  if (!clientId) return json({ error: "payload.clientId is required" }, 400);

  const admin = createClient(supabaseUrl, serviceKey);

  const { data: client, error: fetchError } = await admin
    .from("profiles")
    .select("id")
    .eq("id", clientId)
    .maybeSingle();
  if (fetchError) return json({ error: fetchError.message }, 500);
  if (!client) return json({ error: "Client not found" }, 404);

  const nextStatus = action === "deactivate" ? "deactivated" : "active";

  // Deliberately does NOT touch document_requests/status_history — a
  // deactivated client's existing documents stay exactly as they were,
  // still visible to whichever lawyer/admin needs them.
  const { error: updateError } = await admin.from("profiles").update({ status: nextStatus }).eq("id", clientId);
  if (updateError) return json({ error: updateError.message }, 500);

  // Ban/unban at the auth layer itself, same mechanism as lawyer
  // deactivation — this is what actually satisfies "delete" from the
  // client's perspective, not just an app-level status flag.
  const { error: banError } = await admin.auth.admin.updateUserById(clientId, {
    ban_duration: action === "deactivate" ? "876000h" : "none",
  });
  if (banError) return json({ error: banError.message }, 500);

  return json({ ok: true, status: nextStatus });
});
