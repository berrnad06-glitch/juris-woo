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
          <span className="jwh-path__art">
            <CompanyArt />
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
          <span className="jwh-path__art">
            <DocumentArt />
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

/* Illustrations des deux parcours (SVG dessinés pour JurisWoo, aux couleurs
   de la plateforme : bleu marine #0F2A44, vert canard #0E7C7B). */
function CompanyArt() {
  return (
    <svg viewBox="0 0 240 140" width="100%" height="100%" aria-hidden="true">
      <ellipse cx="120" cy="128" rx="96" ry="7" fill="#d6e2ef" />
      <rect x="40" y="70" width="44" height="58" rx="3" fill="#cfe7e5" />
      {[78, 92, 106].map((y) => (
        <g key={y}>
          <rect x="48" y={y} width="10" height="8" rx="1.5" fill="#fff" />
          <rect x="66" y={y} width="10" height="8" rx="1.5" fill="#fff" />
        </g>
      ))}
      <rect x="84" y="24" width="72" height="104" rx="4" fill="#0f2a44" />
      <rect x="84" y="24" width="72" height="10" rx="4" fill="#1b3b5c" />
      {[44, 60, 76, 92].map((y) => (
        <g key={y}>
          {[94, 110, 126, 142].map((x) => (
            <rect
              key={x}
              x={x - 2}
              y={y}
              width="10"
              height="10"
              rx="1.5"
              fill={(x + y) % 3 === 0 ? "#7fd1c7" : "#e8f1fb"}
            />
          ))}
        </g>
      ))}
      <rect x="110" y="108" width="20" height="20" rx="2" fill="#0e7c7b" />
      <circle cx="126" cy="118" r="1.4" fill="#fff" />
      <rect x="118" y="10" width="2" height="14" fill="#0f2a44" />
      <path d="M120 10h16l-4 4 4 4h-16z" fill="#0e7c7b" />
      <rect x="156" y="84" width="40" height="44" rx="3" fill="#e1ebf6" />
      {[92, 106].map((y) => (
        <g key={y}>
          <rect x="163" y={y} width="10" height="8" rx="1.5" fill="#fff" />
          <rect x="179" y={y} width="10" height="8" rx="1.5" fill="#fff" />
        </g>
      ))}
      <circle cx="212" cy="104" r="12" fill="#0e7c7b" opacity="0.85" />
      <circle cx="204" cy="112" r="9" fill="#2a9d8f" />
      <rect x="210" y="112" width="3" height="16" fill="#1b3b5c" />
      <circle cx="28" cy="110" r="9" fill="#2a9d8f" />
      <rect x="27" y="116" width="2.5" height="12" fill="#1b3b5c" />
    </svg>
  );
}

function DocumentArt() {
  return (
    <svg viewBox="0 0 240 140" width="100%" height="100%" aria-hidden="true">
      <ellipse cx="120" cy="128" rx="90" ry="7" fill="#d6e2ef" />
      <rect
        x="62"
        y="22"
        width="92"
        height="104"
        rx="6"
        fill="#dbe6f2"
        transform="rotate(-6 108 74)"
      />
      <rect
        x="78"
        y="14"
        width="92"
        height="112"
        rx="6"
        fill="#fff"
        stroke="#c9d6e4"
        strokeWidth="1.5"
      />
      <rect x="90" y="28" width="46" height="7" rx="3.5" fill="#0f2a44" />
      {[44, 54, 64, 74, 84].map((y, i) => (
        <rect key={y} x="90" y={y} width={i === 4 ? 40 : 68} height="4" rx="2" fill="#c9d6e4" />
      ))}
      <path
        d="M92 108c6-8 10 4 16-3s8 2 14-2"
        fill="none"
        stroke="#0f2a44"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="150" cy="104" r="14" fill="#0e7c7b" />
      <circle cx="150" cy="104" r="9.5" fill="none" stroke="#fff" strokeWidth="1.5" />
      <path
        d="M145 104l3.5 3.5 6.5-7"
        fill="none"
        stroke="#fff"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M143 116l-4 12 7-4 4 6 3-12" fill="#0b6564" />
      <g transform="rotate(38 192 70)">
        <rect x="186" y="30" width="12" height="70" rx="3" fill="#0f2a44" />
        <rect x="186" y="30" width="12" height="12" rx="3" fill="#0e7c7b" />
        <path d="M186 100h12l-6 12z" fill="#e8c27a" />
        <path d="M190.5 108h3l-1.5 4z" fill="#0f2a44" />
      </g>
    </svg>
  );
}
