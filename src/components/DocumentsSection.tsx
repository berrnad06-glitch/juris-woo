import { useTranslation } from "react-i18next";
import { scrollToId } from "../hooks/useFadeUp";

type Card = { title: string; desc: string };

export function DocumentsSection() {
  const { t } = useTranslation();
  const cards = t("home.documents.cards", { returnObjects: true }) as Card[];

  return (
    <section className="jw-section" id="documents">
      <div className="jw-container">
        <div className="jw-section-head fade-up">
          <h2 className="jw-h2">{t("home.documents.title")}</h2>
          <p className="jw-h2-sub">{t("home.documents.subtitle")}</p>
        </div>
        <div className="jw-grid-4">
          {cards.map((card, i) => (
            <article
              className="jw-doc-card fade-up"
              key={card.title}
              style={{ transitionDelay: `${i * 50}ms` }}
            >
              <b>{card.title}</b>
              <p>{card.desc}</p>
              <a
                className="jw-link-accent"
                href="#wizard"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToId("wizard");
                }}
              >
                {t("home.documents.useTemplate")}
              </a>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
