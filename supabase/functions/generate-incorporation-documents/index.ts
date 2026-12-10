// Generates the France incorporation document pack for one dossier and
// stores it, so the client stops having to write their own statuts.
//
// POST { requestId, preview?, filiation? }
//   -> { documents: [...], missing: [...], templateVersion }
//
// `preview: true` builds and returns the metadata without writing to
// storage, so a client part-way through the wizard can see what their
// statuts will look like. The default writes each PDF to the
// incorporation-documents bucket under `{requestId}/generated/`, which is
// a folder the existing storage RLS policies already cover (they key on
// the first path segment — see the phase-3 migration).
//
// Deliberately NOT routed through generate-document/index.ts: that calls
// OpenAI, which is right for a commercial contract and wrong for a
// document filed at the Greffe. Everything here is deterministic
// templating — see render.ts's header comment.
//
// France only. Algeria and Turkey have no document templates, and the
// legal-form check below refuses anything the generator has no text for
// (today: EI and Micro, which have no statuts at all, and SARL/EURL,
// which are "en construction" until the client sends their models).
import { createClient } from "npm:@supabase/supabase-js@2";
import { buildFrancePack, packBlockedReason } from "./pack.ts";
import { isGeneratableForm, type Answers } from "./fromAnswers.ts";
import type { FiliationInput } from "./documents.ts";

const BUCKET = "incorporation-documents";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

interface IncorporationRow {
  id: string;
  client_id: string;
  country: string | null;
  legal_form: string | null;
  answers: Answers | null;
}

interface RequestBody {
  requestId?: string;
  preview?: boolean;
  filiation?: Partial<FiliationInput>;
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

  let body: RequestBody;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }
  const requestId = body.requestId;
  if (!requestId) return json({ error: "requestId is required" }, 400);

  const admin = createClient(supabaseUrl, serviceKey);
  const { data: incorp, error: incorpError } = await admin
    .from("company_incorporation_requests")
    .select("id, client_id, country, legal_form, answers")
    .eq("id", requestId)
    .maybeSingle<IncorporationRow>();
  if (incorpError) return json({ error: incorpError.message }, 500);
  if (!incorp) return json({ error: "Incorporation request not found" }, 404);
  if (incorp.client_id !== caller.id) {
    return json({ error: "Forbidden — not your incorporation request" }, 403);
  }

  if (incorp.country !== "France") {
    return json(
      {
        error: "Document generation is only available for France",
        reason: "country_not_supported",
      },
      400,
    );
  }
  const blocked = packBlockedReason(incorp.legal_form);
  if (blocked || !isGeneratableForm(incorp.legal_form)) {
    return json(
      {
        error: "No document template for this legal form",
        reason: blocked ?? "legal_form_has_no_template",
      },
      400,
    );
  }

  let pack;
  try {
    pack = await buildFrancePack(incorp.answers ?? {}, incorp.legal_form, body.filiation ?? {});
  } catch (error) {
    // A template or merge failure must be loud: the alternative is a
    // silently truncated document reaching the Greffe.
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[generate-incorporation-documents] build failed for ${requestId}: ${message}`);
    return json({ error: `Document generation failed: ${message}` }, 500);
  }

  const generatedAt = new Date().toISOString();

  if (body.preview === true) {
    return json({
      preview: true,
      templateVersion: pack.templateVersion,
      missing: pack.missing,
      generatedAt,
      documents: pack.documents.map((doc) => ({
        id: doc.id,
        label: doc.label,
        fileName: `${doc.fileName}.pdf`,
        pageCount: doc.pageCount,
        published: doc.published,
        signedByClient: doc.signedByClient,
      })),
    });
  }

  const stored: {
    id: string;
    label: string;
    fileName: string;
    path: string;
    pageCount: number;
    published: boolean;
    signedByClient: boolean;
    signatureFields: { page: number; x: number; y: number; width: number; height: number }[];
  }[] = [];

  for (const doc of pack.documents) {
    const fileName = `${doc.fileName}.pdf`;
    const path = `${requestId}/generated/${fileName}`;
    const { error: uploadError } = await admin.storage
      .from(BUCKET)
      // upsert, so regenerating after the client corrects an answer
      // replaces the stale copy instead of leaving two versions behind.
      .upload(path, doc.bytes, { contentType: "application/pdf", upsert: true });
    if (uploadError) {
      console.error(
        `[generate-incorporation-documents] upload failed for ${path}: ${uploadError.message}`,
      );
      return json({ error: `Could not store ${fileName}: ${uploadError.message}` }, 500);
    }
    stored.push({
      id: doc.id,
      label: doc.label,
      fileName,
      path,
      pageCount: doc.pageCount,
      published: doc.published,
      signedByClient: doc.signedByClient,
      signatureFields: doc.signatureFields,
    });
  }

  return json({
    preview: false,
    templateVersion: pack.templateVersion,
    missing: pack.missing,
    generatedAt,
    documents: stored,
  });
});
