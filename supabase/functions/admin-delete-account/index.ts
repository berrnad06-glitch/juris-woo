// Admin self-service test-data cleanup: real hard-delete of a client or
// lawyer account and all of their associated data — distinct from
// admin-client-account/admin-lawyer-account's "deactivate" (auth ban only,
// rows kept intact forever). This is the first place in the app that
// actually deletes a profiles/lawyers row and its auth.users account.
//
// Two actions:
//   "summary" — read-only preview of what a delete would remove, plus an
//     `important` flag (real paid/signed work exists) the UI uses to force
//     extra confirmation before allowing the delete to proceed.
//   "delete"  — performs the actual cascade, in FK-safe order, including
//     Storage cleanup (buckets aren't covered by Postgres FK cascades).
//
// FK layout this respects (see supabase/migrations for the authoritative
// source): profiles.id/lawyers.auth_user_id -> auth.users are the only
// `on delete cascade` edges into these two account tables — every other
// table that references a client (document_requests, company_incorporation_
// requests, monitoring_subscriptions, monitoring_alerts) uses `on delete
// restrict`, and every table that references a lawyer (document_requests.
// assigned_lawyer_id, company_incorporation_requests.assigned_staff_id,
// partner_mandates.lawyer_id) has no ON DELETE clause at all (Postgres
// default NO ACTION == restrict). Both cases mean: delete/detach the child
// rows first, then delete the account row, then delete the auth user.
//
// Client-owned rows (document_requests, company_incorporation_requests,
// their storage, and any partner_mandates attached to either) are deleted
// outright — a client account being removed means their whole case history
// goes with it, matching how the manual cleanup sessions this replaces
// always worked.
//
// Lawyer-owned assignments are different: a lawyer being removed must NOT
// delete the client's own document_requests/company_incorporation_requests
// rows — those belong to the client, not the lawyer. Assignment columns
// (assigned_lawyer_id/assigned_staff_id) are nulled out (unassigned)
// instead. partner_mandates.lawyer_id is NOT NULL, so a partner mandate
// tied to the lawyer being removed is deleted outright (it has no meaning
// without its lawyer signer) along with its signed-PDF storage.
import { createClient } from "npm:@supabase/supabase-js@2";

type AccountType = "client" | "lawyer";
type Action = "summary" | "delete";

interface RequestBody {
  action?: Action;
  payload?: {
    accountType?: AccountType;
    accountId?: string;
  };
}

const ACTIONS: Action[] = ["summary", "delete"];
const ACCOUNT_TYPES: AccountType[] = ["client", "lawyer"];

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

type ReasonCode =
  | "active_subscription"
  | "past_due_subscription"
  | "active_monitoring"
  | "trialing_monitoring"
  | "signed_mandate"
  | "paid_incorporation"
  | "delivered_document"
  | "signed_partner_mandate"
  | "active_assignments";

// deno-lint-ignore no-explicit-any
type SupabaseAdminClient = any;

// Storage isn't covered by Postgres FK cascades, and this project's buckets
// nest one level (`{ownerId}/{subfolder}/{filename}` for incorporation-
// documents/lawyer-credentials, `{ownerId}/{filename}` for partner-mandate-
// documents) — this walks arbitrarily deep so either shape is handled the
// same way.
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
    console.error(`[admin-delete-account] Failed to remove ${paths.length} file(s) from ${bucket}/${prefix}: ${error.message}`);
  }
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

  const { accountType, accountId } = payload;
  if (!accountType || !ACCOUNT_TYPES.includes(accountType)) {
    return json({ error: "payload.accountType must be 'client' or 'lawyer'" }, 400);
  }
  if (!accountId) return json({ error: "payload.accountId is required" }, 400);
  if (accountId === caller.id) return json({ error: "You cannot delete your own account through this action" }, 400);

  const admin = createClient(supabaseUrl, serviceKey);

  if (accountType === "client") {
    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("id, name, email, subscription_status")
      .eq("id", accountId)
      .maybeSingle();
    if (profileError) return json({ error: profileError.message }, 500);
    if (!profile) return json({ error: "Client not found" }, 404);

    const { data: incorpRows, error: incorpError } = await admin
      .from("company_incorporation_requests")
      .select("id, payment_status, mandate_signature_status, status")
      .eq("client_id", accountId);
    if (incorpError) return json({ error: incorpError.message }, 500);
    const incorporations = incorpRows ?? [];

    const { data: docRows, error: docError } = await admin
      .from("document_requests")
      .select("id, status")
      .eq("client_id", accountId);
    if (docError) return json({ error: docError.message }, 500);
    const documents = docRows ?? [];

    const { data: monitoringSub, error: monitoringError } = await admin
      .from("monitoring_subscriptions")
      .select("id, status")
      .eq("client_id", accountId)
      .maybeSingle();
    if (monitoringError) return json({ error: monitoringError.message }, 500);

    const { count: alertsCount, error: alertsError } = await admin
      .from("monitoring_alerts")
      .select("id", { count: "exact", head: true })
      .eq("client_id", accountId);
    if (alertsError) return json({ error: alertsError.message }, 500);

    const incorpIds = incorporations.map((r: { id: string }) => r.id);
    const docIds = documents.map((r: { id: string }) => r.id);
    let partnerMandates: { id: string; status: string }[] = [];
    if (incorpIds.length) {
      const { data, error } = await admin.from("partner_mandates").select("id, status").in("incorporation_id", incorpIds);
      if (error) return json({ error: error.message }, 500);
      partnerMandates = partnerMandates.concat(data ?? []);
    }
    if (docIds.length) {
      const { data, error } = await admin.from("partner_mandates").select("id, status").in("document_id", docIds);
      if (error) return json({ error: error.message }, 500);
      partnerMandates = partnerMandates.concat(data ?? []);
    }

    if (action === "summary") {
      const reasons: ReasonCode[] = [];
      if (profile.subscription_status === "active") reasons.push("active_subscription");
      if (profile.subscription_status === "past_due") reasons.push("past_due_subscription");
      if (monitoringSub?.status === "active") reasons.push("active_monitoring");
      if (monitoringSub?.status === "trialing") reasons.push("trialing_monitoring");
      if (incorporations.some((r: { mandate_signature_status: string }) => r.mandate_signature_status === "signed")) {
        reasons.push("signed_mandate");
      }
      // "deposit_paid" counts here too: the opening instalment has been
      // charged, so the dossier is as un-deletable as a fully paid one.
      if (incorporations.some((r: { payment_status: string }) => r.payment_status === "paid" || r.payment_status === "deposit_paid")) {
        reasons.push("paid_incorporation");
      }
      if (documents.some((r: { status: string }) => r.status === "delivered")) reasons.push("delivered_document");
      if (partnerMandates.some(r => r.status === "signed")) reasons.push("signed_partner_mandate");

      return json({
        ok: true,
        accountType: "client",
        name: profile.name,
        email: profile.email,
        documentsCount: documents.length,
        incorporationCount: incorporations.length,
        monitoringAlertsCount: alertsCount ?? 0,
        partnerMandatesCount: partnerMandates.length,
        monitoringSubscriptionStatus: monitoringSub?.status ?? null,
        important: reasons.length > 0,
        reasons,
      });
    }

    // action === "delete" — storage first (nothing here relies on the DB
    // rows still existing), then DB rows in FK-safe order, then the auth
    // user last (its cascade deletes `profiles` and, transitively,
    // `client_company_profiles`).
    for (const id of incorpIds) await deleteStorageFolder(admin, "incorporation-documents", id);
    for (const pm of partnerMandates) await deleteStorageFolder(admin, "partner-mandate-documents", pm.id);

    if (partnerMandates.length) {
      const { error } = await admin.from("partner_mandates").delete().in("id", partnerMandates.map(p => p.id));
      if (error) return json({ error: error.message }, 500);
    }
    { const { error } = await admin.from("monitoring_alerts").delete().eq("client_id", accountId); if (error) return json({ error: error.message }, 500); }
    { const { error } = await admin.from("monitoring_subscriptions").delete().eq("client_id", accountId); if (error) return json({ error: error.message }, 500); }
    { const { error } = await admin.from("document_requests").delete().eq("client_id", accountId); if (error) return json({ error: error.message }, 500); }
    { const { error } = await admin.from("company_incorporation_requests").delete().eq("client_id", accountId); if (error) return json({ error: error.message }, 500); }

    const { error: authDeleteError } = await admin.auth.admin.deleteUser(accountId);
    if (authDeleteError) return json({ error: authDeleteError.message }, 500);

    return json({ ok: true });
  }

  // accountType === "lawyer"
  const { data: lawyer, error: lawyerError } = await admin
    .from("lawyers")
    .select("id, name, email, auth_user_id")
    .eq("id", accountId)
    .maybeSingle();
  if (lawyerError) return json({ error: lawyerError.message }, 500);
  if (!lawyer) return json({ error: "Lawyer not found" }, 404);

  const { data: docRows, error: docError } = await admin
    .from("document_requests")
    .select("id, status")
    .eq("assigned_lawyer_id", accountId);
  if (docError) return json({ error: docError.message }, 500);
  const assignedDocuments = docRows ?? [];

  const { data: incorpRows, error: incorpError } = await admin
    .from("company_incorporation_requests")
    .select("id, status")
    .eq("assigned_staff_id", accountId);
  if (incorpError) return json({ error: incorpError.message }, 500);
  const assignedIncorporations = incorpRows ?? [];

  const { data: pmRows, error: pmError } = await admin
    .from("partner_mandates")
    .select("id, status")
    .eq("lawyer_id", accountId);
  if (pmError) return json({ error: pmError.message }, 500);
  const partnerMandates = pmRows ?? [];

  let applications: { id: string }[] = [];
  if (lawyer.auth_user_id) {
    const { data, error } = await admin.from("lawyer_applications").select("id").eq("auth_user_id", lawyer.auth_user_id);
    if (error) return json({ error: error.message }, 500);
    applications = data ?? [];
  }

  if (action === "summary") {
    const reasons: ReasonCode[] = [];
    if (partnerMandates.some(r => r.status === "signed")) reasons.push("signed_partner_mandate");
    if (assignedDocuments.length > 0 || assignedIncorporations.length > 0) reasons.push("active_assignments");

    return json({
      ok: true,
      accountType: "lawyer",
      name: lawyer.name,
      email: lawyer.email,
      documentsCount: assignedDocuments.length,
      incorporationCount: assignedIncorporations.length,
      monitoringAlertsCount: 0,
      partnerMandatesCount: partnerMandates.length,
      monitoringSubscriptionStatus: null,
      important: reasons.length > 0,
      reasons,
    });
  }

  // action === "delete" — unassign (never delete) the client-owned rows a
  // lawyer was assigned to, delete the lawyer's own partner_mandates
  // (NOT NULL lawyer_id — can't be unassigned, deleting is the only option)
  // and lawyer-credentials storage, then the lawyers row, then the auth
  // user last (also cascades any remaining lawyer_applications row).
  for (const pm of partnerMandates) await deleteStorageFolder(admin, "partner-mandate-documents", pm.id);
  for (const application of applications) await deleteStorageFolder(admin, "lawyer-credentials", application.id);

  if (partnerMandates.length) {
    const { error } = await admin.from("partner_mandates").delete().in("id", partnerMandates.map(p => p.id));
    if (error) return json({ error: error.message }, 500);
  }
  if (assignedDocuments.length) {
    const { error } = await admin.from("document_requests").update({ assigned_lawyer_id: null }).eq("assigned_lawyer_id", accountId);
    if (error) return json({ error: error.message }, 500);
  }
  if (assignedIncorporations.length) {
    const { error } = await admin.from("company_incorporation_requests").update({ assigned_staff_id: null }).eq("assigned_staff_id", accountId);
    if (error) return json({ error: error.message }, 500);
  }

  { const { error } = await admin.from("lawyers").delete().eq("id", accountId); if (error) return json({ error: error.message }, 500); }

  if (lawyer.auth_user_id) {
    const { error: authDeleteError } = await admin.auth.admin.deleteUser(lawyer.auth_user_id);
    if (authDeleteError) return json({ error: authDeleteError.message }, 500);
  }

  return json({ ok: true });
});
