import { useTranslation } from "react-i18next";

const ICONS = ["AI", "🌍", "✓"];

type Panel = { title: string; body: string };

export function WhySection() {
  const { t } = useTranslation();
  const panels = t("home.why.panels", { returnObjects: true }) as Panel[];

  return (
    <section className="jw-section" id="why">
      <div className="jw-container">
        <div className="jw-section-head fade-up">
          <h2 className="jw-h2">{t("home.why.title")}</h2>
          <p className="jw-h2-sub">{t("home.why.subtitle")}</p>
        </div>
        <div className="jw-grid-3">
          {panels.map((p, i) => (
            <article
              className="jw-panel fade-up"
              key={p.title}
              style={{ transitionDelay: `${i * 50}ms` }}
            >
              <div className="jw-panel-icon">{ICONS[i]}</div>
              <h3>{p.title}</h3>
              <p>{p.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
