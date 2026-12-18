import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, BellRing, Building2, Check, ChevronDown, FileText } from "lucide-react";
import "../pricing-page.css";
import { useTranslation } from "react-i18next";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { useFadeUp, scrollToId } from "../hooks/useFadeUp";
import { FORM_RES, FORM_NR } from "../shared/lib/creationMaquetteApi";
import {
  DOCUMENT_CATEGORY_KEYS,
  DOCUMENT_COUNTRY_PRICES,
  DOCUMENT_UK_PRICES,
  priceExclVat,
  withDocumentCurrency,
} from "../shared/lib/documentPricing";
import "../i18n";

export const Route = createFileRoute("/pricing")({
  component: PricingPage,
});

function Feature({ text }: { text: string }) {
  return (
    <li>
      <span className="jwp-tick" aria-hidden="true">
        <Check size={13} strokeWidth={2.5} />
      </span>
      <span>{text}</span>
    </li>
  );
}

function PricingPage() {
  useFadeUp();
  const { t, i18n } = useTranslation();
  const opts = { returnObjects: true } as const;

  const documentFeatures = t("pricing.documents.features", opts) as unknown as string[];
  const monitoringFeatures = t("pricing.monitoring.features", opts) as unknown as string[];
  const faqs = t("pricing.faq.items", opts) as unknown as [string, string][];

  return (
    <div className="jw pricing-page">
      <Navbar />
      <nav className="jwp-subnav" aria-label={t("pricing.subnav.label")}>
        <div className="jw-container jwp-subnav-inner">
          <a href="#documents">{t("pricing.subnav.documents")}</a>
          <a href="#incorporation">{t("pricing.subnav.incorporation")}</a>
          <a href="#monitoring">{t("pricing.subnav.monitoring")}</a>
          <a href="#faq">{t("pricing.subnav.faq")}</a>
        </div>
      </nav>
      <main>
        {/* HERO */}
        <section className="jwp-hero">
          <div className="jwp-hero-blob" aria-hidden="true" />
          <div className="jw-container jwp-hero-inner">
            <div className="fade-up">
              <span className="jwp-eyebrow">{t("pricing.hero.eyebrow")}</span>
              <h1 className="jwp-h1">{t("pricing.hero.title")}</h1>
              <p className="jwp-sub">{t("pricing.hero.subtitle")}</p>
              <div className="jwp-product-links">
                {[
                  { id: "documents", icon: FileText },
                  { id: "incorporation", icon: Building2 },
                  { id: "monitoring", icon: BellRing },
                ].map(({ id, icon: Icon }) => (
                  <a href={`#${id}`} key={id}>
                    <Icon size={20} aria-hidden="true" />
                    <span>{t(`pricing.subnav.${id}`)}</span>
                    <ArrowUpRight size={17} aria-hidden="true" />
                  </a>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* DOCUMENTS */}
        <section className="jwp-section" id="documents">
          <div className="jw-container jwp-service-layout">
            <div className="jw-section-head fade-up">
              <span className="jwp-service-icon" aria-hidden="true">
                <FileText size={25} />
              </span>
              <span className="jwp-eyebrow">{t("pricing.documents.eyebrow")}</span>
              <h2 className="jw-h2">{t("pricing.documents.title")}</h2>
              <p className="jw-h2-sub">{t("pricing.documents.subtitle")}</p>
            </div>
            <div className="jwp-plans-grid jwp-doc-plans">
              {DOCUMENT_CATEGORY_KEYS.map((category) => (
                <div className="jwp-plan fade-up" key={category}>
                  <h3>{t(`pricing.documents.categories.${category}.name`)}</h3>
                  <div className="jwp-price">
                    <b>€{DOCUMENT_COUNTRY_PRICES[category].France.priceCents / 100}</b>
                    <span>{t("pricing.documents.period")}</span>
                  </div>
                  <p className="jwp-tax-note">{t("pricing.documentsVatNote")}</p>
                  <p className="jwp-tax-note">
                    {t("pricing.clientVatNote", {
                      price: priceExclVat(
                        DOCUMENT_COUNTRY_PRICES[category].France.priceCents / 100,
                        i18n.language,
                      ),
                    })}
                  </p>
                  <p className="jwp-tax-note">
                    {t("pricing.ukPriceNote", {
                      ttc: withDocumentCurrency(
                        String(DOCUMENT_UK_PRICES[category].priceCents / 100),
                        "United Kingdom",
                      ),
                      ht: priceExclVat(
                        DOCUMENT_UK_PRICES[category].priceCents / 100,
                        i18n.language,
                        "United Kingdom",
                      ),
                    })}
                  </p>
                  <p className="jwp-plan-desc">
                    {t(`pricing.documents.categories.${category}.desc`)}
                  </p>
                  <div className="jwp-sep" />
                  <ul className="jwp-flist">
                    {documentFeatures.map((f) => (
                      <Feature key={f} text={f} />
                    ))}
                  </ul>
                  <div className="jwp-cta-wrap">
                    <Link to="/signup" className="jwp-cta jwp-cta-primary">
                      {t("pricing.documents.cta")}
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* COMPANY INCORPORATION */}
        <section className="jwp-section" id="incorporation">
          <div className="jw-container">
            <div className="jw-section-head fade-up">
              <span className="jwp-eyebrow">{t("pricing.incorporation.eyebrow")}</span>
              <h2 className="jw-h2">{t("pricing.incorporation.title")}</h2>
              <p className="jw-h2-sub">{t("pricing.incorporation.subtitle")}</p>
            </div>

            <h3 className="jwp-country-label">🇫🇷 {t("pricing.incorporation.france.title")}</h3>
            <p className="jwp-country-sub">{t("pricing.incorporation.mk.france")}</p>
            {/* Mêmes prix que le parcours « Créer mon entreprise » (FORM_RES / FORM_NR
                dans creationMaquette.ts) et que create-incorporation-checkout. */}
            <div className="jwp-plans-grid jwp-france-plans">
              {[
                {
                  key: "resStd",
                  price: FORM_RES.find((f) => f.id === "r-std")?.p ?? 99,
                  tax: "vat",
                  fees: "resFees",
                },
                {
                  key: "resPre",
                  price: FORM_RES.find((f) => f.id === "r-pre")?.p ?? 199,
                  tax: "vat",
                  fees: "resFees",
                },
                { key: "nr", price: FORM_NR[0]?.p ?? 400, tax: "noVat", fees: "nrFees" },
              ].map((plan, i) => (
                <div
                  key={plan.key}
                  className="jwp-plan fade-up"
                  style={{ transitionDelay: `${i * 80}ms` }}
                >
                  <h3>{t(`pricing.incorporation.mk.${plan.key}`)}</h3>
                  <div className="jwp-price">
                    <b>€{plan.price}</b>
                  </div>
                  <p className="jwp-tax-note">{t(`pricing.incorporation.mk.${plan.tax}`)}</p>
                  <p className="jwp-tax-note">{t(`pricing.incorporation.mk.${plan.fees}`)}</p>
                  <p className="jwp-plan-desc">{t(`pricing.incorporation.mk.${plan.key}Desc`)}</p>
                  <div className="jwp-cta-wrap">
                    <Link to="/signup" className="jwp-cta jwp-cta-secondary">
                      {t("pricing.incorporation.france.cta")}
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* LEGAL MONITORING */}
        <section className="jwp-section" id="monitoring">
          <div className="jw-container jwp-service-layout">
            <div className="jw-section-head fade-up">
              <span className="jwp-service-icon" aria-hidden="true">
                <BellRing size={25} />
              </span>
              <span className="jwp-eyebrow">{t("pricing.monitoring.eyebrow")}</span>
              <h2 className="jw-h2">{t("pricing.monitoring.title")}</h2>
              <p className="jw-h2-sub">{t("pricing.monitoring.subtitle")}</p>
            </div>
            <div className="jwp-plans-grid jwp-single-plan">
              <div className="jwp-plan fade-up">
                <div className="jwp-price">
                  <b>€{t("pricing.monitoring.price")}</b>
                  <span>{t("pricing.monitoring.period")}</span>
                </div>
                <p className="jwp-tax-note">{t("pricing.excludingVat")}</p>
                <p className="jwp-plan-desc">{t("pricing.monitoring.trialNote")}</p>
                <div className="jwp-sep" />
                <ul className="jwp-flist">
                  {monitoringFeatures.map((f) => (
                    <Feature key={f} text={f} />
                  ))}
                </ul>
                <div className="jwp-cta-wrap">
                  <Link to="/signup" className="jwp-cta jwp-cta-primary">
                    {t("pricing.monitoring.cta")}
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="jwp-section" id="faq">
          <div className="jw-container">
            <div className="jwp-faq-box fade-up">
              <div className="jw-section-head">
                <h2 className="jw-h2">{t("pricing.faq.title")}</h2>
              </div>
              <div className="jwp-faq-grid">
                {faqs.map(([q, a]) => (
                  <details className="jwp-faq-card" key={q}>
                    <summary>
                      {q}
                      <ChevronDown size={18} aria-hidden="true" />
                    </summary>
                    <p>{a}</p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* BOTTOM CTA */}
        <section className="jwp-section">
          <div className="jw-container">
            <div className="jwp-strip fade-up">
              <div>
                <h3>{t("pricing.bottom.title")}</h3>
                <p>{t("pricing.bottom.text")}</p>
              </div>
              <div className="jwp-strip-actions">
                <button className="jwp-strip-btn" onClick={() => scrollToId("documents")}>
                  {t("pricing.bottom.primary")}
                </button>
                <a href="mailto:global@juriswoo.com" className="jwp-strip-ghost">
                  {t("pricing.bottom.ghost")}
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
