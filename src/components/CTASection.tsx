import { useTranslation } from "react-i18next";

export function CTASection() {
  const { t } = useTranslation();

  return (
    <section className="jw-section">
      <div className="jw-container">
        <div className="jw-gradient-box jw-cta-box fade-up">
          <div>
            <h2 className="jw-h2">{t("home.cta.title")}</h2>
            <p>{t("home.cta.body")}</p>
          </div>
          <a className="jw-btn jw-btn-primary" href="mailto:global@juriswoo.com">
            {t("home.cta.talkToExpert")}
          </a>
        </div>
      </div>
    </section>
  );
}
