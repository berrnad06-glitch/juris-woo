import { useTranslation } from "react-i18next";

export function Footer() {
  const { t } = useTranslation();

  return (
    <footer className="jw-footer">
      <div className="jw-container">
        <div className="jw-footer-inner">
          <div>
            <img src="/juriswoo%20logo%20.jpeg" alt="JurisWoo" className="jw-footer-logo-img" />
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
