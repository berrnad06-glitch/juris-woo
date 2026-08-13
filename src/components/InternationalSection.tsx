import { useTranslation } from "react-i18next";
import { COUNTRY_TAGS_LONG } from "../constants/wizardOptions";

export function InternationalSection() {
  const { t } = useTranslation();

  return (
    <section className="jw-section jw-section-international" id="international">
      <div className="jw-container">
        <div className="jw-gradient-box fade-up">
          <h2 className="jw-h2">{t("home.international.title")}</h2>
          <p>{t("home.international.body")}</p>
          <div className="jw-tags" style={{ marginTop: 18 }}>
            {COUNTRY_TAGS_LONG.map((c) => (
              <span className="jw-tag jw-tag-strong" key={c}>
                {c}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
