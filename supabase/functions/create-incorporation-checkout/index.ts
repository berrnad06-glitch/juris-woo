// Phase 3 (company incorporation): mirrors create-document-checkout's
// pattern exactly (client-only, creates/reuses a Stripe customer, starts a
// one-time `mode: 'payment'` Checkout Session) — priced off the request's
// own country+plan instead of a document_catalog row, since incorporation
// pricing is a small fixed set (France's 4 residency/legal-form tiers,
// Algeria's flat pack) rather than a per-catalog-entry price.
import { createClient } from "npm:@supabase/supabase-js@2";
import Stripe from "npm:stripe@17";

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

interface IncorporationRow {
  id: string;
  client_id: string;
  country: "France" | "Algérie";
  legal_form: string | null;
  plan: string | null;
  payment_status: string;
  status: string;
  answers: Record<string, string> | null;
  promo_code: string | null;
  deposit_paid_cents: number | null;
}

interface PromoRow {
  code: string;
  unit_cents: number;
  active: boolean;
  max_uses: number | null;
  used_count: number;
  expires_at: string | null;
}

// Code promo (12/12/2026) : remplace le montant de chaque versement par
// promo.unit_cents. total_cents reste cohérent (2 versements).
function applyPromo(price: PlanPrice, promo: PromoRow | null): PlanPrice {
  if (!promo) return price;
  return {
    ...price,
    productName: `${price.productName ?? "Création de société"} — code promo ${promo.code}`,
    tax: undefined, // code promo de test : une seule ligne, sans détail TVA
    priceCents: promo.unit_cents * 2,
    depositCents: promo.unit_cents,
    balanceCents: promo.unit_cents,
  };
}

// Same values as src/shared/lib/companyIncorporation.ts (FRANCE_PLANS /
// ALGERIA_PACK / COMPLEX_FRANCE_PLAN_KEY) — duplicated here since edge
// functions can't import from src/. Keep both in sync if pricing ever
// changes. Tier is fully determined client-side by residency + legal form
// (see determineFrancePlan) — this function only resolves the already-
// chosen `plan` key to its Stripe price, same as before.
// tax : détail utilisé pour des factures qui font apparaître la TVA
// (honoraires JurisWoo HT + TVA 20 % pour les résidents, HT sans TVA pour les
// non-résidents) et les débours (frais de tiers TTC, refacturés à l'identique).
type TaxDetail = { nr: boolean; formule: string; honoHT: number; frais: [string, number][] };
type PlanPrice = { priceCents: number; stripePriceId: string; stripeProductId: string; productName?: string; depositCents?: number; balanceCents?: number; tax?: TaxDetail };

const FRANCE_PLANS: Record<string, PlanPrice> = {
  "790": { priceCents: 79000, stripePriceId: "price_1UIrOp3p35nLtrvwXClFk12F", stripeProductId: "prod_VJUNxbeKXy6eG6" }, // Resident, SASU/EURL
  "990": { priceCents: 99000, stripePriceId: "price_1UIrQa3p35nLtrvwvTDh1Zjy", stripeProductId: "prod_VJUPdYRjTtmMR5" }, // Resident, SAS/SARL
  "1290": { priceCents: 129000, stripePriceId: "price_1UIrS83p35nLtrvw6GqPPDTn", stripeProductId: "prod_VJURZbpE0VNoIK" }, // Non-resident
  "1690": { priceCents: 169000, stripePriceId: "price_1UIrTk3p35nLtrvw8AqoiBWh", stripeProductId: "prod_VJUSaypQsfLXc0" }, // Complex dossier
};
// The "Complex dossier" tier — kept as its own constant so the Complex-tier
// checkout branch below can be found/swapped independently of the France
// pricing table itself.
const COMPLEX_FRANCE_PLAN_KEY = "1690";
const ALGERIA_PACK: PlanPrice = { priceCents: 249000, stripePriceId: "price_1UAXu23p35nLtrvwlZvQNrrM", stripeProductId: "prod_VAthXJPewhMPV2" };

// Formules du parcours « Créer mon entreprise » repris de la maquette du
// client (2026-12-12), d'après les feuilles de route JurisWoo du 11/12/2026.
// Même calcul que priceBreakdown() dans src/shared/lib/creationMaquette.ts —
// à garder identiques. Pas de prix Stripe préenregistré : montants portés par
// price_data. Les anciennes clés (790/990/1290/1690) restent valables.
//   Résidents (r-*) : honoraires HT + TVA 20 % ; frais légaux (annonce, RCS,
//     bénéficiaires effectifs) + domiciliation si demandée à JurisWoo.
//   Non-résidents (n-uni) : honoraires 400 € HT sans TVA ; frais de création
//     (notaire, annonce, RCS, bénéficiaires effectifs, domiciliation 12 mois).
//   1er paiement : 50 % des honoraires + 100 % des frais ; solde : 50 % des honoraires.
const MK_HONO_HT: Record<string, { cents: number; name: string }> = {
  "r-std": { cents: 9900, name: "Formule Standard (résident)" },
  "r-pre": { cents: 19900, name: "Formule Premium (résident)" },
  "n-uni": { cents: 40000, name: "Formule non-résident" },
};
const FEES = { notaire: 36000, annonceSASU: 17040, annonceSAS: 23880, rcs: 3745, be: 2141, domic: 14256 };

function mkPrice(incorp: IncorporationRow): PlanPrice | null {
  const plan = incorp.plan ?? "";
  const hono = MK_HONO_HT[plan];
  if (!hono) return null;
  let mk: { siege?: { type?: string }; files?: Record<string, string> } = {};
  try { mk = JSON.parse(incorp.answers?.["mk"] ?? "{}"); } catch { mk = {}; }
  const nr = plan.startsWith("n-");
  const honoTotal = nr ? hono.cents : Math.round(hono.cents * 1.2);
  // Non-résidents : prix unique (731,82 € de frais), quelle que soit la forme (décision du 12/12/2026).
  const lines: [string, number][] = [];
  if (nr) lines.push(["Dépôt de capital (honoraires du notaire)", FEES.notaire]);
  lines.push([`Annonce légale de constitution${nr ? "" : ` ${incorp.legal_form === "SAS" ? "SAS" : "SASU"}`}`, !nr && incorp.legal_form === "SAS" ? FEES.annonceSAS : FEES.annonceSASU]);
  lines.push(["Immatriculation au RCS", FEES.rcs], ["Déclaration des bénéficiaires effectifs", FEES.be]);
  if (nr || (mk.siege?.type === "domiciliation" && mk.files?.["domic"] === "__jw")) lines.push(["Domiciliation 12 mois (IDOMYOU)", FEES.domic]);
  const frais = lines.reduce((a, l) => a + l[1], 0);
  // Moitié des honoraires calculée sur le HT, TVA appliquée par Stripe sur
  // chaque moitié : mêmes montants que priceBreakdown() pour 99/199/400 €.
  const halfHT = Math.ceil(hono.cents / 2);
  const ttc = (ht: number) => (nr ? ht : ht + Math.round(ht * 0.2));
  const half = ttc(halfHT);
  return {
    priceCents: honoTotal + frais,
    stripePriceId: "",
    stripeProductId: "",
    productName: `Création ${incorp.legal_form ?? "de société"} — ${hono.name}`,
    depositCents: half + frais,
    balanceCents: ttc(hono.cents - halfHT),
    tax: { nr, formule: hono.name, honoHT: hono.cents, frais: lines },
  };
}

function resolvePrice(incorp: IncorporationRow): PlanPrice | null {
  if (incorp.country === "Algérie") return ALGERIA_PACK;
  if (!incorp.plan) return null;
  return mkPrice(incorp) ?? FRANCE_PLANS[incorp.plan] ?? null;
}

// ── Instalments ─────────────────────────────────────────────────────────
// The fee is taken in two (client, 2026-12-11): half to open the dossier,
// half once it is delivered. Same arithmetic as splitPaymentCents in
// src/shared/lib/companyIncorporation.ts — the balance is derived by
// subtraction so an odd cent lands on the deposit rather than vanishing.
// Duplicated rather than imported for the same reason the price table
// above is: edge functions can't reach into src/.
type PaymentPhase = "deposit" | "balance";

function amountForPhase(totalCents: number, phase: PaymentPhase): number {
  const safeTotal = Math.max(0, Math.round(totalCents));
  const depositCents = Math.ceil(safeTotal / 2);
  return phase === "deposit" ? depositCents : safeTotal - depositCents;
}

// A Checkout line item for one instalment. The configured Stripe price is
// the full fee, so an instalment can't use it — but it still points at the
// same product, so the client's invoice and Stripe's own reporting keep
// naming the tier they bought rather than an anonymous amount.
function instalmentLineItem(
  price: PlanPrice,
  phase: PaymentPhase,
): Stripe.Checkout.SessionCreateParams.LineItem {
  if (price.depositCents !== undefined && price.balanceCents !== undefined) {
    const label = phase === "deposit" ? "à la commande (50 % des honoraires + frais de création)" : "solde des honoraires (remise du Kbis)";
    return {
      quantity: 1,
      price_data: {
        currency: "eur",
        product_data: { name: `${price.productName ?? "Création de société"} — ${label}` },
        unit_amount: phase === "deposit" ? price.depositCents : price.balanceCents,
      },
    };
  }
  const unit_amount = amountForPhase(price.priceCents, phase);
  return {
    quantity: 1,
    price_data: {
      currency: "eur",
      product: price.stripeProductId,
      unit_amount,
    },
  };
}

// ── Factures avec TVA apparente ───────────────────────────────────────
// Résidents : honoraires JurisWoo HT + taux « TVA 20 % » (Stripe affiche le
// montant de TVA sur le reçu et la facture). Non-résidents : honoraires HT,
// sans taux, avec la mention « TVA non applicable ». Frais de tiers : lignes
// de débours au montant TTC payé, sans TVA ajoutée par JurisWoo.
async function vatRateId(stripe: Stripe): Promise<string> {
  const list = await stripe.taxRates.list({ active: true, limit: 100 });
  const hit = list.data.find((r) => r.percentage === 20 && !r.inclusive && r.country === "FR" && r.display_name === "TVA");
  if (hit) return hit.id;
  const created = await stripe.taxRates.create({ display_name: "TVA", percentage: 20, inclusive: false, country: "FR", jurisdiction: "FR", description: "TVA France 20 % (honoraires JurisWoo)" });
  return created.id;
}

async function lineItemsFor(stripe: Stripe, price: PlanPrice, phase: PaymentPhase): Promise<Stripe.Checkout.SessionCreateParams.LineItem[]> {
  const t = price.tax;
  if (!t) return [instalmentLineItem(price, phase)];
  const halfHT = Math.ceil(t.honoHT / 2);
  const honoHT = phase === "deposit" ? halfHT : t.honoHT - halfHT;
  const label = phase === "deposit" ? "50 % à la commande" : "solde de 50 % à la remise du Kbis";
  const hono: Stripe.Checkout.SessionCreateParams.LineItem = {
    quantity: 1,
    price_data: {
      currency: "eur",
      product_data: { name: `Honoraires JurisWoo — ${t.formule} (${label}) — ${t.nr ? "HT, TVA non applicable" : "HT, TVA 20 % en sus"}` },
      unit_amount: honoHT,
    },
  };
  if (!t.nr) hono.tax_rates = [await vatRateId(stripe)];
  const items = [hono];
  if (phase === "deposit") {
    for (const [l, c] of t.frais) {
      items.push({ quantity: 1, price_data: { currency: "eur", product_data: { name: `Débours — ${l} (montant TTC refacturé à l'identique)` }, unit_amount: c } });
    }
  }
  return items;
}

function invoiceDataFor(price: PlanPrice, incorp: IncorporationRow, phase: PaymentPhase): Stripe.Checkout.SessionCreateParams.InvoiceCreation {
  const t = price.tax;
  if (!t) return { enabled: true };
  const tva = t.nr
    ? "TVA non applicable aux honoraires JurisWoo : prestation réputée réalisée hors de France (client établi hors de France)."
    : "Honoraires JurisWoo : TVA française 20 % appliquée (montant indiqué sur la facture).";
  const deb = "Débours : frais de tiers (notaire, domiciliation, annonce légale, greffe) réglés au nom et pour le compte du client, refacturés à l'euro près au montant TTC payé, sans TVA ajoutée par JurisWoo.";
  const fields = [{ name: "TVA", value: t.nr ? "Non applicable (client non-résident)" : "20 % sur les honoraires JurisWoo" }];
  if (phase === "deposit") fields.push({ name: "Débours", value: "Frais de tiers TTC, refacturés à l'identique" });
  return {
    enabled: true,
    invoice_data: {
      description: `Création ${incorp.legal_form ?? "de société"} — ${phase === "deposit" ? "paiement à la commande" : "solde à la remise du Kbis"}`,
      custom_fields: fields,
      footer: phase === "deposit" ? `${tva}\n${deb}` : tva,
    },
  };
}

// ── Complex-tier checkout (isolated on purpose) ─────────────────────────
// The client hasn't confirmed yet whether the Complex dossier tier (1690€)
// should go through direct Stripe payment (current behavior, identical to
// every other tier) or a "request a quote" flow instead. Everything that
// tier-specific decision touches is kept inside this one function, so
// swapping it later — e.g. to create a lead/notify staff and redirect to a
// contact page instead of a Checkout Session — never requires touching
// resolvePrice, the standard-tier checkout below, or the France pricing
// table above.
async function createComplexTierCheckoutSession(
  stripe: Stripe,
  params: { customerId: string; price: PlanPrice; origin: string; incorp: IncorporationRow; clientId: string; phase: PaymentPhase; promo: PromoRow | null },
): Promise<Stripe.Checkout.Session> {
  const { customerId, price, origin, incorp, clientId, phase, promo } = params;
  return await stripe.checkout.sessions.create({
    mode: "payment",
    customer: customerId,
    line_items: await lineItemsFor(stripe, price, phase),
    success_url: `${origin}/dashboard/company?checkout=success&req=${incorp.id}&phase=${phase}`,
    cancel_url: `${origin}/dashboard/company?checkout=cancelled&req=${incorp.id}&phase=${phase}`,
    // phase is what the webhook keys the two instalments off; without it
    // a redelivered deposit event and a genuine balance payment are
    // indistinguishable.
    // total_cents is the dossier's FULL fee, not this instalment's: the
    // webhook needs it to record the price once, at deposit time, since
    // neither instalment's amount_total is the price of the dossier.
    metadata: { kind: "company_incorporation", request_id: incorp.id, client_id: clientId, phase, total_cents: String(price.priceCents), tier: "complex", promo_code: promo?.code ?? "" },
    invoice_creation: invoiceDataFor(price, incorp, phase),
  });
}

async function createStandardCheckoutSession(
  stripe: Stripe,
  params: { customerId: string; price: PlanPrice; origin: string; incorp: IncorporationRow; clientId: string; phase: PaymentPhase; promo: PromoRow | null },
): Promise<Stripe.Checkout.Session> {
  const { customerId, price, origin, incorp, clientId, phase, promo } = params;
  return await stripe.checkout.sessions.create({
    mode: "payment",
    customer: customerId,
    line_items: await lineItemsFor(stripe, price, phase),
    success_url: `${origin}/dashboard/company?checkout=success&req=${incorp.id}&phase=${phase}`,
    cancel_url: `${origin}/dashboard/company?checkout=cancelled&req=${incorp.id}&phase=${phase}`,
    // phase is what the webhook keys the two instalments off; without it
    // a redelivered deposit event and a genuine balance payment are
    // indistinguishable.
    // total_cents is the dossier's FULL fee, not this instalment's: the
    // webhook needs it to record the price once, at deposit time, since
    // neither instalment's amount_total is the price of the dossier.
    metadata: { kind: "company_incorporation", request_id: incorp.id, client_id: clientId, phase, total_cents: String(price.priceCents), promo_code: promo?.code ?? "" },
    invoice_creation: invoiceDataFor(price, incorp, phase),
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
  const stripeSecretKey = Deno.env.get("STRIPE_SECRET_KEY");
  if (!stripeSecretKey) return json({ error: "Billing is not configured (missing STRIPE_SECRET_KEY)" }, 500);
  const stripe = new Stripe(stripeSecretKey, { apiVersion: "2024-06-20" });

  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userError } = await callerClient.auth.getUser();
  if (userError || !userData?.user) return json({ error: "Invalid session" }, 401);
  const caller = userData.user;

  let body: { requestId?: string; phase?: string; promoCode?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }
  const { requestId } = body;
  if (!requestId) return json({ error: "requestId is required" }, 400);
  // Defaulting to "deposit" keeps older clients working: before the split
  // they sent no phase at all, and the opening instalment is what they
  // meant.
  const phase: PaymentPhase = body.phase === "balance" ? "balance" : "deposit";

  const admin = createClient(supabaseUrl, serviceKey);

  const { data: incorp, error: incorpError } = await admin
    .from("company_incorporation_requests")
    .select("id, client_id, country, legal_form, plan, payment_status, status, answers, promo_code, deposit_paid_cents")
    .eq("id", requestId)
    .maybeSingle<IncorporationRow>();
  if (incorpError) return json({ error: incorpError.message }, 500);
  if (!incorp) return json({ error: "Incorporation request not found" }, 404);

  if (incorp.client_id !== caller.id) {
    return json({ error: "Forbidden — not your incorporation request" }, 403);
  }
  // Each instalment has exactly one state it may be taken from, so a
  // double-click, a stale tab or a replayed request cannot charge twice.
  if (phase === "deposit" && incorp.payment_status !== "unpaid") {
    return json({ error: "The opening instalment for this request has already been paid." }, 409);
  }
  if (phase === "balance") {
    if (incorp.payment_status === "paid") {
      return json({ error: "This request has already been paid in full." }, 409);
    }
    if (incorp.payment_status !== "deposit_paid") {
      return json({ error: "Pay the opening instalment before the balance." }, 409);
    }
    // The balance is due on delivery. Without this the client could be
    // charged the second half while the dossier is still being worked on.
    if (incorp.status !== "delivered") {
      return json({ error: "The balance is due once the dossier is delivered." }, 409);
    }
  }
  if (!incorp.legal_form) {
    return json({ error: "Choose a legal form before checking out." }, 400);
  }
  // Algeria has no tier choice — plan is only required for France. The
  // France tier itself is derived from residency + legal form on the
  // client (determineFrancePlan) before this endpoint is ever called.
  if (incorp.country === "France" && !incorp.plan) {
    return json({ error: "Complete the residency and legal form questions before checking out." }, 400);
  }

  const basePrice = resolvePrice(incorp);
  if (!basePrice) {
    return json({ error: `No Stripe price configured for ${incorp.country}${incorp.plan ? ` / ${incorp.plan}` : ""}.` }, 400);
  }

  // ── Code promo ──
  // Acompte : seul le code saisi par le client compte, vérifié ici (actif,
  // non expiré, utilisations restantes). Solde : le code retenu sur le
  // dossier ne vaut que si l'acompte a bien été payé au prix promo
  // (deposit_paid_cents est écrit par le webhook Stripe, pas par le client).
  let promo: PromoRow | null = null;
  const promoSelect = "code, unit_cents, active, max_uses, used_count, expires_at";
  if (phase === "deposit") {
    const entered = (body.promoCode ?? "").trim().toUpperCase();
    if (entered) {
      const { data: p } = await admin.from("promo_codes").select(promoSelect).eq("code", entered).maybeSingle<PromoRow>();
      const firstUse = incorp.promo_code !== entered;
      const valid = !!p && p.active &&
        (!p.expires_at || new Date(p.expires_at).getTime() > Date.now()) &&
        (!firstUse || p.max_uses === null || p.used_count < p.max_uses);
      if (!valid || !p) return json({ error: "Code promo invalide ou expiré." }, 400);
      promo = p;
      if (firstUse) {
        await admin.from("promo_codes").update({ used_count: p.used_count + 1 }).eq("code", p.code);
      }
      await admin.from("company_incorporation_requests").update({ promo_code: p.code }).eq("id", incorp.id);
    } else if (incorp.promo_code) {
      await admin.from("company_incorporation_requests").update({ promo_code: null }).eq("id", incorp.id);
    }
  } else if (incorp.promo_code) {
    const { data: p } = await admin.from("promo_codes").select(promoSelect).eq("code", incorp.promo_code).maybeSingle<PromoRow>();
    if (p && incorp.deposit_paid_cents === p.unit_cents) promo = p;
  }
  const price = applyPromo(basePrice, promo);

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id, email, stripe_customer_id")
    .eq("id", caller.id)
    .maybeSingle<{ id: string; email: string; stripe_customer_id: string | null }>();
  if (profileError) return json({ error: profileError.message }, 500);
  if (!profile) return json({ error: "Profile not found" }, 404);

  let customerId = profile.stripe_customer_id;
  if (!customerId) {
    const customer = await stripe.customers.create({ email: profile.email, metadata: { jw_client_id: profile.id } });
    customerId = customer.id;
    const { error: updateError } = await admin
      .from("profiles")
      .update({ stripe_customer_id: customerId })
      .eq("id", profile.id);
    if (updateError) return json({ error: updateError.message }, 500);
  }

  const origin = req.headers.get("origin") || "https://www.juriswoo.my";
  const sessionParams = { customerId, price, origin, incorp, clientId: profile.id, phase, promo };
  const session =
    incorp.country === "France" && incorp.plan === COMPLEX_FRANCE_PLAN_KEY
      ? await createComplexTierCheckoutSession(stripe, sessionParams)
      : await createStandardCheckoutSession(stripe, sessionParams);

  const { error: sessionUpdateError } = await admin
    .from("company_incorporation_requests")
    .update({ stripe_checkout_session_id: session.id })
    .eq("id", incorp.id);
  if (sessionUpdateError) console.error(`[create-incorporation-checkout] Failed to record session id: ${sessionUpdateError.message}`);

  return json({ url: session.url });
});
