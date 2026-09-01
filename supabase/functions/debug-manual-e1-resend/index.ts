// Disabled: this was a one-off debug function used to manually re-fire
// the E1 order-confirmation email for an existing, already-paid/
// already-generated document (client necij86396@dd2car.com, document
// 8a3818b8-51c3-4572-9c70-7ca965506414) using its real stored data —
// no Stripe webhook event, no new payment, no new OpenAI generation,
// and no table write (read-only select, no .update()/.rpc() calls).
// Confirmed working live: Resend returned last_event 'delivered' with
// from "JurisWoo <no-reply@email.juriswoo.my>", and the document row's
// updated_at and status_history were verified byte-identical before
// and after. No delete_edge_function tool is available via the deploy
// MCP, so it's disabled in place instead (verify_jwt now required,
// body returns 410) rather than left as a live endpoint. Same pattern
// as debug-stripe-check / debug-resend-check / debug-resend-e1 /
// debug-magiclink / debug-verify-sender-fix.
Deno.serve(async () => {
  return new Response(JSON.stringify({ error: "Disabled" }), { status: 410 });
});
