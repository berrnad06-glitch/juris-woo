// Phase 6: real lawyer accounts via the Supabase Admin API — no SMTP
// dependency (Option B). Admin generates a temp password server-side and
// shows it once; the lawyer is forced to change it before touching
// anything else. Same action-based pattern as document-transition.
import { createClient } from "npm:@supabase/supabase-js@2";

type Action = "create" | "provision" | "deactivate" | "reactivate";

interface RequestBody {
  action?: Action;
  payload?: {
    name?: string;
    email?: string;
    specialization?: string[];
    jurisdictions?: string[];
    languages?: string[];
    lawyerId?: string;
  };
}

const ACTIONS: Action[] = ["create", "provision", "deactivate", "reactivate"];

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

// 16 chars from a 63-char set (ambiguous-looking characters like 0/O/1/l/I
// excluded for when an admin has to read it aloud or retype it) —
// ~95 bits of entropy, crypto-random, never a predictable pattern.
function generateTempPassword(): string {
  const charset = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%^&*";
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += charset[b % charset.length];
  return out;
}

function initialsFromName(name: string): string {
  return name
    .split(" ")
    .map(p => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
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

  const admin = createClient(supabaseUrl, serviceKey);

  if (action === "create") {
    const { name, email, specialization = [], jurisdictions = [], languages = [] } = payload;
    if (!name || !email) return json({ error: "payload.name and payload.email are required" }, 400);

    const tempPassword = generateTempPassword();
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password: tempPassword,
      email_confirm: true, // deliberate: no SMTP flow exists, this is the manual equivalent
      user_metadata: { role: "lawyer", name, must_change_password: true },
    });
    if (createError || !created?.user) {
      return json({ error: createError?.message ?? "Failed to create account" }, 500);
    }

    const { data: lawyerRow, error: insertError } = await admin
      .from("lawyers")
      .insert({
        auth_user_id: created.user.id,
        name,
        email,
        specialization,
        jurisdictions,
        languages,
        avatar_initials: initialsFromName(name),
        status: "active",
        created_by: caller.email ?? "admin",
      })
      .select("id")
      .single();
    if (insertError || !lawyerRow) {
      // Roll back the just-created auth account so we don't leave an
      // orphaned login with no lawyers row behind it.
      await admin.auth.admin.deleteUser(created.user.id);
      return json({ error: insertError?.message ?? "Failed to create lawyer row" }, 500);
    }

    return json({ lawyerId: lawyerRow.id, tempPassword });
  }

  if (action === "provision") {
    const { lawyerId } = payload;
    if (!lawyerId) return json({ error: "payload.lawyerId is required" }, 400);

    const { data: lawyer, error: fetchError } = await admin
      .from("lawyers")
      .select("id, name, email, auth_user_id")
      .eq("id", lawyerId)
      .maybeSingle();
    if (fetchError) return json({ error: fetchError.message }, 500);
    if (!lawyer) return json({ error: "Lawyer not found" }, 404);
    if (lawyer.auth_user_id) {
      return json({ error: "This lawyer already has an account — use password reset instead (not in scope this phase)" }, 409);
    }

    const tempPassword = generateTempPassword();
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email: lawyer.email,
      password: tempPassword,
      email_confirm: true,
      user_metadata: { role: "lawyer", name: lawyer.name, must_change_password: true },
    });
    if (createError || !created?.user) {
      return json({ error: createError?.message ?? "Failed to create account" }, 500);
    }

    const { error: updateError } = await admin
      .from("lawyers")
      .update({ auth_user_id: created.user.id })
      .eq("id", lawyerId);
    if (updateError) {
      await admin.auth.admin.deleteUser(created.user.id);
      return json({ error: updateError.message }, 500);
    }

    return json({ lawyerId, tempPassword });
  }

  if (action === "deactivate" || action === "reactivate") {
    const { lawyerId } = payload;
    if (!lawyerId) return json({ error: "payload.lawyerId is required" }, 400);

    const { data: lawyer, error: fetchError } = await admin
      .from("lawyers")
      .select("id, auth_user_id")
      .eq("id", lawyerId)
      .maybeSingle();
    if (fetchError) return json({ error: fetchError.message }, 500);
    if (!lawyer) return json({ error: "Lawyer not found" }, 404);

    const nextStatus = action === "deactivate" ? "inactive" : "active";
    const { error: updateError } = await admin.from("lawyers").update({ status: nextStatus }).eq("id", lawyerId);
    if (updateError) return json({ error: updateError.message }, 500);

    // Ban/unban at the auth layer itself — status alone only affects what
    // the app does with the row; a deactivated lawyer must not be able to
    // authenticate at all, not just "log in but see nothing."
    if (lawyer.auth_user_id) {
      const { error: banError } = await admin.auth.admin.updateUserById(lawyer.auth_user_id, {
        ban_duration: action === "deactivate" ? "876000h" : "none",
      });
      if (banError) return json({ error: banError.message }, 500);
    }

    return json({ ok: true, status: nextStatus });
  }

  return json({ error: "Unhandled action" }, 400);
});
