// Disabled: this was a one-off debug function used to confirm a root
// cause (checking a Stripe PaymentIntent's `invoice` field) during the
// invoice-history fix — no delete_edge_function tool was available via
// the deploy MCP, so it's disabled in place instead (verify_jwt now
// required, body returns 410) rather than left as a live unauthenticated
// data-read endpoint. Mirrored here per the standing file-tracking
// instruction even though it's dead — safe to delete outright later.
Deno.serve(async () => {
  return new Response(JSON.stringify({ error: "Disabled" }), { status: 410 });
});
