import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchPlans, formatAmount, type PlanRow } from "../shared/lib/plans";

type PlanKey = "essential" | "business" | "premium" | "enterprise";
const PLAN_KEYS: PlanKey[] = ["essential", "business", "premium", "enterprise"];

type Plan = {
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

function Feature({ text, no, ai }: { text: string; no?: boolean; ai?: boolean }) {
  return (
    <li className={no ? "no" : ai ? "ai" : undefined}>
      <span className="jwp-tick" aria-hidden="true">{no ? "✕" : "✓"}</span>
      <span>{text}</span>
    </li>
  );
}

export function PricingSection() {
  const { t } = useTranslation();
  const opts = { returnObjects: true } as const;
  const plans = PLAN_KEYS.map((k) => t(`pricing.plans.${k}`, opts) as unknown as Plan);

  // Real prices/quotas come from the plans table (Phase 10) — editorial
  // copy (badge, desc, feature bullets, cta label) stays static/localized.
  const [planRows, setPlanRows] = useState<PlanRow[] | null>(null);
  useEffect(() => {
    void fetchPlans().then(setPlanRows);
  }, []);
  const priceFor = (key: PlanKey): string | null => {
    const row = planRows?.find((r) => r.id === key);
    return row ? formatAmount(row) : null;
  };

  return (
    <section className="jw-section jwp-plans" id="pricing" style={{ paddingTop: 60, paddingBottom: 60 }}>
      <div className="jw-container">
        <div className="jw-section-head fade-up" style={{ marginBottom: 40 }}>
          <h2 className="jw-h2">{t("pricing.teaser.title")}</h2>
          <p className="jw-h2-sub">{t("pricing.hero.note")}</p>
        </div>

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
                  {plan.g1.map((f) => <Feature key={f} text={f} />)}x
                  {plan.g1x.map((f) => <Feature key={f} text={f} no />)}
                </ul>

                <div className="jwp-sep" />
                <span className="jwp-glabel">{t("pricing.groups.ai")}</span>
                <ul className="jwp-flist">
                  {plan.g2ai.map((f) => <Feature key={f} text={f} ai />)}
                  {plan.g2.map((f) => <Feature key={f} text={f} />)}
                </ul>

                <div className="jwp-cta-wrap">
                  {custom ? (
                    <Link to="/signup" search={{ plan: "enterprise" }} className="jwp-cta jwp-cta-secondary">
                      {plan.cta}
                    </Link>
                  ) : (
                    <Link to="/signup" className={`jwp-cta ${featured ? "jwp-cta-primary" : "jwp-cta-secondary"}`}>
                      {plan.cta}
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="jwp-see-full fade-up">
          <Link to="/pricing">{t("pricing.viewFullPricing")}</Link>
        </div>
      </div>
    </section>
  );
}
