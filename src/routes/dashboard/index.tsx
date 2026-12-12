import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  Building2,
  FileText,
  FolderOpen,
  FilePlus2,
  Clock,
  MessageSquare,
  Send,
} from "lucide-react";
import { useClient } from "../../client/context/ClientContext";
import { useClientAuth } from "../../shared/context/AuthContext";
import { supabase } from "../../lib/supabaseClient";
import { StatusBadge, ResumePaymentAction } from "./documents";
import "./home.css";

/* Accueil de l'espace client (déc. 2026) : une page simple en trois temps.
   1. Les deux parcours : créer mon entreprise, créer un document.
   2. Mon espace : où sont rangés les documents et le dossier d'entreprise.
   3. À suivre : les derniers documents et ce qui attend une action. */

export const Route = createFileRoute("/dashboard/")({
  component: DashboardHome,
});

type Dossier = { payment_status: string; status: string } | null;

function dossierLabel(d: Dossier, t: (k: string, v: string) => string): string {
  if (!d) return t("dashboard.home.company.none", "Aucun dossier pour le moment");
  if (d.payment_status === "paid") return t("dashboard.home.company.done", "Dossier finalisé");
  if (d.payment_status === "deposit_paid")
    return t("dashboard.home.company.processing", "Dossier en cours de traitement par JurisWoo");
  return t("dashboard.home.company.draft", "Dossier commencé, à compléter");
}

function DashboardHome() {
  const { t } = useTranslation();
  const { documents } = useClient();
  const { user } = useClientAuth();
  const [dossier, setDossier] = useState<Dossier>(null);
  const [dossierLoaded, setDossierLoaded] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    void supabase
      .from("company_incorporation_requests")
      .select("payment_status, status, created_at")
      .eq("client_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .then(({ data }) => {
        setDossier((data?.[0] as Dossier) ?? null);
        setDossierLoaded(true);
      });
  }, [user]);

  const firstName = (user?.name || "").trim().split(/\s+/)[0] || "";
  const toPay = documents.filter((d) => d.status === "pending_payment");
  const ready = documents.filter((d) => d.status === "approved" || d.status === "delivered").length;
  const recent = documents.slice(0, 3);

  return (
    <div className="jwh">
      <header className="jwh-hello">
        <h1>
          {firstName
            ? t("dashboard.home.helloName", "Bonjour {{name}}", { name: firstName })
            : t("dashboard.home.hello", "Bonjour")}
        </h1>
        <p>{t("dashboard.home.question", "Que souhaitez-vous faire aujourd'hui ?")}</p>
      </header>

      {/* 1. Les deux parcours */}
      <section className="jwh-paths" aria-label={t("dashboard.home.pathsLabel", "Vos parcours")}>
        <Link to="/dashboard/company" className="jwh-path">
          <span className="jwh-path__icon">
            <Building2 size={26} aria-hidden="true" />
          </span>
          <span className="jwh-path__title">
            {t("dashboard.home.company.title", "Créer mon entreprise")}
          </span>
          <span className="jwh-path__desc">
            {t(
              "dashboard.home.company.desc",
              "Création de votre société en France, entièrement en ligne : statuts, dépôt du capital, annonce légale et immatriculation, jusqu'au Kbis.",
            )}
          </span>
          {dossierLoaded && <span className="jwh-path__status">{dossierLabel(dossier, t)}</span>}
          <span className="jwh-path__cta">
            {dossier
              ? t("dashboard.home.company.resume", "Reprendre mon dossier")
              : t("dashboard.home.company.start", "Commencer")}
            <ArrowRight size={16} aria-hidden="true" />
          </span>
        </Link>

        <Link to="/dashboard/new" className="jwh-path">
          <span className="jwh-path__icon">
            <FilePlus2 size={26} aria-hidden="true" />
          </span>
          <span className="jwh-path__title">
            {t("dashboard.home.document.title", "Créer un document")}
          </span>
          <span className="jwh-path__desc">
            {t(
              "dashboard.home.document.desc",
              "Contrats, statuts, procès-verbaux, CGV, documents RGPD… rédigés selon le droit du pays choisi et vérifiés par un professionnel du droit.",
            )}
          </span>
          <span className="jwh-path__status">
            {t("dashboard.home.document.delay", "Livraison sous 72 h")}
          </span>
          <span className="jwh-path__cta">
            {t("dashboard.home.document.start", "Créer un document")}
            <ArrowRight size={16} aria-hidden="true" />
          </span>
        </Link>
      </section>

      {/* 2. Mon espace : où tout est rangé */}
      <section className="jwh-section">
        <h2>{t("dashboard.home.space.title", "Mon espace")}</h2>
        <div className="jwh-space">
          <Link to="/dashboard/documents" className="jwh-tile">
            <FileText size={20} aria-hidden="true" />
            <span className="jwh-tile__body">
              <b>{t("dashboard.home.space.documents", "Mes documents")}</b>
              <small>
                {documents.length === 0
                  ? t(
                      "dashboard.home.space.documentsNone",
                      "Vos documents générés apparaîtront ici",
                    )
                  : t(
                      ready > 0
                        ? "dashboard.home.space.documentsReady"
                        : "dashboard.home.space.documentsCount",
                      ready > 0
                        ? "{{total}} document{{s}} · {{ready}} prêt{{rs}} à télécharger"
                        : "{{total}} document{{s}} en cours",
                      {
                        total: documents.length,
                        s: documents.length > 1 ? "s" : "",
                        ready,
                        rs: ready > 1 ? "s" : "",
                      },
                    )}
              </small>
            </span>
            <ArrowRight size={16} className="jwh-tile__arrow" aria-hidden="true" />
          </Link>
          <Link to="/dashboard/company" className="jwh-tile">
            <FolderOpen size={20} aria-hidden="true" />
            <span className="jwh-tile__body">
              <b>{t("dashboard.home.space.companyFile", "Dossier de mon entreprise")}</b>
              <small>
                {t(
                  "dashboard.home.space.companyFileDesc",
                  "Statuts, actes signés, attestations et Kbis",
                )}
              </small>
            </span>
            <ArrowRight size={16} className="jwh-tile__arrow" aria-hidden="true" />
          </Link>
          <button
            type="button"
            className={`jwh-tile${contactOpen ? " jwh-tile--on" : ""}`}
            onClick={() => setContactOpen((o) => !o)}
            aria-expanded={contactOpen}
          >
            <MessageSquare size={20} aria-hidden="true" />
            <span className="jwh-tile__body">
              <b>{t("dashboard.home.space.contact", "Écrire à JurisWoo")}</b>
              <small>
                {t(
                  "dashboard.home.space.contactDesc",
                  "Une question ? Notre équipe vous répond sous 72 h",
                )}
              </small>
            </span>
            <ArrowRight size={16} className="jwh-tile__arrow" aria-hidden="true" />
          </button>
        </div>
        {contactOpen && <ContactPanel name={user?.name || ""} email={user?.email || ""} />}
      </section>

      {/* 3. À suivre */}
      {documents.length > 0 && (
        <section className="jwh-section">
          <div className="jwh-section__head">
            <h2>
              {toPay.length
                ? t("dashboard.home.follow.titleAction", "À finaliser")
                : t("dashboard.home.follow.title", "Mes derniers documents")}
            </h2>
            <Link to="/dashboard/documents" className="jwh-link">
              {t("dashboard.home.follow.all", "Tout voir")}{" "}
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
          <ul className="jwh-list">
            {(toPay.length ? toPay.slice(0, 3) : recent).map((doc) => (
              <li key={doc.id} className="jwh-row">
                <span className="jwh-row__icon">
                  <FileText size={16} aria-hidden="true" />
                </span>
                <span className="jwh-row__main">
                  <b>{doc.document_type}</b>
                  <small>
                    <Clock size={12} aria-hidden="true" />{" "}
                    {new Date(doc.created_at).toLocaleDateString()} · {doc.jurisdiction}
                  </small>
                </span>
                <span className="jwh-row__status">
                  <StatusBadge status={doc.status} />
                </span>
                <span className="jwh-row__action">
                  {doc.status === "pending_payment" ? (
                    <ResumePaymentAction doc={doc} />
                  ) : (
                    <Link to="/dashboard/documents" className="jwh-btn">
                      {doc.status === "approved" || doc.status === "delivered"
                        ? t("dashboard.documents.open", "Ouvrir")
                        : t("dashboard.documents.track", "Suivre")}
                    </Link>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/* « Écrire à JurisWoo » : le message part dans la table enterprise_inquiries
   (insertion autorisée pour tout client connecté, lecture réservée à
   l'admin), avec « Espace client — <sujet> » dans la colonne company.
   L'admin les retrouve dans « Messages clients ». */
export const CLIENT_MESSAGE_PREFIX = "Espace client — ";
const SUBJECTS = [
  "Création d'entreprise",
  "Documents",
  "Paiement et facturation",
  "Autre question",
];

function ContactPanel({ name, email }: { name: string; email: string }) {
  const { t } = useTranslation();
  const [subject, setSubject] = useState(SUBJECTS[0] ?? "Autre question");
  const [message, setMessage] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [err, setErr] = useState("");

  async function send() {
    if (!message.trim()) {
      setErr(t("dashboard.home.contact.empty", "Écrivez votre message avant de l'envoyer."));
      return;
    }
    setErr("");
    setState("sending");
    const { error } = await supabase.from("enterprise_inquiries").insert({
      name: name || email,
      email,
      company: CLIENT_MESSAGE_PREFIX + subject,
      message: message.trim(),
    });
    if (error) {
      setState("error");
      return;
    }
    setState("sent");
    setMessage("");
  }

  if (state === "sent")
    return (
      <div className="jwh-contact jwh-contact--sent" role="status">
        <b>{t("dashboard.home.contact.sentTitle", "Message envoyé")}</b>
        <span>
          {t(
            "dashboard.home.contact.sentBody",
            "Notre équipe vous répond par e-mail sous 72 h, à l'adresse {{email}}.",
            { email },
          )}
        </span>
        <button type="button" className="jwh-btn" onClick={() => setState("idle")}>
          {t("dashboard.home.contact.another", "Écrire un autre message")}
        </button>
      </div>
    );

  return (
    <div className="jwh-contact">
      <div className="jwh-contact__row">
        <label htmlFor="jwh-subject">{t("dashboard.home.contact.subject", "Sujet")}</label>
        <select id="jwh-subject" value={subject} onChange={(e) => setSubject(e.target.value)}>
          {SUBJECTS.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>
      <div className="jwh-contact__row">
        <label htmlFor="jwh-message">{t("dashboard.home.contact.message", "Votre message")}</label>
        <textarea
          id="jwh-message"
          rows={5}
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
            setErr("");
          }}
          placeholder={t(
            "dashboard.home.contact.placeholder",
            "Décrivez votre question ou votre demande.",
          )}
        />
        {err && <span className="jwh-contact__err">{err}</span>}
      </div>
      {state === "error" && (
        <span className="jwh-contact__err">
          {t("dashboard.home.contact.error", "L'envoi a échoué. Réessayez dans un instant.")}
        </span>
      )}
      <button
        type="button"
        className="jwh-send"
        onClick={() => void send()}
        disabled={state === "sending"}
      >
        <Send size={16} aria-hidden="true" />
        {state === "sending"
          ? t("dashboard.home.contact.sending", "Envoi…")
          : t("dashboard.home.contact.send", "Envoyer le message")}
      </button>
      <small className="jwh-contact__note">
        {t("dashboard.home.contact.note", "Réponse par e-mail sous 72 h.")}
      </small>
    </div>
  );
}
