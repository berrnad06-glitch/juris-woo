// Disabled: this was a one-off debug function used to confirm
// RESEND_API_KEY is accessible via Deno.env.get before building the
// transactional-email code that depends on it (see supabase/functions/
// _shared/sendEmail.ts). No delete_edge_function tool is available via
// the deploy MCP, so it's disabled in place instead (verify_jwt now
// required, body returns 410) rather than left as a live endpoint.
// Mirrored here per the standing file-tracking instruction even though
// it's dead — safe to delete outright later. Same pattern as
// debug-stripe-check.
Deno.serve(async () => {
  return new Response(JSON.stringify({ error: "Disabled" }), { status: 410 });
});
