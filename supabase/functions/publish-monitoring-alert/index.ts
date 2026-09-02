// Phase 24 (Legal Monitoring): admin-only. Publishes one alert to one or
// more clients and emails each of them. No automation — every alert is
// written by an admin through this endpoint, never generated.
//
// sendEmail()/buildAlertPublishedEmail() below are inlined from
// supabase/functions/_shared/sendEmail.ts — same cross-function-import
// gotcha as every other caller (see stripe-webhook/index.ts's header
// comment). _shared/sendEmail.ts stays the canonical reference copy; keep
// both in sync by hand.
import { createClient } from "npm:@supabase/supabase-js@2";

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

const APP_ORIGIN = "https://juris-woo.vercel.app";
const DASHBOARD_MONITORING_URL = `${APP_ORIGIN}/dashboard/monitoring`;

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

function box(title: string, html: string, dark = false): string {
  const bg = dark ? "#0A1C30" : "#F7F4EC";
  const color = dark ? "rgba(255,255,255,.85)" : "#1E293B";
  const titleColor = dark ? "#CAA368" : "#0A1C30";
  return `<div style="background:${bg};border-left:3px solid #CAA368;padding:16px 22px;margin:18px 0;">
    <div style="font-family:Georgia,serif;color:${titleColor};font-weight:700;letter-spacing:.06em;text-transform:uppercase;font-size:12.5px;margin-bottom:6px;">${title}</div>
    <div style="color:${color};font-size:14.5px;">${html}</div>
  </div>`;
}

const SEVERITY_LABEL_FR: Record<string, string> = {
  high: "Impact élevé",
  monitor: "À surveiller",
  info: "Information",
};

function buildAlertPublishedEmail(opts: {
  clientFirstName: string;
  severity: "high" | "monitor" | "info";
  title: string;
  description: string;
  impact: string | null;
  recommendedAction: string | null;
}): { subject: string; html: string } {
  const subject = `Nouvelle alerte de veille juridique — ${opts.title}`;
  const extra = opts.impact || opts.recommendedAction
    ? `${box(
        "Détails",
        `${opts.impact ? `<b style="color:#0A1C30;">Impact :</b> ${opts.impact}<br/>` : ""}${
          opts.recommendedAction ? `<b style="color:#0A1C30;">Action recommandée :</b> ${opts.recommendedAction}` : ""
        }`,
      )}`
    : "";
  const body = `
    <h2 style="font-family:Georgia,serif;color:#0A1C30;font-size:24px;font-weight:500;margin:0 0 14px;">Une nouvelle alerte concerne votre dossier.</h2>
    <p style="margin:0 0 14px;">Bonjour ${opts.clientFirstName},</p>
    <p style="margin:0 0 14px;">Notre équipe vient de publier une nouvelle alerte de veille juridique pour votre compte.</p>
    ${box(SEVERITY_LABEL_FR[opts.severity] ?? opts.severity, `<b style="color:#0A1C30;">${opts.title}</b><br/>${opts.description}`, opts.severity === "high")}
    ${extra}
    ${ctaButton(DASHBOARD_MONITORING_URL, "Voir ma veille juridique →")}
  `;
  return {
    subject,
    html: emailShell(
      body,
      "Vous recevez cet email dans le cadre de votre abonnement Veille juridique JurisWoo. Cette alerte est fournie à titre d'information et ne constitue pas une consultation juridique individualisée.",
    ),
  };
}

// ─── Endpoint ───────────────────────────────────────────────────────────

const SEVERITIES = ["high", "monitor", "info"] as const;
type Severity = (typeof SEVERITIES)[number];

interface RequestBody {
  clientIds?: string[];
  severity?: Severity;
  title?: string;
  description?: string;
  impact?: string;
  recommendedAction?: string;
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

  const { clientIds, severity, title, description, impact, recommendedAction } = body;
  if (!clientIds || !Array.isArray(clientIds) || clientIds.length === 0) {
    return json({ error: "clientIds must be a non-empty array" }, 400);
  }
  if (!severity || !SEVERITIES.includes(severity)) return json({ error: "Invalid severity" }, 400);
  if (!title?.trim()) return json({ error: "title is required" }, 400);
  if (!description?.trim()) return json({ error: "description is required" }, 400);

  const admin = createClient(supabaseUrl, serviceKey);

  const rows = clientIds.map(clientId => ({
    client_id: clientId,
    severity,
    title: title.trim(),
    description: description.trim(),
    impact: impact?.trim() || null,
    recommended_action: recommendedAction?.trim() || null,
  }));

  const { data: inserted, error: insertError } = await admin.from("monitoring_alerts").insert(rows).select("id, client_id");
  if (insertError) return json({ error: insertError.message }, 500);

  const { data: profiles } = await admin
    .from("profiles")
    .select("id, name, email")
    .in("id", clientIds)
    .returns<{ id: string; name: string; email: string }[]>();

  const profileById = new Map((profiles ?? []).map(p => [p.id, p]));

  for (const clientId of clientIds) {
    const profile = profileById.get(clientId);
    if (!profile?.email) {
      console.error(`[publish-monitoring-alert] Skipping email — no profile/email found for client ${clientId}.`);
      continue;
    }
    const { subject, html } = buildAlertPublishedEmail({
      clientFirstName: (profile.name || "").split(" ")[0] || profile.name || "",
      severity,
      title: title.trim(),
      description: description.trim(),
      impact: impact?.trim() || null,
      recommendedAction: recommendedAction?.trim() || null,
    });
    await sendEmail({ to: profile.email, subject, html });
  }

  return json({ ok: true, published: inserted?.length ?? rows.length });
});
