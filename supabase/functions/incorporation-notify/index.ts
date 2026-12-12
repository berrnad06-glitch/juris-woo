// Mails au client du parcours « Créer mon entreprise » quand JurisWoo valide
// une étape du suivi ou dépose l'extrait Kbis dans son espace.
// Appelé par l'admin (AdminCreationCase) juste après l'enregistrement.
// Réservé aux administrateurs. sendEmail() est recopié de
// _shared/sendEmail.ts (même contrainte de déploiement que les autres
// fonctions) : un envoi raté est journalisé, jamais bloquant.
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function sendEmail({ to, subject, html }: { to: string; subject: string; html: string }): Promise<boolean> {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) {
    console.error(`[incorporation-notify] RESEND_API_KEY is not set — skipping "${subject}" to ${to}.`);
    return false;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: "JurisWoo <no-reply@email.juriswoo.my>", reply_to: "global@juriswoo.com", to, subject, html }),
    });
    if (!res.ok) {
      console.error(`[incorporation-notify] Resend failed (${res.status}) for "${subject}" to ${to}: ${(await res.text().catch(() => "")).slice(0, 500)}`);
      return false;
    }
    return true;
  } catch (err) {
    console.error(`[incorporation-notify] Resend threw for "${subject}" to ${to}: ${err instanceof Error ? err.message : String(err)}`);
    return false;
  }
}

const APP = "https://www.juriswoo.my";
const DOSSIER_URL = `${APP}/dashboard/company`;
const BANNER = `${APP}/email/juriswoo-banniere.jpg`;
const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// Bannière JurisWoo en haut, bloc de signature « Equipe Juriswoo » en bas.
function shell(body: string): string {
  return `<!doctype html><html lang="fr"><body style="margin:0;padding:0;background:#e8eaee;font-family:Arial,Helvetica,sans-serif;color:#1E293B;">
<div style="max-width:640px;margin:0 auto;background:#ffffff;">
  <img src="${BANNER}" alt="JurisWoo" width="640" style="display:block;width:100%;max-width:640px;height:auto;border:0;">
  <div style="padding:32px;font-size:15px;line-height:1.65;">${body}</div>
  <div style="padding:0 32px 28px;font-size:14px;line-height:1.6;color:#41506A;border-top:1px solid #E8E2D3;">
    <p style="margin:18px 0 0;"><b style="color:#0A1C30;">Equipe Juriswoo</b><br>
    Plateforme de création d'entreprise — 8 bis rue Abel, 75012 Paris<br>
    09 72 11 33 44 · <a href="mailto:global@juriswoo.com" style="color:#0A1C30;">global@juriswoo.com</a> · <a href="https://juriswoo.com" style="color:#0A1C30;">juriswoo.com</a></p>
  </div>
</div></body></html>`;
}
const cta = (label: string) =>
  `<p style="text-align:center;margin:26px 0 8px;"><a href="${DOSSIER_URL}" style="display:inline-block;background:#CAA368;color:#0A1C30;padding:14px 28px;font-size:14px;font-weight:700;border-radius:4px;text-decoration:none;">${label}</a></p>`;

// Étapes du suivi (mêmes libellés que SUIVI dans creationMaquette.ts).
const STAGES: Record<number, { t: string; d: string }> = {
  1: { t: "Société en formation", d: "Un juriste JurisWoo vérifie vos statuts, vos pièces et vos informations." },
  2: { t: "Mandat contresigné par JurisWoo", d: "Votre mandat est désormais signé par les deux parties. JurisWoo peut accomplir les formalités en votre nom." },
  3: { t: "Annonce légale publiée", d: "L'avis de constitution de votre société a été publié. L'attestation de parution est disponible dans votre espace." },
  4: { t: "Dossier déposé au guichet unique (INPI)", d: "Votre dossier d'immatriculation a été déposé. Les synthèses du guichet unique sont disponibles dans votre espace." },
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "Missing Authorization header" }, 401);

  const url = Deno.env.get("SUPABASE_URL")!;
  const caller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
  const { data: u, error: uErr } = await caller.auth.getUser();
  if (uErr || !u?.user) return json({ error: "Invalid session" }, 401);
  if ((u.user.user_metadata as Record<string, unknown> | null)?.["role"] !== "admin") return json({ error: "Forbidden — admin only" }, 403);

  let body: { requestId?: string; event?: string; stage?: number };
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON body" }, 400); }
  if (!body.requestId || (body.event !== "stage" && body.event !== "kbis")) return json({ error: "requestId and event (stage | kbis) are required" }, 400);

  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: row, error } = await admin
    .from("company_incorporation_requests")
    .select("id, answers, payment_status, profiles!client_id(name, email)")
    .eq("id", body.requestId)
    .maybeSingle();
  if (error) return json({ error: error.message }, 500);
  if (!row) return json({ error: "Incorporation request not found" }, 404);
  const r = row as unknown as { answers: Record<string, string> | null; payment_status: string; profiles: { name: string; email: string } | null };
  const to = r.profiles?.email;
  if (!to) return json({ error: "Client email not found" }, 404);

  let denom = "";
  try { denom = String(JSON.parse(r.answers?.["mk"] ?? "{}")?.soc?.denom ?? ""); } catch { denom = ""; }
  const soc = denom ? esc(denom) : "votre société";
  const first = esc((r.profiles?.name ?? "").trim().split(/\s+/)[0] ?? "");
  const hello = `<p style="margin:0 0 14px;">Bonjour${first ? " " + first : ""},</p>`;

  let subject: string, html: string;
  if (body.event === "kbis") {
    const paid = r.payment_status === "paid";
    subject = `Votre extrait Kbis est prêt${denom ? " — " + denom : ""}`;
    html = shell(`<h2 style="color:#0A1C30;font-size:23px;margin:0 0 14px;">Votre extrait Kbis est prêt 🎉</h2>${hello}
      <p style="margin:0 0 14px;">Bonne nouvelle : ${soc} est immatriculée. JurisWoo a reçu l'extrait Kbis du greffe et l'a déposé dans votre espace client.</p>
      ${paid
        ? `<p style="margin:0 0 14px;">Vous pouvez dès maintenant le télécharger depuis l'étape « Suivi du dossier ».</p>${cta("Télécharger mon Kbis")}`
        : `<p style="margin:0 0 14px;">Pour le télécharger, il vous reste à régler le solde des honoraires depuis l'étape « Suivi du dossier ».</p>${cta("Régler le solde et recevoir mon Kbis")}`}
      <p style="margin:18px 0 0;">Félicitations pour la création de votre société, et merci de votre confiance.</p>`);
  } else {
    const st = STAGES[Number(body.stage)];
    if (!st) return json({ error: "Unknown stage" }, 400);
    subject = `Votre dossier avance : ${st.t}${denom ? " — " + denom : ""}`;
    const balance = Number(body.stage) === 4 && r.payment_status !== "paid"
      ? `<p style="margin:0 0 14px;">Prochaine étape : dès réception, JurisWoo déposera votre extrait Kbis dans votre espace. Vous pouvez déjà régler le solde des honoraires depuis l'étape « Suivi du dossier ».</p>`
      : "";
    html = shell(`<h2 style="color:#0A1C30;font-size:23px;margin:0 0 14px;">Étape validée : ${esc(st.t)}</h2>${hello}
      <p style="margin:0 0 14px;">L'équipe JurisWoo vient de valider une nouvelle étape de la création de ${soc}.</p>
      <div style="background:#F7F4EC;border-left:3px solid #CAA368;padding:14px 20px;margin:16px 0;"><b style="color:#0A1C30;">${esc(st.t)}</b><br>${esc(st.d)}</div>
      ${balance}${cta("Suivre mon dossier")}`);
  }

  const sent = await sendEmail({ to, subject, html });
  return json({ ok: true, sent });
});
