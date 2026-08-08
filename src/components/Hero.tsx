import { useTranslation } from "react-i18next";
import { COUNTRY_TAGS_SHORT } from "../constants/wizardOptions";
import { scrollToId } from "../hooks/useFadeUp";

const HERO_CLAUSES: Array<[string, boolean]> = [
  ["Confidentiality", true],
  ["Termination", true],
  ["Arbitration", false],
  ["GDPR", true],
  ["Exclusivity", false],
];

export function Hero() {
  const { t } = useTranslation();

  return (
    <section className="jw-hero" id="top">
      <div className="jw-blob jw-blob-r" aria-hidden="true" />
      <div className="jw-blob jw-blob-l" aria-hidden="true" />
      <div className="jw-container">
        <div className="jw-hero-grid">
          <div className="fade-up">
            <span className="jw-badge">{t("home.hero.badge")}</span>
            <h1 className="jw-h1">{t("home.hero.title")}</h1>
            <p className="jw-sub">{t("home.hero.subtitle")}</p>
            <div className="jw-cta-row">
              <button className="jw-btn jw-btn-primary" onClick={() => scrollToId("wizard")}>
                {t("home.hero.createDocument")}
              </button>
              <button className="jw-btn jw-btn-outline" onClick={() => scrollToId("documents")}>
                {t("home.hero.exploreTemplates")}
              </button>
            </div>
            <div className="jw-tags">
              {COUNTRY_TAGS_SHORT.map((c) => (
                <span className="jw-tag" key={c}>
                  {c}
                </span>
              ))}
            </div>
          </div>

          <div className="jw-hero-card fade-up" style={{ transitionDelay: "0.1s" }}>
            <div className="jw-hero-card-top">
              <strong>{t("home.hero.card.assistant")}</strong>
              <span className="jw-chip">{t("home.hero.card.step")}</span>
            </div>
            <div className="jw-hero-card-body">
              <div className="jw-progress">
                <i className="on" />
                <i className="on" />
                <i />
                <i />
              </div>
              <div className="jw-card-title">{t("home.hero.card.title")}</div>
              <p className="jw-card-subtitle">{t("home.hero.card.subtitle")}</p>

              <div className="jw-form-grid">
                <div className="jw-field">
                  <label className="jw-label">{t("home.hero.card.jurisdiction")}</label>
                  <select className="jw-select" defaultValue="France">
                    <option>France</option>
                    <option>Morocco</option>
                    <option>Spain</option>
                  </select>
                </div>
                <div className="jw-field">
                  <label className="jw-label">{t("home.hero.card.language")}</label>
                  <select className="jw-select" defaultValue="French + English">
                    <option>French + English</option>
                    <option>French</option>
                    <option>English</option>
                  </select>
                </div>
                <div className="jw-field">
                  <label className="jw-label">{t("home.hero.card.partyA")}</label>
                  <input className="jw-input" defaultValue="Alpha SAS" />
                </div>
                <div className="jw-field">
                  <label className="jw-label">{t("home.hero.card.partyB")}</label>
                  <input className="jw-input" defaultValue="Beta Trading LLC" />
                </div>
                <div className="jw-field full">
                  <label className="jw-label">{t("home.hero.card.clauses")}</label>
                  <div className="jw-pills">
                    {HERO_CLAUSES.map(([label, active]) => (
                      <span className={`jw-pill${active ? " on" : ""}`} key={label}>
                        {label}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="jw-field full">
                  <label className="jw-label">{t("home.hero.card.context")}</label>
                  <textarea
                    className="jw-textarea"
                    defaultValue="B2B partnership with revenue sharing between France and Morocco."
                  />
                </div>
              </div>

              <div className="jw-hero-card-footer">
                <span className="jw-note">{t("home.hero.card.outputs")}</span>
                <button
                  className="jw-btn jw-btn-primary jw-btn-sm"
                  onClick={() => scrollToId("wizard")}
                >
                  {t("home.hero.card.generate")}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
