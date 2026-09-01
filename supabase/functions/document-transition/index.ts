// Phase 4: single action-based entry point for every document_requests
// status transition (assign/approve/reject/escalate/deliver) plus the two
// field edits (updateDraft/updateReviewNotes) that ride along with review.
//
// R3 (simplified): `requestReview` (client-only, generated -> review_requested,
// availability-checked against document_catalog.professional_review_available)
// is the one review-entry piece that survives — review is included free in
// the document's price, not separately priced by the lawyer, so the
// setReviewFee/declineReview/markPayout actions and the review_priced/
// review_declined statuses this function originally also handled were
// removed (see the client's pricing clarification, R3 Simplification
// prompt). `assign` now sends a review_requested document straight to
// in_review, same as submitted/escalated — there's no price-setting step
// to wait for anymore, so the existing Phase 4 approve/reject/escalate/
// deliver pipeline takes over immediately and completely unchanged.
//
// Phase 17: `updateVigilanceNote` (lawyer-only field edit, same shape as
// updateReviewNotes but writes the client-visible vigilance_note column
// instead of the internal-only review_notes) and `requestMinorRevision`
// (client-only, delivered -> in_review, gated on a 7-day window +
// one-time-use — see the business-rule check below) round out the
// document-detail timeline feature.
//
// Runs with the service role — this is the ONLY place allowed to write to
// document_requests/status_history for these actions. Phase 3's client/
// lawyer/admin RLS policies stay in place as the safety net if this
// function is ever bypassed, but the frontend always goes through here so
// ownership checks and "every transition gets an audit row" are enforced
// in one spot instead of trusted to every call site separately.
//
// Phase 18: sendEmail()/buildRefDossier()/buildVerificationStartedEmail()/
// buildDeliveryEmail() below are inlined from
// supabase/functions/_shared/sendEmail.ts, same cross-function-import
// gotcha as generate-document's inlined generationCore.ts.
// _shared/sendEmail.ts stays in the repo as the canonical reference copy.
//
// Phase 19: requestMinorRevision now requires payload.note ("what would
// you like changed") and stores it into the new minor_revision_note
// column via apply_document_transition's p_set_minor_revision_note/
// p_minor_revision_note params — lets the lawyer see a specific,
// narrow ask instead of a document indistinguishable from a fresh
// review request. The existing 7-day/one-time gating below is untouched.
import { createClient } from "npm:@supabase/supabase-js@2";

// ─── Inlined from _shared/sendEmail.ts (see comment above) ────────────────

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

function buildRefDossier(documentId: string, createdAt: string): string {
  const d = new Date(createdAt);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const num = (parseInt(documentId.replace(/-/g, "").slice(0, 8), 16) % 9000) + 1000;
  return `JW-${yyyy}-${mm}-${num}`;
}

const DASHBOARD_DOCUMENTS_URL = "https://juris-woo.vercel.app/dashboard/documents";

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

function buildVerificationStartedEmail(opts: {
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
  return {
    subject,
    html: emailShell(body, "Email envoyé automatiquement lors du démarrage de la vérification juridique. Le juriste intervient dans le cadre de sa propre mission et sous sa propre responsabilité professionnelle."),
  };
}

function buildDeliveryEmail(opts: {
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
  return {
    subject,
    html: emailShell(body, `Le document a été vérifié par ${opts.lawyerName} dans le cadre de sa propre mission et sous sa propre responsabilité professionnelle. La vérification porte sur le périmètre confié et ne constitue pas une garantie générale applicable à toutes les situations.`),
  };
}

interface EmailDocRow {
  id: string;
  client_id: string;
  document_type: string;
  created_at: string;
  vigilance_note: string | null;
}

interface EmailLawyerRow {
  name: string;
  specialization: string[] | null;
  jurisdictions: string[] | null;
}

async function sendVerificationStartedEmail(
  admin: ReturnType<typeof createClient>,
  doc: EmailDocRow,
  lawyerId: string,
): Promise<void> {
  const [{ data: profile }, { data: lawyer }] = await Promise.all([
    admin.from("profiles").select("name, email").eq("id", doc.client_id).maybeSingle<{ name: string; email: string }>(),
    admin.from("lawyers").select("name, specialization, jurisdictions").eq("id", lawyerId).maybeSingle<EmailLawyerRow>(),
  ]);
  if (!profile?.email) {
    console.error(`[document-transition] Skipping verification-started email for document ${doc.id} — no profile/email found for client ${doc.client_id}.`);
    return;
  }
  // Both fields are omitted from the email entirely when the lawyer's
  // real record has nothing set — no invented default ("Droit des
  // affaires" was a fabricated fallback previously shown even when the
  // lawyer had zero specializations on file; removed).
  const lawyerName = lawyer?.name ?? "Un juriste de notre réseau";
  const jurisdictions = (lawyer?.jurisdictions ?? []).join(", ");
  const specialites = (lawyer?.specialization ?? []).join(", ");
  const { subject, html } = buildVerificationStartedEmail({
    clientFirstName: (profile.name || "").split(" ")[0] || profile.name || "",
    documentTitle: doc.document_type,
    refDossier: buildRefDossier(doc.id, doc.created_at),
    lawyerName,
    lawyerQualite: jurisdictions ? `Juriste inscrit — ${jurisdictions}` : "Juriste inscrit",
    lawyerSpecialites: specialites || null,
  });
  await sendEmail({ to: profile.email, subject, html });
}

async function sendDeliveryEmail(
  admin: ReturnType<typeof createClient>,
  doc: EmailDocRow,
  lawyerId: string | null,
): Promise<void> {
  const [{ data: profile }, lawyerResult] = await Promise.all([
    admin.from("profiles").select("name, email").eq("id", doc.client_id).maybeSingle<{ name: string; email: string }>(),
    lawyerId
      ? admin.from("lawyers").select("name").eq("id", lawyerId).maybeSingle<{ name: string }>()
      : Promise.resolve({ data: null }),
  ]);
  if (!profile?.email) {
    console.error(`[document-transition] Skipping delivery email for document ${doc.id} — no profile/email found for client ${doc.client_id}.`);
    return;
  }
  const lawyerName = lawyerResult.data?.name ?? "notre juriste";
  const { subject, html } = buildDeliveryEmail({
    clientFirstName: (profile.name || "").split(" ")[0] || profile.name || "",
    documentTitle: doc.document_type,
    lawyerName,
    vigilanceNote: doc.vigilance_note,
  });
  await sendEmail({ to: profile.email, subject, html });
}

type Action =
  | "assign"
  | "approve"
  | "reject"
  | "escalate"
  | "deliver"
  | "updateDraft"
  | "updateReviewNotes"
  | "requestReview"
  | "updateVigilanceNote"
  | "requestMinorRevision";

interface RequestBody {
  documentId?: string;
  action?: Action;
  payload?: {
    lawyerId?: string;
    draftText?: string;
    reviewNotes?: string;
    reason?: string;
    vigilanceNote?: string;
    note?: string;
  };
}

const ACTIONS: Action[] = [
  "assign",
  "approve",
  "reject",
  "escalate",
  "deliver",
  "updateDraft",
  "updateReviewNotes",
  "requestReview",
  "updateVigilanceNote",
  "requestMinorRevision",
];

// Explicit transition graph — only the status-changing actions appear
// here. updateDraft/updateReviewNotes/updateVigilanceNote are field
// edits, not transitions: they leave `status` untouched (handled below
// by falling back to the document's current status). `assign` is
// handled separately below since it accepts more than one `from` status
// but always targets the same `to` status regardless of which one it
// came from.
const TRANSITIONS: Partial<Record<Action, { from: string[]; to: string }>> = {
  approve: { from: ["in_review"], to: "approved" },
  reject: { from: ["in_review"], to: "rejected" },
  escalate: { from: ["in_review"], to: "escalated" },
  deliver: { from: ["approved"], to: "delivered" },
  requestReview: { from: ["generated"], to: "review_requested" },
  // Routes back to the same assigned lawyer (no p_set_assigned_lawyer
  // flag passed, so assigned_lawyer_id is left untouched) — reuses the
  // existing in_review pipeline (updateDraft, approve/reject/escalate/
  // deliver) rather than a new status just for revisions.
  requestMinorRevision: { from: ["delivered"], to: "in_review" },
};

const MINOR_REVISION_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

const ASSIGN_FROM = ["submitted", "escalated", "review_requested"];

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

  // Resolve the caller's identity from their own JWT — never trust a
  // client-supplied user id or role.
  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userError } = await callerClient.auth.getUser();
  if (userError || !userData?.user) return json({ error: "Invalid session" }, 401);

  const caller = userData.user;
  const role = (caller.user_metadata as Record<string, unknown> | null)?.["role"];

  let body: RequestBody;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }

  const { documentId, action, payload = {} } = body;
  if (!documentId || !action) return json({ error: "documentId and action are required" }, 400);
  if (!ACTIONS.includes(action)) return json({ error: "Unknown action" }, 400);

  // Service-role client — only used after every authorization check below
  // has passed. Bypasses RLS by design; this function is the trusted
  // boundary that RLS exists to back up, not the thing RLS constrains.
  const admin = createClient(supabaseUrl, serviceKey);

  const { data: doc, error: docError } = await admin
    .from("document_requests")
    .select("id, client_id, status, assigned_lawyer_id, catalog_id, delivered_at, minor_revision_used, document_type, created_at, vigilance_note")
    .eq("id", documentId)
    .maybeSingle<{
      id: string;
      client_id: string;
      status: string;
      assigned_lawyer_id: string | null;
      catalog_id: string | null;
      delivered_at: string | null;
      minor_revision_used: boolean;
      document_type: string;
      created_at: string;
      vigilance_note: string | null;
    }>();
  if (docError) return json({ error: docError.message }, 500);
  if (!doc) return json({ error: "Document not found" }, 404);

  async function callerIsAssignedLawyer(): Promise<boolean> {
    if (!doc!.assigned_lawyer_id) return false;
    const { data: lawyer } = await admin
      .from("lawyers")
      .select("auth_user_id")
      .eq("id", doc!.assigned_lawyer_id)
      .maybeSingle();
    return !!lawyer && lawyer.auth_user_id === caller.id;
  }

  // --- Authorization (server-side — never trust which buttons the UI showed) ---
  if (action === "assign") {
    if (role !== "admin") return json({ error: "Forbidden — admin only" }, 403);
    if (!payload.lawyerId) return json({ error: "payload.lawyerId is required" }, 400);
  } else if (action === "requestReview" || action === "requestMinorRevision") {
    if (role !== "client") return json({ error: "Forbidden — client only" }, 403);
    if (doc.client_id !== caller.id) return json({ error: "Forbidden — not your document" }, 403);
  } else {
    if (role !== "lawyer") return json({ error: "Forbidden — lawyer only" }, 403);
    if (!(await callerIsAssignedLawyer())) {
      return json({ error: "Forbidden — not the assigned lawyer for this document" }, 403);
    }
  }

  if ((action === "reject" || action === "escalate") && !payload.reason?.trim()) {
    return json({ error: "payload.reason is required for this action" }, 400);
  }

  // Phase 19: a minor revision must say what the client actually wants
  // changed — without this, the returning document looks identical to a
  // fresh review request on the lawyer's side (the bug this phase fixes).
  if (action === "requestMinorRevision" && !payload.note?.trim()) {
    return json({ error: "payload.note is required for this action" }, 400);
  }

  // requestReview additionally requires the matched catalog entry to
  // offer professional review at all.
  if (action === "requestReview") {
    const catalogRow = doc.catalog_id
      ? (
          await admin
            .from("document_catalog")
            .select("professional_review_available")
            .eq("id", doc.catalog_id)
            .maybeSingle<{ professional_review_available: boolean }>()
        ).data
      : null;
    if (!catalogRow?.professional_review_available) {
      return json({ error: "Professional review is not available for this document." }, 409);
    }
  }

  // requestMinorRevision additionally requires the one-time revision to
  // be unused and the document to still be within its 7-day window —
  // checked here (not just left to the TRANSITIONS `from` check below)
  // since 'delivered' alone doesn't capture "already used" or "too late".
  if (action === "requestMinorRevision") {
    if (doc.minor_revision_used) {
      return json({ error: "The one-time minor revision for this document has already been used." }, 409);
    }
    const deliveredAt = doc.delivered_at ? new Date(doc.delivered_at).getTime() : null;
    if (deliveredAt === null || Date.now() - deliveredAt > MINOR_REVISION_WINDOW_MS) {
      return json({ error: "The 7-day window to request a minor revision has closed for this document." }, 409);
    }
  }

  // --- Transition graph validation + target status resolution ---
  let toStatus: string;
  if (action === "assign") {
    if (!ASSIGN_FROM.includes(doc.status)) {
      return json({ error: `Illegal transition: cannot 'assign' a document with status '${doc.status}'` }, 409);
    }
    // review_requested documents go straight to in_review too — review is
    // included free, so there's no lawyer-price-setting step to leave
    // room for anymore. From here the existing approve/reject/escalate/
    // deliver pipeline is completely unaware this document ever passed
    // through review_requested.
    toStatus = "in_review";
  } else {
    const transition = TRANSITIONS[action];
    if (transition && !transition.from.includes(doc.status)) {
      return json(
        { error: `Illegal transition: cannot '${action}' a document with status '${doc.status}'` },
        409,
      );
    }
    toStatus = transition ? transition.to : doc.status;
  }

  // requestReview sets a field beyond what apply_document_transition's
  // existing optional params cover (review_requested_at) — a plain
  // update for that field, then the RPC call below still records the
  // status change + audit row.
  if (action === "requestReview") {
    const { error } = await admin
      .from("document_requests")
      .update({ review_requested_at: new Date().toISOString() })
      .eq("id", documentId);
    if (error) return json({ error: error.message }, 500);
  }

  const { data: updated, error: rpcError } = await admin.rpc("apply_document_transition", {
    p_document_id: documentId,
    p_to_status: toStatus,
    p_changed_by: caller.id,
    p_note: action === "requestMinorRevision" ? payload.note : payload.reason ?? null,
    p_set_assigned_lawyer: action === "assign",
    p_assigned_lawyer_id: action === "assign" ? payload.lawyerId : null,
    p_set_draft: action === "updateDraft",
    p_draft_text: action === "updateDraft" ? payload.draftText ?? "" : null,
    p_set_review_notes: action === "updateReviewNotes",
    p_review_notes: action === "updateReviewNotes" ? payload.reviewNotes ?? "" : null,
    p_set_vigilance_note: action === "updateVigilanceNote",
    p_vigilance_note: action === "updateVigilanceNote" ? payload.vigilanceNote ?? "" : null,
    p_mark_minor_revision_used: action === "requestMinorRevision",
    p_set_minor_revision_note: action === "requestMinorRevision",
    p_minor_revision_note: action === "requestMinorRevision" ? payload.note : null,
  });

  if (rpcError) return json({ error: rpcError.message }, 500);

  // E2/E3 — fired after the transition already succeeded above.
  // sendEmail() never throws (logs and swallows on failure), so a
  // broken/misconfigured Resend key can never block or roll back the
  // assignment/delivery that already committed.
  const emailDoc = {
    id: doc.id,
    client_id: doc.client_id,
    document_type: doc.document_type,
    created_at: doc.created_at,
    vigilance_note: doc.vigilance_note,
  };
  if (action === "assign") {
    await sendVerificationStartedEmail(admin, emailDoc, payload.lawyerId!);
  } else if (action === "deliver") {
    await sendDeliveryEmail(admin, emailDoc, doc.assigned_lawyer_id);
  }

  return json({ document: updated });
});
