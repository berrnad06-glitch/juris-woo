import { useTranslation } from "react-i18next";

type Step = { title: string; body: string };

export function HowItWorksSection() {
  const { t } = useTranslation();
  const steps = t("home.howItWorks.steps", { returnObjects: true }) as Step[];

  return (
    <section className="jw-section" id="how-it-works">
      <div className="jw-container">
        <div className="jw-section-head fade-up">
          <h2 className="jw-h2">{t("home.howItWorks.title")}</h2>
          <p className="jw-h2-sub">{t("home.howItWorks.subtitle")}</p>
        </div>
        <div className="jw-grid-4">
          {steps.map((s, i) => (
            <article
              className="jw-step-card fade-up"
              key={s.title}
              style={{ transitionDelay: `${i * 50}ms` }}
            >
              <div className="jw-step-num">{i + 1}</div>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
