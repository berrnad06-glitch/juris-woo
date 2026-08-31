// Disabled: this was a one-off debug function used to re-trigger E1 for
// an already-paid test document (2067790f-...) to confirm the pricing
// fix (€89.00, no fabricated VAT/subtotal) without re-running checkout.
// No delete_edge_function tool is available via the deploy MCP, so it's
// disabled in place instead (verify_jwt now required, body returns 410)
// rather than left as a live endpoint. Mirrored here per the standing
// file-tracking instruction even though it's dead — safe to delete
// outright later. Same pattern as debug-stripe-check / debug-resend-check.
Deno.serve(async () => {
  return new Response(JSON.stringify({ error: "Disabled" }), { status: 410 });
});
