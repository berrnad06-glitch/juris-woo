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
import { createClient } from "npm:@supabase/supabase-js@2";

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
    .select("id, client_id, status, assigned_lawyer_id, catalog_id, delivered_at, minor_revision_used")
    .eq("id", documentId)
    .maybeSingle();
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
    p_note: payload.reason ?? null,
    p_set_assigned_lawyer: action === "assign",
    p_assigned_lawyer_id: action === "assign" ? payload.lawyerId : null,
    p_set_draft: action === "updateDraft",
    p_draft_text: action === "updateDraft" ? payload.draftText ?? "" : null,
    p_set_review_notes: action === "updateReviewNotes",
    p_review_notes: action === "updateReviewNotes" ? payload.reviewNotes ?? "" : null,
    p_set_vigilance_note: action === "updateVigilanceNote",
    p_vigilance_note: action === "updateVigilanceNote" ? payload.vigilanceNote ?? "" : null,
    p_mark_minor_revision_used: action === "requestMinorRevision",
  });

  if (rpcError) return json({ error: rpcError.message }, 500);

  return json({ document: updated });
});
