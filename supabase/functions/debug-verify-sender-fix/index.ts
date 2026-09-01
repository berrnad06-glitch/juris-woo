// Disabled: this was a one-off debug function used to (1) mint an admin
// session and call the real document-transition 'assign' action on a
// real unassigned document, and (2) call the real Resend API directly
// with the production `from` header, both to prove live that the
// onboarding@resend.dev -> no-reply@email.juriswoo.my sender fix
// (stripe-webhook/index.ts, document-transition/index.ts,
// _shared/sendEmail.ts) is actually deployed and working. Confirmed
// working live (Resend accepted the new `from` address with a 200 and
// a real message id; zero [sendEmail] 403 errors logged for the real
// assign action, versus a 403 on every attempt before the fix). No
// delete_edge_function tool is available via the deploy MCP, so it's
// disabled in place instead (verify_jwt now required, body returns
// 410) rather than left as a live endpoint. Same pattern as
// debug-stripe-check / debug-resend-check / debug-resend-e1 /
// debug-magiclink.
Deno.serve(async () => {
  return new Response(JSON.stringify({ error: "Disabled" }), { status: 410 });
});
