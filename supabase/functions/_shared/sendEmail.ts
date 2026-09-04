// Phase 18: transactional emails via Resend's HTTP API (not SMTP — a
// direct API call is simpler for one-off custom sends than managing an
// SMTP client in Deno). Canonical reference copy — inlined into every
// caller (stripe-webhook/index.ts, document-transition/index.ts)
// because the Supabase MCP deploy tool's bundler can't resolve relative
// `_shared` imports across functions at deploy time (same gotcha as
// generationCore.ts). Keep this file as the source of truth when
// editing the email logic; copy changes into every inlined caller by
// hand.
//
// Sender is the verified domain address (`no-reply@email.juriswoo.my`),
// not the Resend sandbox address (`onboarding@resend.dev`). The sandbox
// address only delivers to the email the Resend account itself is
// registered under — every other recipient gets a 403. Do not revert to
// it.
//
// Failure contract: sendEmail() must NEVER throw. A failed send is
// logged (visible in Supabase function logs) and swallowed — it must
// never block or roll back the real action it's attached to (payment
// confirmation, lawyer assignment, delivery).

export async function sendEmail({ to, subject, html }: { to: string; subject: string; html: string }): Promise<void> {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) {
    console.error(`[sendEmail] RESEND_API_KEY is not set — skipping send of "${subject}" to ${to}.`);
    return;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "JurisWoo <no-reply@email.juriswoo.my>",
        to,
        subject,
        html,
      }),
    });
    if (!res.ok) {
      const bodyText = await res.text().catch(() => "");
      console.error(`[sendEmail] Resend send failed (${res.status}) for "${subject}" to ${to}: ${bodyText.slice(0, 500)}`);
    }
  } catch (err) {
    // Network/fetch-level failure — same contract: log and continue.
    console.error(`[sendEmail] Resend send threw for "${subject}" to ${to}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

// ─── Shared display helpers ────────────────────────────────────────────────

// Deterministic, stable-per-document display reference (not a stored
// column — none exists yet). Format matches the confirmed mockup:
// JW-YYYY-MM-NNNN. Not sequential, just a stable 4-digit projection of
// the document's own uuid, so the same document always shows the same
// reference across all three emails without a schema change.
export function buildRefDossier(documentId: string, createdAt: string): string {
  const d = new Date(createdAt);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const num = (parseInt(documentId.replace(/-/g, "").slice(0, 8), 16) % 9000) + 1000;
  return `JW-${yyyy}-${mm}-${num}`;
}

export function formatPriceEUR(cents: number | null): string {
  if (cents === null) return "—";
  return (cents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const APP_ORIGIN = "https://juris-woo.vercel.app";
export const DASHBOARD_DOCUMENTS_URL = `${APP_ORIGIN}/dashboard/documents`;
export const LOGIN_URL = `${APP_ORIGIN}/login`;

// ─── Email frame (shared header/footer chrome, matching the confirmed
// juriswoo-emails-transactionnels.html mockup's navy/gold identity) ────────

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

// ─── E1 — Order confirmation ───────────────────────────────────────────────

export function buildOrderConfirmationEmail(opts: {
  clientFirstName: string;
  documentTitle: string;
  jurisdiction: string;
  refDossier: string;
  priceTotal: string;
}): { subject: string; html: string } {
  const subject = `Votre document est en préparation — Réf. ${opts.refDossier}`;
  const body = `
    <h2 style="font-family:Georgia,serif;color:#0A1C30;font-size:24px;font-weight:500;margin:0 0 14px;">Merci, ${opts.clientFirstName} — votre commande est confirmée.</h2>
    <p style="margin:0 0 14px;">Nous avons bien reçu votre commande et le paiement. Votre document est en cours de préparation technique. Une fois prêt, vous pourrez le télécharger depuis votre espace client — et demander à tout moment une vérification par un juriste inscrit si vous souhaitez une assurance supplémentaire.</p>
    ${box(
      "Récapitulatif de commande",
      `<b style="color:#0A1C30;">${opts.documentTitle}</b> · ${opts.jurisdiction}<br/>
       Référence dossier : <b style="color:#0A1C30;">${opts.refDossier}</b>`,
    )}
    <div style="background:#ffffff;border:1px solid #E8E2D3;border-radius:2px;margin:18px 0;">
      <div style="display:flex;justify-content:space-between;padding:12px 20px;border-bottom:1px solid #E8E2D3;font-size:14.5px;color:#41506A;font-family:Arial,sans-serif;"><span>Document + génération technique</span><b style="color:#0A1C30;">Inclus</b></div>
      <div style="display:flex;justify-content:space-between;padding:12px 20px;border-bottom:1px solid #E8E2D3;font-size:14.5px;color:#41506A;font-family:Arial,sans-serif;"><span>Livraison Word + PDF</span><b style="color:#0A1C30;">Incluse</b></div>
      <div style="display:flex;justify-content:space-between;padding:12px 20px;border-bottom:1px solid #E8E2D3;font-size:14.5px;color:#41506A;font-family:Arial,sans-serif;"><span>1 modification mineure sous 7 jours</span><b style="color:#0A1C30;">Incluse</b></div>
      <div style="background:#FBF9F4;padding:16px 20px;display:flex;justify-content:space-between;align-items:center;font-family:Georgia,serif;color:#0A1C30;font-size:20px;border-top:2px solid #CAA368;"><span>Montant payé</span><b>${opts.priceTotal} €</b></div>
    </div>
    <h3 style="font-family:Georgia,serif;color:#0A1C30;font-size:17px;font-weight:600;margin:22px 0 8px;">Ce qui va se passer maintenant</h3>
    <ul style="list-style:none;padding:0;margin:16px 0;">
      <li style="padding:10px 0;font-size:14px;"><b style="color:#0A1C30;font-family:Georgia,serif;">✓ Génération technique du document</b><br/><small style="color:#7B8698;font-family:Arial,sans-serif;font-size:12px;">Immédiat · Terminée</small></li>
      <li style="padding:10px 0;font-size:14px;"><b style="color:#0A1C30;font-family:Georgia,serif;">○ Document disponible dans votre espace client</b><br/><small style="color:#7B8698;font-family:Arial,sans-serif;font-size:12px;">Sous quelques instants</small></li>
    </ul>
    ${ctaButton(DASHBOARD_DOCUMENTS_URL, "Suivre ma commande →")}
  `;
  return { subject, html: emailShell(body, "Vous recevez cet email suite à votre commande sur juriswoo.com. La vérification par un juriste, lorsqu'elle est demandée, porte sur le périmètre de la mission confiée et ne constitue pas une garantie générale applicable à toutes les situations.") };
}

// ─── E2 — Verification started ─────────────────────────────────────────────

export function buildVerificationStartedEmail(opts: {
  clientFirstName: string;
  documentTitle: string;
  refDossier: string;
  lawyerName: string;
  lawyerQualite: string;
  lawyerSpecialites: string | null;
}): { subject: string; html: string } {
  const subject = `Un juriste examine votre document — Réf. ${opts.refDossier}`;
  const body = `
    <h2 style="font-family:Georgia,serif;color:#0A1C30;font-size:24px;font-weight:500;margin:0 0 14px;">Un juriste examine votre document.</h2>
    <p style="margin:0 0 14px;">Bonjour ${opts.clientFirstName},</p>
    <p style="margin:0 0 14px;">Votre document <b style="color:#0A1C30;">${opts.documentTitle}</b> a été attribué à un juriste de notre réseau, qui vient de commencer sa vérification.</p>
    ${box(
      "Juriste attribué",
      `<b style="color:#0A1C30;">${opts.lawyerName}</b>${opts.lawyerQualite ? ` — ${opts.lawyerQualite}` : ""}${opts.lawyerSpecialites ? `<br/>Spécialités : ${opts.lawyerSpecialites}` : ""}`,
    )}
    <p style="margin:0 0 14px;">La vérification porte sur <b>quatre points</b> :</p>
    <ul style="padding-left:20px;margin:8px 0 16px;">
      <li style="margin-bottom:8px;"><b style="color:#0A1C30;">Conformité au droit applicable</b> dans la juridiction que vous avez sélectionnée</li>
      <li style="margin-bottom:8px;"><b style="color:#0A1C30;">Cohérence des clauses</b> entre elles et absence de contradictions</li>
      <li style="margin-bottom:8px;"><b style="color:#0A1C30;">Adaptation à votre situation</b> (forme juridique, secteur, objet de la mission)</li>
      <li style="margin-bottom:8px;"><b style="color:#0A1C30;">Points de vigilance</b> à porter à votre attention avant signature</li>
    </ul>
    ${box("Livraison", `Vous serez notifié par email dès que la vérification sera terminée et le document disponible dans votre espace client.`, true)}
    ${ctaButton(DASHBOARD_DOCUMENTS_URL, "Suivre mon dossier →")}
  `;
  return { subject, html: emailShell(body, "Email envoyé automatiquement lors du démarrage de la vérification juridique. Le juriste intervient dans le cadre de sa propre mission et sous sa propre responsabilité professionnelle.") };
}

// ─── E3 — Delivery ──────────────────────────────────────────────────────────

export function buildDeliveryEmail(opts: {
  clientFirstName: string;
  documentTitle: string;
  lawyerName: string;
  vigilanceNote: string | null;
}): { subject: string; html: string } {
  const subject = `Votre document est prêt — vérifié et signé`;
  const vigilanceBlock = opts.vigilanceNote
    ? `<div style="background:#ffffff;border:1px solid #E8E2D3;border-radius:2px;padding:20px 24px;margin:18px 0;">
        <h3 style="font-family:Georgia,serif;color:#0A1C30;font-size:17px;font-weight:600;margin:0 0 8px;">Points de vigilance identifiés par le juriste</h3>
        <p style="color:#41506A;font-size:14px;white-space:pre-wrap;margin:6px 0 0;">${opts.vigilanceNote}</p>
      </div>`
    : "";
  const body = `
    <h2 style="font-family:Georgia,serif;color:#0A1C30;font-size:24px;font-weight:500;margin:0 0 14px;">Votre document est prêt — <span style="color:#CAA368;font-style:italic;">vérifié et signé.</span></h2>
    <p style="margin:0 0 14px;">Bonjour ${opts.clientFirstName},</p>
    <p style="margin:0 0 14px;">Excellente nouvelle : votre <b style="color:#0A1C30;">${opts.documentTitle}</b> vient d'être vérifié par ${opts.lawyerName} et livré dans votre espace client. Vous pouvez dès à présent télécharger votre document (Word et PDF) depuis votre tableau de bord.</p>
    ${ctaButton(DASHBOARD_DOCUMENTS_URL, "Télécharger mon document →")}
    ${vigilanceBlock}
    ${box(
      "Modification mineure — offerte",
      `Vous disposez de <b>7 jours</b> à compter de cet email pour demander <b>une modification mineure</b> (correction d'une donnée, ajustement d'un montant, ajout d'un signataire) depuis votre espace client. Au-delà, une nouvelle commande sera nécessaire.`,
    )}
  `;
  return { subject, html: emailShell(body, `Le document a été vérifié par ${opts.lawyerName} dans le cadre de sa propre mission et sous sa propre responsabilité professionnelle. La vérification porte sur le périmètre confié et ne constitue pas une garantie générale applicable à toutes les situations.`) };
}

// ─── E4 — Legal Monitoring: new alert published ────────────────────────────

const DASHBOARD_MONITORING_URL = `${APP_ORIGIN}/dashboard/monitoring`;

const SEVERITY_LABEL_FR: Record<string, string> = {
  high: "Impact élevé",
  monitor: "À surveiller",
  info: "Information",
};

export function buildAlertPublishedEmail(opts: {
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

// ─── E5 — Lawyer application approved ──────────────────────────────────────

export function buildLawyerApplicationApprovedEmail(opts: { lawyerFirstName: string }): { subject: string; html: string } {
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
