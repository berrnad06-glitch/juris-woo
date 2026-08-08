import { useTranslation } from "react-i18next";

export function Footer() {
  const { t } = useTranslation();

  return (
    <footer className="jw-footer">
      <div className="jw-container">
        <div className="jw-footer-inner">
          <div>
            <span className="jw-brand">
              <span className="jw-brand-dot" />
              <span className="jw-brand-text sm">JurisWoo</span>
            </span>
            <small>{t("home.footer.tagline")}</small>
          </div>
          <div>
            <small>{t("home.footer.contact")}</small>
            <small>{t("home.footer.rights")}</small>
          </div>
        </div>
      </div>
    </footer>
  );
}
