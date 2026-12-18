import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { FORM_RES } from "../shared/lib/creationMaquetteApi";
import { DOCUMENT_COUNTRY_PRICES, priceExclVat } from "../shared/lib/documentPricing";

// Teaser for the homepage — mirrors the 3 real products shown in full on
// /pricing (src/routes/pricing.tsx), same jwp-plan card family, same
// source-of-truth constants (FORM_RES, the same table the incorporation flow uses) so this can't
// drift from the real prices. Kept intentionally light: one line per
// product rather than the full feature lists shown on the pricing page.
export function PricingSection() {
  const { t, i18n } = useTranslation();
  const franceFrom = Math.min(...FORM_RES.map((p) => p.p));

  return (
    <section
      className="jw-section jwp-plans"
      id="pricing"
      style={{ paddingTop: 60, paddingBottom: 60 }}
    >
      <div className="jw-container">
        <div className="jw-section-head fade-up" style={{ marginBottom: 40 }}>
          <h2 className="jw-h2">{t("pricing.teaser.title")}</h2>
          <p className="jw-h2-sub">{t("pricing.teaser.subtitle")}</p>
        </div>

        <div className="jwp-plans-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
          <div className="jwp-plan fade-up">
            <h3>{t("pricing.documents.title")}</h3>
            <div className="jwp-price">
              <b>€{DOCUMENT_COUNTRY_PRICES.standard.France.priceCents / 100}</b>
              <span>{t("pricing.documents.period")}</span>
            </div>
            <p
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: "var(--jw-muted)",
                marginTop: 2,
                marginBottom: 0,
              }}
            >
              {t("pricing.clientVatNote", {
                price: priceExclVat(
                  DOCUMENT_COUNTRY_PRICES.standard.France.priceCents / 100,
                  i18n.language,
                ),
              })}
            </p>
            <p className="jwp-plan-desc">{t("pricing.documents.desc")}</p>
            <div className="jwp-cta-wrap">
              <Link to="/signup" className="jwp-cta jwp-cta-secondary">
                {t("pricing.documents.cta")}
              </Link>
            </div>
          </div>

          <div className="jwp-plan featured fade-up" style={{ transitionDelay: "80ms" }}>
            <h3>{t("pricing.incorporation.title")}</h3>
            <div className="jwp-price">
              <b className="sm">€{franceFrom}</b>
              <span>{t("pricing.incorporation.france.title")}</span>
            </div>
            <p
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: "var(--jw-muted)",
                marginTop: 2,
                marginBottom: 0,
              }}
            >
              {t("pricing.incorporation.mk.vat")}
            </p>
            <p className="jwp-plan-desc">{t("pricing.incorporation.mk.france")}</p>
            <div className="jwp-cta-wrap">
              <Link to="/signup" className="jwp-cta jwp-cta-primary">
                {t("pricing.incorporation.france.cta")}
              </Link>
            </div>
          </div>

          <div className="jwp-plan fade-up" style={{ transitionDelay: "160ms" }}>
            <h3>{t("pricing.monitoring.title")}</h3>
            <div className="jwp-price">
              <b>€{t("pricing.monitoring.price")}</b>
              <span>{t("pricing.monitoring.period")}</span>
            </div>
            <p
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: "var(--jw-m uted)",
                marginTop: 2,
                marginBottom: 0,
              }}
            >
              {t("pricing.excludingVat")}
            </p>
            <p className="jwp-plan-desc">{t("pricing.monitoring.trialNote")}</p>
            <div className="jwp-cta-wrap">
              <Link to="/signup" className="jwp-cta jwp-cta-secondary">
                {t("pricing.monitoring.cta")}
              </Link>
            </div>
          </div>
        </div>

        <div className="jwp-see-full fade-up">
          <Link to="/pricing">{t("pricing.viewFullPricing")}</Link>
        </div>
      </div>
    </section>
  );
}
