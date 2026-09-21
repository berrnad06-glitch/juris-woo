// Phase 6: real lawyer accounts via the Supabase Admin API — no SMTP
// dependency (Option B). Admin generates a temp password server-side and
// shows it once; the lawyer is forced to change it before touching
// anything else. Same action-based pattern as document-transition.
//
// Lawyer self-registration phase: approve_application/reject_application
// added below. Unlike create/provision, the auth.users account already
// exists (created at self-signup) — approval just activates real
// workspace access (a `lawyers` row) rather than generating a new
// temp-password account from scratch, reusing this same admin-auth-check
// and rollback-on-partial-failure style.
import { createClient } from "npm:@supabase/supabase-js@2";

// sendEmail()/emailShell()/ctaButton()/buildLawyerApplicationApprovedEmail()
// below are inlined from supabase/functions/_shared/sendEmail.ts — same
// cross-function-import gotcha as every other caller (see
// stripe-webhook/index.ts's header comment). _shared/sendEmail.ts stays the
// canonical reference copy; keep both in sync by hand.

type Action = "create" | "provision" | "deactivate" | "reactivate" | "approve_application" | "reject_application" | "get_applicant_email";

interface RequestBody {
  action?: Action;
  payload?: {
    name?: string;
    email?: string;
    specialization?: string[];
    jurisdictions?: string[];
    languages?: string[];
    lawyerId?: string;
    applicationId?: string;
    authUserId?: string;
  };
}

const ACTIONS: Action[] = ["create", "provision", "deactivate", "reactivate", "approve_application", "reject_application", "get_applicant_email"];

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

// ─── Inlined from _shared/sendEmail.ts (see header comment) ───────────────

async function sendEmail({ to, subject, html }: { to: string; subject: string; html: string }): Promise<void> {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) {
    console.error(`[sendEmail] RESEND_API_KEY is not set — skipping send of "${subject}" to ${to}.`);
    return;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: "JurisWoo <no-reply@email.juriswoo.my>", to, subject, html }),
    });
    if (!res.ok) {
      const bodyText = await res.text().catch(() => "");
      console.error(`[sendEmail] Resend send failed (${res.status}) for "${subject}" to ${to}: ${bodyText.slice(0, 500)}`);
    }
  } catch (err) {
    console.error(`[sendEmail] Resend send threw for "${subject}" to ${to}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

const APP_ORIGIN = "https://www.juriswoo.my";
const LOGIN_URL = `${APP_ORIGIN}/login`;

function emailShell(bodyHtml: string, footerNote: string): string {
  return `<!doctype html>
<html lang="fr"><body style="margin:0;padding:0;background:#e8eaee;font-family:Georgia,'Times New Roman',serif;color:#1E293B;">
<div style="max-width:640px;margin:0 auto;background:#ffffff;">
  <div style="background:#0A1C30;padding:24px 32px;text-align:left;">
    <span style="font-family:Georgia,serif;font-size:26px;color:#ffffff;">Juris<em style="color:#CAA368;font-style:italic;">Woo</em></span>
  </div>
  <div style="padding:32px;font-size:15px;line-height:1.65;color:#1E293B;">
    ${bodyHtml}
    <p style="margin-top:26px;">Merci de votre confiance,</p>
    <p style="font-family:Georgia,serif;color:#0A1C30;font-style:italic;font-size:15.5px;">L'équipe JurisWoo</p>
  </div>
  <div style="background:#0A1C30;color:rgba(255,255,255,.7);padding:28px 32px;font-size:12.5px;font-family:Arial,sans-serif;line-height:1.6;">
    <div style="font-family:Georgia,serif;color:#ffffff;font-size:20px;margin-bottom:10px;">Juris<em style="color:#CAA368;font-style:italic;">Woo</em></div>
    <p style="margin:0;">Point d'entrée unique pour vos projets juridiques et internationaux.<br/>
    <a href="https://juriswoo.com" style="color:#CAA368;text-decoration:none;">juriswoo.com</a></p>
    <div style="border-top:1px solid rgba(255,255,255,.15);margin-top:16px;padding-top:14px;color:rgba(255,255,255,.5);font-size:11.5px;">
      ${footerNote}
    </div>
  </div>
</div>
</body></html>`;
}

function ctaButton(href: string, label: string): string {
  return `<p style="text-align:center;margin:26px 0 12px;"><a href="${href}" style="display:inline-block;background:#CAA368;color:#0A1C30;padding:14px 28px;font-family:Arial,sans-serif;font-size:13px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;border-radius:2px;text-decoration:none;">${label}</a></p>`;
}

function buildLawyerApplicationApprovedEmail(opts: { lawyerFirstName: string }): { subject: string; html: string } {
  const subject = "Votre candidature a été approuvée — Bienvenue chez JurisWoo";
  const body = `
    <h2 style="font-family:Georgia,serif;color:#0A1C30;font-size:24px;font-weight:500;margin:0 0 14px;">Bienvenue dans le réseau JurisWoo, ${opts.lawyerFirstName}.</h2>
    <p style="margin:0 0 14px;">Bonne nouvelle : votre candidature pour rejoindre notre réseau d'avocats certifiés a été <b style="color:#0A1C30;">approuvée</b>. Votre espace juriste est désormais actif — vous pouvez vous connecter dès maintenant pour commencer à recevoir des dossiers.</p>
    ${ctaButton(LOGIN_URL, "Me connecter →")}
  `;
  return {
    subject,
    html: emailShell(
      body,
      "Vous recevez cet email suite à l'approbation de votre candidature d'avocat sur juriswoo.com.",
    ),
  };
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

  if (action === "get_applicant_email") {
    const { authUserId } = payload;
    if (!authUserId) return json({ error: "payload.authUserId is required" }, 400);
    const { data: authUser, error: authError } = await admin.auth.admin.getUserById(authUserId);
    if (authError || !authUser?.user?.email) {
      return json({ error: authError?.message ?? "Could not resolve this account" }, 500);
    }
    return json({ email: authUser.user.email });
  }

  if (action === "approve_application") {
    const { applicationId } = payload;
    if (!applicationId) return json({ error: "payload.applicationId is required" }, 400);

    const { data: application, error: fetchError } = await admin
      .from("lawyer_applications")
      .select("id, auth_user_id, full_name, specializations, jurisdictions, bar_registration_number, status")
      .eq("id", applicationId)
      .maybeSingle();
    if (fetchError) return json({ error: fetchError.message }, 500);
    if (!application) return json({ error: "Application not found" }, 404);
    if (application.status !== "pending") {
      return json({ error: `This application is already ${application.status}` }, 409);
    }

    // auth.users isn't exposed via the client-side REST API at all, so this
    // is the one piece of the approval flow that genuinely needs the
    // service role — everything else (reading the application, inserting
    // the lawyers row) admin already has direct RLS access to.
    const { data: authUser, error: authError } = await admin.auth.admin.getUserById(application.auth_user_id);
    if (authError || !authUser?.user?.email) {
      return json({ error: authError?.message ?? "Could not resolve the applicant's account" }, 500);
    }

    const specialization = (application.specializations ?? "")
      .split(",")
      .map((s: string) => s.trim())
      .filter(Boolean);

    const { data: lawyerRow, error: insertError } = await admin
      .from("lawyers")
      .insert({
        auth_user_id: application.auth_user_id,
        name: application.full_name,
        email: authUser.user.email,
        specialization,
        jurisdictions: application.jurisdictions ?? [],
        bar_registration_number: application.bar_registration_number ?? null,
        avatar_initials: initialsFromName(application.full_name),
        status: "active",
        created_by: caller.email ?? "admin",
      })
      .select("id")
      .single();
    if (insertError || !lawyerRow) {
      return json({ error: insertError?.message ?? "Failed to create lawyer record" }, 500);
    }

    const { error: updateError } = await admin
      .from("lawyer_applications")
      .update({ status: "approved", reviewed_by: caller.id, reviewed_at: new Date().toISOString() })
      .eq("id", applicationId);
    if (updateError) {
      // Roll back the just-created lawyers row so approval isn't half-applied.
      await admin.from("lawyers").delete().eq("id", lawyerRow.id);
      return json({ error: updateError.message }, 500);
    }

    // Best-effort notification, sent after the real approval already
    // succeeded — same failure contract as every other email in this
    // project: sendEmail() never throws, so a Resend outage or missing API
    // key can't roll back or block an approval that has already happened.
    const { subject, html } = buildLawyerApplicationApprovedEmail({
      lawyerFirstName: application.full_name.split(" ")[0] || application.full_name,
    });
    await sendEmail({ to: authUser.user.email, subject, html });

    return json({ ok: true, lawyerId: lawyerRow.id });
  }

  if (action === "reject_application") {
    const { applicationId } = payload;
    if (!applicationId) return json({ error: "payload.applicationId is required" }, 400);

    const { data: application, error: fetchError } = await admin
      .from("lawyer_applications")
      .select("id, status")
      .eq("id", applicationId)
      .maybeSingle();
    if (fetchError) return json({ error: fetchError.message }, 500);
    if (!application) return json({ error: "Application not found" }, 404);
    if (application.status !== "pending") {
      return json({ error: `This application is already ${application.status}` }, 409);
    }

    // Deliberate choice (flagged in the phase report): the auth account
    // itself is left alone, not banned — a rejected applicant can still
    // authenticate, but resolves to no role (no lawyers row is ever
    // created for a rejected application), so the login/route-guard layer
    // shows them their rejected status rather than any workspace. Simpler
    // and less destructive than banning; matches the "your call" framing
    // in the phase spec. Admin can still deactivate later via the existing
    // lawyers-table mechanism if a real lawyers row is ever created for them.
    const { error: updateError } = await admin
      .from("lawyer_applications")
      .update({ status: "rejected", reviewed_by: caller.id, reviewed_at: new Date().toISOString() })
      .eq("id", applicationId);
    if (updateError) return json({ error: updateError.message }, 500);

    return json({ ok: true });
  }

  return json({ error: "Unhandled action" }, 400);
});
