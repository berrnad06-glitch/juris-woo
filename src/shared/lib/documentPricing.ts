// Document generation: category (fixed per document, see document_catalog
// .complexity_tier) × country pricing. Real Stripe Price/Product ids the
// client created — live mode, 24 total (3 categories × 7 named countries,
// plus 3 category defaults for every other jurisdiction).
export type DocumentCategory = 'standard' | 'personalized' | 'complex';

export const DOCUMENT_CATEGORY_KEYS: DocumentCategory[] = ['standard', 'personalized', 'complex'];

export interface DocumentPriceOption {
  priceCents: number;
  // Absents pour le Royaume-Uni : montant fixé ici et dans create-document-checkout.
  stripePriceId?: string;
  stripeProductId?: string;
  currency?: 'gbp';
}

// The 7 countries with their own category price. Any other jurisdiction —
// including the document wizard's pre-existing Algeria/United States
// jurisdiction-step options, which predate this pricing model — falls
// back to DOCUMENT_DEFAULT_PRICES below, same as "Other jurisdiction".
export const DOCUMENT_PRICED_COUNTRIES = ['France', 'Spain', 'Germany', 'Italy', 'Turkey', 'Monaco', 'UAE'] as const;
export type DocumentPricedCountry = (typeof DOCUMENT_PRICED_COUNTRIES)[number];

export const DOCUMENT_COUNTRY_PRICES: Record<DocumentCategory, Record<DocumentPricedCountry, DocumentPriceOption>> = {
  standard: {
    France: { priceCents: 17900, stripePriceId: 'price_1UIt223p35nLtrvwVJuRvaOC', stripeProductId: 'prod_VJW4WrbyJ0fhfO' },
    Spain: { priceCents: 17900, stripePriceId: 'price_1UItGZ3p35nLtrvwxCEwOii3', stripeProductId: 'prod_VJWJEoqOSnsxiC' },
    Germany: { priceCents: 20900, stripePriceId: 'price_1UItH03p35nLtrvwVKZtypLt', stripeProductId: 'prod_VJWJtXdpc8UzwJ' },
    Italy: { priceCents: 19900, stripePriceId: 'price_1UItHR3p35nLtrvwiuAiDRHf', stripeProductId: 'prod_VJWKNsHYTorcGc' },
    Turkey: { priceCents: 18900, stripePriceId: 'price_1UItHp3p35nLtrvw9clTHsHK', stripeProductId: 'prod_VJWK5kmQ9Yip8B' },
    Monaco: { priceCents: 28900, stripePriceId: 'price_1UItIF3p35nLtrvwsdkoZeMe', stripeProductId: 'prod_VJWKkpSULzWa4t' },
    UAE: { priceCents: 23900, stripePriceId: 'price_1UItIg3p35nLtrvwQntN6KHY', stripeProductId: 'prod_VJWL5OLGrcAD5Q' },
  },
  personalized: {
    France: { priceCents: 21900, stripePriceId: 'price_1UItOa3p35nLtrvwxeF9jsVi', stripeProductId: 'prod_VJWRDs5N1e8xt1' },
    Spain: { priceCents: 21900, stripePriceId: 'price_1UItOx3p35nLtrvw9hAv2ImK', stripeProductId: 'prod_VJWRqIb24uHaxs' },
    Germany: { priceCents: 24900, stripePriceId: 'price_1UItQ73p35nLtrvwDvq4ffR0', stripeProductId: 'prod_VJWTRd5nTTRtFi' },
    Italy: { priceCents: 23900, stripePriceId: 'price_1UItQg3p35nLtrvwWH1ZueJR', stripeProductId: 'prod_VJWTXL4KGJJC7b' },
    Turkey: { priceCents: 22900, stripePriceId: 'price_1UItR43p35nLtrvwbVmrZMl1', stripeProductId: 'prod_VJWUWOuLMJxpgB' },
    Monaco: { priceCents: 32900, stripePriceId: 'price_1UItRV3p35nLtrvwceTn0UZW', stripeProductId: 'prod_VJWUTI6yOV05cc' },
    UAE: { priceCents: 27900, stripePriceId: 'price_1UItRv3p35nLtrvwEhctZ0t8', stripeProductId: 'prod_VJWUxqz3ubBP8F' },
  },
  complex: {
    France: { priceCents: 28900, stripePriceId: 'price_1UItWc3p35nLtrvw8LaKtaPk', stripeProductId: 'prod_VJWZOdoFVLbd2l' },
    Spain: { priceCents: 28900, stripePriceId: 'price_1UItWz3p35nLtrvw7stbvzAU', stripeProductId: 'prod_VJWaO3sscdfSQA' },
    Germany: { priceCents: 31900, stripePriceId: 'price_1UItXN3p35nLtrvwFFyKd92Z', stripeProductId: 'prod_VJWatXQnR6vNed' },
    Italy: { priceCents: 30900, stripePriceId: 'price_1UItXg3p35nLtrvwKEheNOxn', stripeProductId: 'prod_VJWanOMGl3meJG' },
    Turkey: { priceCents: 29900, stripePriceId: 'price_1UItY03p35nLtrvw1BfFu9Sq', stripeProductId: 'prod_VJWbPL3xBKPqjK' },
    Monaco: { priceCents: 39900, stripePriceId: 'price_1UItYK3p35nLtrvwBSMRmm1d', stripeProductId: 'prod_VJWbUIM2UT5PUl' },
    UAE: { priceCents: 34900, stripePriceId: 'price_1UItYi3p35nLtrvwSToR72n7', stripeProductId: 'prod_VJWbsPra79sURE' },
  },
};

// "Other jurisdiction" — no country-specific fee, base price only.
export const DOCUMENT_DEFAULT_PRICES: Record<DocumentCategory, DocumentPriceOption> = {
  standard: { priceCents: 8900, stripePriceId: 'price_1UItc93p35nLtrvwrAOgo8WK', stripeProductId: 'prod_VJWf0NldhawoLX' },
  personalized: { priceCents: 12900, stripePriceId: 'price_1UItca3p35nLtrvwxz74gGZh', stripeProductId: 'prod_VJWfa8dAICGcIp' },
  complex: { priceCents: 19900, stripePriceId: 'price_1UItcs3p35nLtrvwL7GVNsyv', stripeProductId: 'prod_VJWgjgyh16ppyo' },
};

// Royaume-Uni : prix en livres, TVA comprise. Prix France convertis le 18/12/2026
// (1 € = 0,838 £) et arrondis à la livre. À garder identiques dans
// supabase/functions/create-document-checkout.
export const DOCUMENT_UK_PRICES: Record<DocumentCategory, DocumentPriceOption> = {
  standard: { priceCents: 15000, currency: 'gbp' },
  personalized: { priceCents: 18400, currency: 'gbp' },
  complex: { priceCents: 24200, currency: 'gbp' },
};

// « £150 » pour le Royaume-Uni, « €179 » ou « 179 € » ailleurs selon la langue.
export function withDocumentCurrency(
  amount: string,
  jurisdiction: string | null | undefined,
  lang = 'fr',
): string {
  if (jurisdiction === 'United Kingdom') return `£${amount}`;
  return /^en/.test(lang) ? `€${amount}` : `${amount} €`;
}

function isDocumentCategory(v: string | null | undefined): v is DocumentCategory {
  return v === 'standard' || v === 'personalized' || v === 'complex';
}

function isPricedCountry(v: string | null | undefined): v is DocumentPricedCountry {
  return !!v && (DOCUMENT_PRICED_COUNTRIES as readonly string[]).includes(v);
}

// A named country selected → that country's price for the category. Any
// other jurisdiction (including "Other jurisdiction" itself, and
// pre-existing options like Algeria/United States that aren't part of
// this pricing model) → the category's default price. null only for a
// category this table doesn't recognize (e.g. 'custom', quote-based).
export function resolveDocumentPrice(
  category: string | null | undefined,
  jurisdiction: string | null | undefined,
): DocumentPriceOption | null {
  if (!isDocumentCategory(category)) return null;
  if (jurisdiction === 'United Kingdom') return DOCUMENT_UK_PRICES[category];
  if (isPricedCountry(jurisdiction)) return DOCUMENT_COUNTRY_PRICES[category][jurisdiction];
  return DOCUMENT_DEFAULT_PRICES[category];
}

// Montant HT facturé à un client hors de France (prix TTC ÷ 1,20). Même calcul
// que create-document-checkout, où Stripe Tax ajoute la TVA éventuelle.
export function priceExclVat(
  priceInclVat: number,
  lang = 'fr',
  jurisdiction: string | null = null,
): string {
  const digits = (Math.round((priceInclVat * 100) / 1.2) / 100).toFixed(2);
  const local = /^(en|ar)/.test(lang) ? digits : digits.replace('.', ',');
  return withDocumentCurrency(local, jurisdiction, lang);
}
