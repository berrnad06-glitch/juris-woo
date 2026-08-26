import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { useFadeUp, scrollToId } from "../hooks/useFadeUp";
import { fetchPlans, formatAmount, type PlanRow } from "../shared/lib/plans";
import "../i18n";

// ⚠️ All add-on prices from internal prototype.
// Confirm with client (nadir1306) before enabling any purchase flow.
// ⚠️ Payment/Stripe NOT wired this phase. All plan CTAs → /signup for now.
// AI doc quotas confirmed by client (corrected pricing file, Aug 13).

type PlanKey = "essential" | "business" | "premium" | "enterprise";
const PLAN_KEYS: PlanKey[] = ["essential", "business", "premium", "enterprise"];

type Plan = {
  badge: string;
  name: string;
  price: string;
  period: string;
  desc: string;
  g1: string[];
  g1x: string[];
  g2ai: string[];
  g2: string[];
  cta: string;
};
type Row = { group?: string; label?: string; values?: string[] };
type AddonCard = { title: string; items: [string, string][] };
type DefCard = { title: string; text: string };

export const Route = createFileRoute("/pricing")({
  component: PricingPage,
});

function Feature({ text, no, ai }: { text: string; no?: boolean; ai?: boolean }) {
  return (
    <li className={no ? "no" : ai ? "ai" : undefined}>
      <span className="jwp-tick" aria-hidden="true">
        {no ? "✕" : "✓"}
      </span>
      <span>{text}</span>
    </li>
  );
}

function Cell({ value }: { value: string }) {
  if (value === "✓") return <span className="jwp-yes">✓</span>;
  if (value === "✕") return <span className="jwp-no">✕</span>;
  return <>{value}</>;
}

function PricingPage() {
  useFadeUp();
  const { t } = useTranslation();
  const opts = { returnObjects: true } as const;

  const plans = PLAN_KEYS.map((k) => t(`pricing.plans.${k}`, opts) as unknown as Plan);

  // Real prices/quotas come from the plans table (Phase 10) — editorial
  // copy (badge, desc, feature bullets, cta label, comparison rows) stays
  // static/localized.
  const [planRows, setPlanRows] = useState<PlanRow[] | null>(null);
  useEffect(() => {
    void fetchPlans().then(setPlanRows);
  }, []);
  const priceFor = (key: PlanKey): string | null => {
    const row = planRows?.find((r) => r.id === key);
    return row ? formatAmount(row) : null;
  };

  const rows = t("pricing.comparison.rows", opts) as unknown as Row[];
  const addons = t("pricing.addons.cards", opts) as unknown as AddonCard[];
  const neverItems = t("pricing.addons.never.items", opts) as unknown as string[];
  const faqs = t("pricing.faq.items", opts) as unknown as [string, string][];
  const defCards = t("pricing.definitions.cards", opts) as unknown as DefCard[];

  return (
    <div className="jw">
      <Navbar />
      <nav className="jwp-subnav" aria-label={t("pricing.subnav.label")}>
        <div className="jw-container jwp-subnav-inner">
          <a href="#plans">{t("pricing.subnav.plans")}</a>
          <a href="#comparison">{t("pricing.subnav.comparison")}</a>
          <a href="#addons">{t("pricing.subnav.addons")}</a>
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
              <p className="jwp-note">{t("pricing.hero.note")}</p>
              <div className="jwp-clarity">
                <span className="jwp-clarity-label">{t("pricing.hero.clarityLabel")}</span>
                <p>{t("pricing.hero.clarityText")}</p>
              </div>
            </div>
          </div>
        </section>

        {/* PLANS */}
        <section className="jwp-plans" id="plans">
          <div className="jw-container">
            <div className="jwp-plans-grid">
              {plans.map((plan, i) => {
                const key = PLAN_KEYS[i]!;
                const featured = key === "premium";
                const custom = key === "enterprise";
                return (
                  <div
                    key={key}
                    className={`jwp-plan fade-up${featured ? " featured" : ""}`}
                    style={{ transitionDelay: `${i * 80}ms` }}
                  >
                    {featured && <span className="jwp-reco">{t("pricing.recommended")}</span>}
                    <h3>{key.toUpperCase()}</h3>
                    <div className="jwp-price">
                      <b className={custom ? "sm" : undefined}>
                        {custom ? plan.price : priceFor(key) !== null ? `€${priceFor(key)}` : "…"}
                      </b>
                      {plan.period && <span>{plan.period}</span>}
                    </div>
                    <p className="jwp-plan-desc">{plan.desc}</p>

                    <div className="jwp-sep" />
                    <span className="jwp-glabel">{t("pricing.groups.monitoring")}</span>
                    <ul className="jwp-flist">
                      {plan.g1.map((f) => (
                        <Feature key={f} text={f} />
                      ))}
                      {plan.g1x.map((f) => (
                        <Feature key={f} text={f} no />
                      ))}
                    </ul>

                    <div className="jwp-sep" />
                    <span className="jwp-glabel">{t("pricing.groups.ai")}</span>
                    <ul className="jwp-flist">
                      {plan.g2ai.map((f) => (
                        <Feature key={f} text={f} ai />
                      ))}
                      {plan.g2.map((f) => (
                        <Feature key={f} text={f} />
                      ))}
                    </ul>

                    <div className="jwp-cta-wrap">
                      {custom ? (
                        <Link
                          to="/signup"
                          search={{ plan: "enterprise" }}
                          className="jwp-cta jwp-cta-secondary"
                        >
                          {plan.cta}
                        </Link>
                      ) : (
                        <Link
                          to="/signup"
                          className={`jwp-cta ${featured ? "jwp-cta-primary" : "jwp-cta-secondary"}`}
                        >
                          {plan.cta}
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* COMPARISON */}
        <section className="jwp-section" id="comparison">
          <div className="jw-container">
            <div className="jw-section-head fade-up">
              <h2 className="jw-h2">{t("pricing.comparison.title")}</h2>
              <p className="jw-h2-sub">{t("pricing.comparison.subtitle")}</p>
            </div>
            <div className="jwp-table-wrap fade-up">
              <table className="jwp-table">
                <thead>
                  <tr>
                    <th>{t("pricing.comparison.feature")}</th>
                    {plans.map((p) => (
                      <th key={p.name}>{p.name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) =>
                    row.group ? (
                      <tr key={`g${i}`} className="jwp-grouprow">
                        <td colSpan={5}>{row.group}</td>
                      </tr>
                    ) : (
                      <tr key={row.label}>
                        <td className="jwp-feat">{row.label}</td>
                        {(row.values ?? []).map((v, j) => (
                          <td key={j}>
                            <Cell value={v} />
                          </td>
                        ))}
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* DEFINITIONS */}
        <section className="jwp-section" id="definitions">
          <div className="jw-container">
            <div className="jw-section-head fade-up">
              <h2 className="jw-h2">{t("pricing.definitions.title")}</h2>
              <p className="jw-h2-sub">{t("pricing.definitions.subtitle")}</p>
            </div>
            <div className="jwp-defs-grid">
              {defCards.map((card, i) => (
                <div
                  key={card.title}
                  className="jwp-def-card fade-up"
                  style={{ transitionDelay: `${i * 80}ms` }}
                >
                  <h3>{card.title}</h3>
                  <p>{card.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ADD-ONS */}
        <section className="jwp-section" id="addons">
          <div className="jw-container">
            <div className="jw-section-head fade-up">
              <h2 className="jw-h2">{t("pricing.addons.title")}</h2>
              <p className="jw-h2-sub">{t("pricing.addons.subtitle")}</p>
            </div>
            <div className="jwp-grid-2">
              {addons.map((card, i) => (
                <div
                  key={card.title}
                  className="jwp-addon fade-up"
                  style={{ transitionDelay: `${i * 80}ms` }}
                >
                  <h3>{card.title}</h3>
                  {card.items.map(([label, price]) => (
                    <div className="jwp-addon-row" key={label}>
                      <span>{label}</span>
                      <b>{price}</b>
                    </div>
                  ))}
                </div>
              ))}
              <div className="jwp-addon note fade-up" style={{ transitionDelay: "240ms" }}>
                <h3>{t("pricing.addons.note.title")}</h3>
                <p>{t("pricing.addons.note.text")}</p>
              </div>
              <div className="jwp-addon never fade-up" style={{ transitionDelay: "320ms" }}>
                <h3>{t("pricing.addons.never.title")}</h3>
                {neverItems.map((item) => (
                  <div className="jwp-addon-row" key={item}>
                    <span>{item}</span>
                  </div>
                ))}
                <p className="jwp-addon-caption">{t("pricing.addons.never.caption")}</p>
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
                  <div className="jwp-faq-card" key={q}>
                    <h3>{q}</h3>
                    <p>{a}</p>
                  </div>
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
                <button className="jwp-strip-btn" onClick={() => scrollToId("plans")}>
                  {t("pricing.bottom.primary")}
                </button>
                <Link
                  to="/signup"
                  search={{ plan: "enterprise" }}
                  className="jwp-strip-ghost"
                >
                  {t("pricing.bottom.ghost")}
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
