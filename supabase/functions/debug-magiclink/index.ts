// Disabled: this was a one-off debug function used to generate
// magic-link sessions for a test client and a test lawyer account, to
// verify Phase 19 (minor-revision note capture — required field,
// storage, lawyer-side badge/note-card display, and that the original
// review_notes/vigilance_note stay untouched) live in a real browser
// session without touching or handling either account's actual
// password. Confirmed working live. No delete_edge_function tool is
// available via the deploy MCP, so it's disabled in place instead
// (verify_jwt now required, body returns 410). Mirrored here per the
// standing file-tracking instruction even though it's dead — safe to
// delete outright later. Same pattern as debug-stripe-check.
Deno.serve(async () => {
  return new Response(JSON.stringify({ error: "Disabled" }), { status: 410 });
});
