// Phase 4: single action-based entry point for every document_requests
// status transition (assign/approve/reject/escalate/deliver) plus the two
// field edits (updateDraft/updateReviewNotes) that ride along with review.
//
// Runs with the service role — this is the ONLY place allowed to write to
// document_requests/status_history for these actions. Phase 3's client/
// lawyer/admin RLS policies stay in place as the safety net if this
// function is ever bypassed, but the frontend always goes through here so
// "lawyer can only touch their own assigned documents" and "every
// transition gets an audit row" are enforced in one spot instead of
// trusted to every call site separately.
import { createClient } from "npm:@supabase/supabase-js@2";

type Action =
  | "assign"
  | "approve"
  | "reject"
  | "escalate"
  | "deliver"
  | "updateDraft"
  | "updateReviewNotes";

interface RequestBody {
  documentId?: string;
  action?: Action;
  payload?: {
    lawyerId?: string;
    draftText?: string;
    reviewNotes?: string;
    reason?: string;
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
];

// Explicit transition graph — only the status-changing actions appear
// here. updateDraft/updateReviewNotes are field edits, not transitions:
// they leave `status` untouched (handled below by falling back to the
// document's current status).
const TRANSITIONS: Partial<Record<Action, { from: string[]; to: string }>> = {
  assign: { from: ["submitted", "escalated"], to: "in_review" },
  approve: { from: ["in_review"], to: "approved" },
  reject: { from: ["in_review"], to: "rejected" },
  escalate: { from: ["in_review"], to: "escalated" },
  deliver: { from: ["approved"], to: "delivered" },
};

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
    .select("id, status, assigned_lawyer_id")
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
  } else {
    if (role !== "lawyer") return json({ error: "Forbidden — lawyer only" }, 403);
    if (!(await callerIsAssignedLawyer())) {
      return json({ error: "Forbidden — not the assigned lawyer for this document" }, 403);
    }
  }

  // --- Transition graph validation ---
  const transition = TRANSITIONS[action];
  if (transition && !transition.from.includes(doc.status)) {
    return json(
      { error: `Illegal transition: cannot '${action}' a document with status '${doc.status}'` },
      409,
    );
  }
  if ((action === "reject" || action === "escalate") && !payload.reason?.trim()) {
    return json({ error: "payload.reason is required for this action" }, 400);
  }

  const toStatus = transition ? transition.to : doc.status;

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
  });

  if (rpcError) return json({ error: rpcError.message }, 500);

  return json({ document: updated });
});
