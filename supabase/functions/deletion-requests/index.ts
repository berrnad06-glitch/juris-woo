// Deletion / queue-removal request+approval flow, across documents,
// company incorporation cases, and a lawyer's personal case queue.
//
// Runs with the service role for every write here — same reasoning as
// document-transition/index.ts: document_requests has no client/admin
// UPDATE policy at all (only client INSERT, client DELETE-while-
// pending_payment, and each role's own SELECT), and neither table had an
// admin UPDATE-for-this-purpose or DELETE policy that a plain client call
// could safely drive. RLS policies added alongside this function (see the
// migration) are the independent safety net, not the primary path — the
// frontend always goes through here so ownership checks are enforced in
// one place.
//
// Two request "shapes" share this endpoint:
//   - deletion request (documents past pending_payment, or a paid/
//     in-progress incorporation case): client-only to request, admin-only
//     to approve (real delete) or reject (clears the request).
//   - queue-removal request (a lawyer's assigned document only): lawyer-
//     only to request, admin-only to approve (clears assigned_lawyer_id,
//     document itself untouched) or reject (clears the request).
// Admin's admin_delete action is a third, independent path — no request
// needed, unaffected by whether a request exists on the item.
import { createClient } from "npm:@supabase/supabase-js@2";

// deno-lint-ignore no-explicit-any
type SupabaseAdminClient = any;

// Same recursive Storage-cleanup helper as admin-delete-account/index.ts
// (cross-function imports don't survive the Supabase MCP deploy bundler,
// same gotcha as everywhere else in this project) — admin_delete below is
// the direct-delete counterpart added for documents/incorporation cases,
// and needs the identical cleanup since Postgres FK cascades never touch
// Storage.
async function collectFilePaths(admin: SupabaseAdminClient, bucket: string, prefix: string): Promise<string[]> {
  const { data, error } = await admin.storage.from(bucket).list(prefix, { limit: 1000 });
  if (error || !data) return [];
  let paths: string[] = [];
  for (const entry of data) {
    const entryPath = `${prefix}/${entry.name}`;
    if (entry.id === null) {
      paths = paths.concat(await collectFilePaths(admin, bucket, entryPath));
    } else {
      paths.push(entryPath);
    }
  }
  return paths;
}

async function deleteStorageFolder(admin: SupabaseAdminClient, bucket: string, prefix: string): Promise<void> {
  const paths = await collectFilePaths(admin, bucket, prefix);
  if (paths.length === 0) return;
  const { error } = await admin.storage.from(bucket).remove(paths);
  if (error) {
    console.error(`[deletion-requests] Failed to remove ${paths.length} file(s) from ${bucket}/${prefix}: ${error.message}`);
  }
}

type ItemType = "document" | "incorporation";

type Action =
  | "request_deletion"
  | "request_queue_removal"
  | "approve_deletion"
  | "reject_deletion"
  | "approve_queue_removal"
  | "reject_queue_removal"
  | "admin_delete";

interface RequestBody {
  action?: Action;
  payload?: {
    itemType?: ItemType;
    itemId?: string;
    documentId?: string;
  };
}

const ACTIONS: Action[] = [
  "request_deletion",
  "request_queue_removal",
  "approve_deletion",
  "reject_deletion",
  "approve_queue_removal",
  "reject_queue_removal",
  "admin_delete",
];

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

  let body: RequestBody;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }
  const { action, payload = {} } = body;
  if (!action || !ACTIONS.includes(action)) return json({ error: "Unknown action" }, 400);

  const admin = createClient(supabaseUrl, serviceKey);

  // ─── Lawyer: request removal of one of their own assigned documents
  // from their personal queue — document itself untouched either way. ───
  if (action === "request_queue_removal") {
    if (role !== "lawyer") return json({ error: "Forbidden — lawyer only" }, 403);
    const { documentId } = payload;
    if (!documentId) return json({ error: "payload.documentId is required" }, 400);

    const { data: doc, error: fetchError } = await admin
      .from("document_requests")
      .select("id, assigned_lawyer_id, removal_from_queue_requested_at")
      .eq("id", documentId)
      .maybeSingle();
    if (fetchError) return json({ error: fetchError.message }, 500);
    if (!doc) return json({ error: "Document not found" }, 404);

    const { data: lawyer } = await admin
      .from("lawyers")
      .select("auth_user_id")
      .eq("id", doc.assigned_lawyer_id ?? "")
      .maybeSingle();
    if (!lawyer || lawyer.auth_user_id !== caller.id) {
      return json({ error: "Forbidden — not the assigned lawyer for this document" }, 403);
    }
    if (doc.removal_from_queue_requested_at) {
      return json({ error: "Removal from your queue has already been requested for this case" }, 409);
    }

    const { error: updateError } = await admin
      .from("document_requests")
      .update({ removal_from_queue_requested_at: new Date().toISOString(), removal_from_queue_requested_by: caller.id })
      .eq("id", documentId);
    if (updateError) return json({ error: updateError.message }, 500);
    return json({ ok: true });
  }

  // ─── Client: request deletion of a document (past pending_payment) or
  // a paid/in-progress incorporation case. ───
  if (action === "request_deletion") {
    if (role !== "client") return json({ error: "Forbidden — client only" }, 403);
    const { itemType, itemId } = payload;
    if (!itemType || !itemId) return json({ error: "payload.itemType and payload.itemId are required" }, 400);

    if (itemType === "document") {
      const { data: doc, error: fetchError } = await admin
        .from("document_requests")
        .select("id, client_id, status, deletion_requested_at")
        .eq("id", itemId)
        .maybeSingle();
      if (fetchError) return json({ error: fetchError.message }, 500);
      if (!doc) return json({ error: "Document not found" }, 404);
      if (doc.client_id !== caller.id) return json({ error: "Forbidden — not your document" }, 403);
      if (doc.status === "pending_payment") {
        return json({ error: "This document has no real work yet — delete it directly instead of requesting." }, 409);
      }
      if (doc.deletion_requested_at) return json({ error: "Deletion has already been requested for this document" }, 409);

      const { error: updateError } = await admin
        .from("document_requests")
        .update({ deletion_requested_at: new Date().toISOString(), deletion_requested_by: caller.id })
        .eq("id", itemId);
      if (updateError) return json({ error: updateError.message }, 500);
      return json({ ok: true });
    }

    if (itemType === "incorporation") {
      const { data: incorp, error: fetchError } = await admin
        .from("company_incorporation_requests")
        .select("id, client_id, payment_status, deletion_requested_at")
        .eq("id", itemId)
        .maybeSingle();
      if (fetchError) return json({ error: fetchError.message }, 500);
      if (!incorp) return json({ error: "Incorporation case not found" }, 404);
      if (incorp.client_id !== caller.id) return json({ error: "Forbidden — not your case" }, 403);
      if (incorp.payment_status !== "paid") {
        return json({ error: "This case has no real work yet — delete it directly instead of requesting." }, 409);
      }
      if (incorp.deletion_requested_at) return json({ error: "Deletion has already been requested for this case" }, 409);

      const { error: updateError } = await admin
        .from("company_incorporation_requests")
        .update({ deletion_requested_at: new Date().toISOString(), deletion_requested_by: caller.id })
        .eq("id", itemId);
      if (updateError) return json({ error: updateError.message }, 500);
      return json({ ok: true });
    }

    return json({ error: "Invalid payload.itemType" }, 400);
  }

  // ─── Everything past this point is admin-only. ───
  if (role !== "admin") return json({ error: "Forbidden — admin only" }, 403);

  if (action === "approve_deletion" || action === "reject_deletion") {
    const { itemType, itemId } = payload;
    if (!itemType || !itemId) return json({ error: "payload.itemType and payload.itemId are required" }, 400);
    const table = itemType === "document" ? "document_requests" : itemType === "incorporation" ? "company_incorporation_requests" : null;
    if (!table) return json({ error: "Invalid payload.itemType" }, 400);

    const { data: row, error: fetchError } = await admin
      .from(table)
      .select("id, deletion_requested_at")
      .eq("id", itemId)
      .maybeSingle();
    if (fetchError) return json({ error: fetchError.message }, 500);
    if (!row) return json({ error: "Item not found" }, 404);
    if (!row.deletion_requested_at) return json({ error: "No pending deletion request on this item" }, 409);

    if (action === "approve_deletion") {
      const { error: deleteError } = await admin.from(table).delete().eq("id", itemId);
      if (deleteError) return json({ error: deleteError.message }, 500);
      return json({ ok: true, deleted: true });
    }

    const { error: updateError } = await admin
      .from(table)
      .update({ deletion_requested_at: null, deletion_requested_by: null })
      .eq("id", itemId);
    if (updateError) return json({ error: updateError.message }, 500);
    return json({ ok: true, deleted: false });
  }

  if (action === "approve_queue_removal" || action === "reject_queue_removal") {
    const { documentId } = payload;
    if (!documentId) return json({ error: "payload.documentId is required" }, 400);

    const { data: doc, error: fetchError } = await admin
      .from("document_requests")
      .select("id, removal_from_queue_requested_at")
      .eq("id", documentId)
      .maybeSingle();
    if (fetchError) return json({ error: fetchError.message }, 500);
    if (!doc) return json({ error: "Document not found" }, 404);
    if (!doc.removal_from_queue_requested_at) return json({ error: "No pending queue-removal request on this document" }, 409);

    if (action === "approve_queue_removal") {
      // Document itself is untouched beyond this — status, draft, review
      // notes, etc. all stay exactly as they were. Only the assignment
      // (what puts it in this lawyer's queue in the first place) clears.
      const { error: updateError } = await admin
        .from("document_requests")
        .update({
          assigned_lawyer_id: null,
          removal_from_queue_requested_at: null,
          removal_from_queue_requested_by: null,
        })
        .eq("id", documentId);
      if (updateError) return json({ error: updateError.message }, 500);
      return json({ ok: true, removed: true });
    }

    const { error: updateError } = await admin
      .from("document_requests")
      .update({ removal_from_queue_requested_at: null, removal_from_queue_requested_by: null })
      .eq("id", documentId);
    if (updateError) return json({ error: updateError.message }, 500);
    return json({ ok: true, removed: false });
  }

  if (action === "admin_delete") {
    const { itemType, itemId } = payload;
    if (!itemType || !itemId) return json({ error: "payload.itemType and payload.itemId are required" }, 400);
    const table = itemType === "document" ? "document_requests" : itemType === "incorporation" ? "company_incorporation_requests" : null;
    if (!table) return json({ error: "Invalid payload.itemType" }, 400);

    // Storage cleanup first — deleting the row cascades any attached
    // partner_mandates rows (document_id/incorporation_id are both `on
    // delete cascade`), but that cascade never touches Storage, so their
    // signed-PDF files (and, for an incorporation case, its uploaded
    // documents) would otherwise be orphaned forever.
    const fkColumn = itemType === "document" ? "document_id" : "incorporation_id";
    const { data: pmRows, error: pmError } = await admin.from("partner_mandates").select("id").eq(fkColumn, itemId);
    if (pmError) return json({ error: pmError.message }, 500);
    for (const pm of pmRows ?? []) await deleteStorageFolder(admin, "partner-mandate-documents", pm.id);
    if (itemType === "incorporation") await deleteStorageFolder(admin, "incorporation-documents", itemId);

    // Independent of any request state — admin can delete regardless of
    // whether deletion_requested_at is set or null.
    const { error: deleteError } = await admin.from(table).delete().eq("id", itemId);
    if (deleteError) return json({ error: deleteError.message }, 500);
    return json({ ok: true });
  }

  return json({ error: "Unhandled action" }, 400);
});
