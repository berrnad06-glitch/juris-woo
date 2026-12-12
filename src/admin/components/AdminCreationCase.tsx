import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Eye, Upload, Loader2, FileDown } from "lucide-react";
import { supabase } from "../../lib/supabaseClient";
import {
  INCORPORATION_BUCKET,
  getIncorporationDocSignedUrl,
} from "../../shared/lib/incorporationUpload";
import { listDossierFiles, safeFileName } from "../../shared/lib/creationDossier";
import {
  dossierView,
  blankServer,
  sanitizeAdmin,
  printDocs,
  SUIVI,
  OPTIONS,
  type MkAdmin,
  type MkServer,
  type MkDoc,
} from "../../shared/lib/creationMaquetteApi";
import "../../client/components/creation/creation.css";

// Suivi d'un dossier du parcours « Créer mon entreprise » (maquette du
// client). Tout ce que JurisWoo saisit ici est enregistré dans
// answers.mk_admin et apparaît aussitôt dans l'étape « Suivi du dossier »
// du client : étape de la procédure, contresignature du mandat, documents
// transmis (annonce légale, synthèses du guichet unique, Kbis) et options
// payées par lien de paiement.

interface Row {
  id: string;
  answers: Record<string, string> | null;
  plan: string | null;
  price_cents: number | null;
  deposit_paid_cents: number | null;
  balance_paid_cents: number | null;
  payment_status: "unpaid" | "deposit_paid" | "paid" | "refunded";
  status: string;
  profiles: { name: string; email: string } | null;
}

const JW_DOCS: { id: string; l: string; stage: number }[] = [
  { id: "annonce", l: "Annonce légale (attestation de parution)", stage: 3 },
  { id: "gu", l: "Synthèse Guichet unique", stage: 4 },
  { id: "gube", l: "Synthèse Guichet unique des bénéficiaires effectifs", stage: 4 },
  { id: "kbis", l: "Extrait Kbis", stage: 5 },
];

const nowStr = () =>
  new Date().toLocaleString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
const eur = (c: number | null) =>
  c === null
    ? "—"
    : (c / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) +
      " €";

function parse(v: string | undefined): unknown {
  if (!v) return null;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
}

export function AdminCreationCase({ id }: { id: string }) {
  const [row, setRow] = useState<Row | null>(null);
  const [srv, setSrv] = useState<MkServer>(blankServer());
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [preview, setPreview] = useState<MkDoc | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const pendingDoc = useRef<string | null>(null);

  async function load() {
    const { data } = await supabase
      .from("company_incorporation_requests")
      .select(
        "id, answers, plan, price_cents, deposit_paid_cents, balance_paid_cents, payment_status, status, profiles!client_id(name, email)",
      )
      .eq("id", id)
      .maybeSingle();
    if (!data) return;
    const r = data as unknown as Row;
    const s = blankServer();
    s.paymentStatus = r.payment_status === "refunded" ? "unpaid" : r.payment_status;
    s.status = r.status;
    s.admin = sanitizeAdmin(parse(r.answers?.["mk_admin"]));
    const lists = await listDossierFiles(r.id);
    s.files = lists.files;
    s.jwFiles = lists.jwFiles;
    setRow(r);
    setSrv(s);
  }

  useEffect(() => {
    void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [id]);

  async function saveAdmin(next: MkAdmin, extra: Record<string, unknown> = {}) {
    setMsg("");
    // Relecture juste avant l'écriture pour ne pas écraser les réponses du client.
    const { data: fresh, error: readErr } = await supabase
      .from("company_incorporation_requests")
      .select("answers")
      .eq("id", id)
      .maybeSingle();
    if (readErr || !fresh) {
      setMsg("Lecture du dossier impossible.");
      return false;
    }
    const answers = {
      ...((fresh as { answers: Record<string, string> | null }).answers ?? {}),
      mk_admin: JSON.stringify(next),
    };
    const { error } = await supabase
      .from("company_incorporation_requests")
      .update({ answers, ...extra, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (error) {
      setMsg(`Enregistrement impossible : ${error.message}`);
      return false;
    }
    await load();
    return true;
  }

  if (!row) return null;
  const view = dossierView(parse(row.answers?.["mk"]), srv);
  const paid = srv.paymentStatus !== "unpaid";
  const paid2 = srv.paymentStatus === "paid";
  const stage = paid2 && srv.jwFiles["kbis"] ? 5 : Math.min(srv.admin.suivi, 4);

  // Le statut du dossier suit l'étape : « delivered » ouvre le paiement du
  // solde au client (contrôlé par create-incorporation-checkout).
  function statusFor(suivi: number) {
    return suivi >= 4 ? "delivered" : suivi >= 1 ? "in_review" : "submitted";
  }

  // Mail au client à chaque étape validée et au dépôt du Kbis
  // (fonction incorporation-notify). Un échec d'envoi ne bloque rien.
  async function notifyClient(event: "stage" | "kbis", stage?: number) {
    const { data, error } = await supabase.functions.invoke("incorporation-notify", {
      body: { requestId: id, event, stage },
    });
    if (error || !(data as { sent?: boolean } | null)?.sent) {
      setMsg("Enregistré, mais le mail au client n'a pas pu être envoyé.");
    } else {
      setMsg(event === "kbis" ? "✓ Kbis déposé — le client a été prévenu par e-mail." : "✓ Étape validée — le client a été prévenu par e-mail.");
    }
  }

  async function setStage(n: number) {
    if (!paid) return;
    const target = Math.min(Math.max(n, 0), 4);
    const next = { ...srv.admin, suivi: target };
    if (target >= 2 && !next.jwSign) next.jwSign = nowStr();
    setBusy("stage");
    const ok = await saveAdmin(next, { status: statusFor(target) });
    if (ok && target > srv.admin.suivi && target >= 1) await notifyClient("stage", target);
    setBusy("");
  }

  async function countersign(on: boolean) {
    setBusy("sign");
    await saveAdmin({ ...srv.admin, jwSign: on ? nowStr() : null });
    setBusy("");
  }

  async function setOpt(k: string, field: "optPaid" | "optSent", on: boolean) {
    const next = { ...srv.admin, [field]: { ...srv.admin[field] } };
    if (on) next[field][k] = nowStr();
    else delete next[field][k];
    setBusy(`${field}-${k}`);
    await saveAdmin(next);
    setBusy("");
  }

  function pickUpload(docId: string) {
    pendingDoc.current = docId;
    fileRef.current?.click();
  }

  async function onFile(ev: React.ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0];
    const docId = pendingDoc.current;
    ev.target.value = "";
    if (!file || !docId || !row) return;
    if (file.type !== "application/pdf") {
      setMsg("Seuls les fichiers PDF sont acceptés.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setMsg("Le fichier dépasse 10 Mo.");
      return;
    }
    setBusy(`up-${docId}`);
    const folder = `${row.id}/jw-${docId}`;
    const path = `${folder}/${safeFileName(file.name)}`;
    const { error } = await supabase.storage
      .from(INCORPORATION_BUCKET)
      .upload(path, file, { upsert: true, contentType: "application/pdf" });
    if (error) {
      setMsg(`Dépôt impossible : ${error.message}`);
      setBusy("");
      return;
    }
    const { data: old } = await supabase.storage.from(INCORPORATION_BUCKET).list(folder);
    const stale = (old ?? []).map((o) => `${folder}/${o.name}`).filter((p) => p !== path);
    if (stale.length) await supabase.storage.from(INCORPORATION_BUCKET).remove(stale);
    const ok = await saveAdmin({ ...srv.admin, jwAt: { ...srv.admin.jwAt, [docId]: nowStr() } });
    if (ok && docId === "kbis") await notifyClient("kbis");
    setBusy("");
  }

  function open(path: string, download = false) {
    const w = window.open("", "_blank");
    void getIncorporationDocSignedUrl(path, download).then((url) => {
      if (url && w) w.location.href = url;
      else w?.close();
    });
  }

  const clientPieces = view.pieces.filter((p) => p.k === "client");
  const s = view.state;

  return (
    <div className="adm-clients">
      <input
        ref={fileRef}
        type="file"
        accept="application/pdf"
        style={{ display: "none" }}
        onChange={onFile}
      />
      <Link
        to="/admin/incorporation"
        className="adm-btn adm-btn--sm adm-btn--ghost"
        style={{ marginBottom: 16 }}
      >
        ← Retour aux dossiers
      </Link>
      {msg && (
        <div
          className={msg.startsWith("✓") ? "note" : "jw-auth-error"}
          style={{ marginBottom: 12, ...(msg.startsWith("✓") ? { color: "#0f766e" } : {}) }}
        >
          {msg}
        </div>
      )}

      <section className="adm-section">
        <div className="adm-section-header">
          <h2>
            {view.company || "Société sans nom"} · {view.forme ?? "—"}
          </h2>
        </div>
        <div className="jw-summary">
          <div className="jw-summary-row">
            <span>Client</span>
            <div>
              {row.profiles?.name ?? "—"} ({row.profiles?.email ?? "—"})
            </div>
          </div>
          <div className="jw-summary-row">
            <span>Catégorie</span>
            <div>{view.category}</div>
          </div>
          <div className="jw-summary-row">
            <span>Formule</span>
            <div>
              {view.price ? (
                <>
                  {view.price.formule.n} — honoraires {eur(view.price.honoHT)} HT
                  {view.price.nr ? " (sans TVA)" : ` (${eur(view.price.honoTotal)} TTC)`}
                  <br />
                  {view.price.lines.map(([l, c]) => `${l} : ${eur(c)}`).join(" · ")}
                  <br />
                  <b>Total {eur(view.price.total)}</b> — à la commande {eur(view.price.first)}, à la
                  remise du Kbis {eur(view.price.second)}
                </>
              ) : (
                "—"
              )}
            </div>
          </div>
          <div className="jw-summary-row">
            <span>Paiement</span>
            <div>
              {paid2
                ? `Payé en totalité (1er paiement ${eur(row.deposit_paid_cents)}, solde ${eur(row.balance_paid_cents)})`
                : paid
                  ? `1er paiement de ${eur(row.deposit_paid_cents)} réglé — solde en attente`
                  : "Non payé (dossier en cours de saisie par le client)"}
            </div>
          </div>
          <div className="jw-summary-row">
            <span>Dirigeant</span>
            <div>
              {view.director || "—"}
              {s.dir.email ? ` · ${s.dir.email}` : ""}
            </div>
          </div>
          <div className="jw-summary-row">
            <span>Siège</span>
            <div>{view.siege || "—"}</div>
          </div>
          <div className="jw-summary-row">
            <span>Capital</span>
            <div>{view.capital.toLocaleString("fr-FR")} €</div>
          </div>
          <div className="jw-summary-row">
            <span>Avancement client</span>
            <div>Étape {s.step + 1} sur 13</div>
          </div>
        </div>
      </section>

      <section className="adm-section" style={{ marginTop: 20 }}>
        <div className="adm-section-header">
          <h2>Suivi du dossier</h2>
        </div>
        {!paid && (
          <p style={{ color: "var(--jw-muted, #5d6b78)" }}>
            Le suivi démarre lorsque le client a réglé l’acompte.
          </p>
        )}
        <ol style={{ listStyle: "none", padding: 0, margin: "0 0 14px", display: "grid", gap: 8 }}>
          {SUIVI.map(([t, d], k) => (
            <li
              key={t}
              style={{
                opacity: k <= stage && paid ? 1 : 0.45,
                borderLeft: "3px solid #1f7a63",
                paddingLeft: 12,
              }}
            >
              <b>
                {k <= stage && paid ? "✓ " : ""}
                {t}
              </b>
              <br />
              <span style={{ fontSize: 14, color: "#5d6b78" }}>{d}</span>
            </li>
          ))}
        </ol>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="adm-btn adm-btn--sm adm-btn--ghost"
            disabled={!paid || srv.admin.suivi <= 0 || !!busy}
            onClick={() => setStage(srv.admin.suivi - 1)}
          >
            ← Étape précédente
          </button>
          <button
            type="button"
            className="adm-btn adm-btn--sm"
            disabled={!paid || srv.admin.suivi >= 4 || !!busy}
            onClick={() => setStage(srv.admin.suivi + 1)}
          >
            {srv.admin.suivi >= 4
              ? "Dernière étape atteinte"
              : `Passer à « ${SUIVI[srv.admin.suivi + 1]?.[0]} »`}
          </button>
          <button
            type="button"
            className="adm-btn adm-btn--sm adm-btn--ghost"
            disabled={!paid || !!busy}
            onClick={() => countersign(!srv.admin.jwSign)}
          >
            {srv.admin.jwSign
              ? `Mandat contresigné le ${srv.admin.jwSign} — annuler`
              : "Contresigner le mandat"}
          </button>
        </div>
        <p style={{ fontSize: 13, color: "#5d6b78", marginTop: 10 }}>
          À l’étape « Dossier déposé au guichet unique », le client peut régler le solde. L’étape «
          Kbis disponible » s’affiche dès que le solde est réglé et le Kbis déposé ci-dessous.
        </p>
      </section>

      <section className="adm-section" style={{ marginTop: 20 }}>
        <div className="adm-section-header">
          <h2>Documents transmis par JurisWoo</h2>
        </div>
        <div className="clt-doc-checklist">
          {JW_DOCS.map((d) => {
            const f = srv.jwFiles[d.id];
            return (
              <div className="clt-doc-checklist__row" key={d.id}>
                <div className="clt-doc-checklist__info">
                  <span className="clt-doc-checklist__name">{d.l}</span>
                  <span className="clt-doc-checklist__desc">
                    {f
                      ? `Transmis le ${srv.admin.jwAt[d.id] ?? "—"} · ${f.name}`
                      : `Attendu à l’étape « ${SUIVI[d.stage]?.[0]} »`}
                  </span>
                </div>
                <div className="clt-doc-checklist__actions">
                  {f && (
                    <button
                      type="button"
                      className="upload-btn upload-btn--view"
                      onClick={() => open(f.path)}
                    >
                      <Eye size={13} className="upload-btn__icon" aria-hidden="true" />
                      <span>Voir</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="upload-btn upload-btn--upload"
                    disabled={busy === `up-${d.id}`}
                    onClick={() => pickUpload(d.id)}
                  >
                    {busy === `up-${d.id}` ? (
                      <Loader2 size={13} className="jw-btn-spinner" aria-hidden="true" />
                    ) : (
                      <Upload size={13} className="upload-btn__icon" aria-hidden="true" />
                    )}
                    <span>{f ? "Remplacer" : "Déposer (PDF)"}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="adm-section" style={{ marginTop: 20 }}>
        <div className="adm-section-header">
          <h2>Pièces du client</h2>
        </div>
        <div className="clt-doc-checklist">
          {clientPieces.map((p) => {
            const f = srv.files[p.id];
            const asked = s.files[p.id] === "__jw";
            const opt = OPTIONS[p.id];
            // La domiciliation demandée à JurisWoo est réglée avec le premier paiement ;
            // seules les traductions (sur devis) passent par un lien de paiement.
            const included = p.id === "domic" || !!(p as { incl?: number }).incl;
            return (
              <div className="clt-doc-checklist__row" key={p.id}>
                <div className="clt-doc-checklist__info">
                  <span className="clt-doc-checklist__name">{p.l}</span>
                  <span className="clt-doc-checklist__desc">
                    {f
                      ? `Reçu · ${f.name}`
                      : asked
                        ? `Demandé à JurisWoo${opt ? ` — ${opt.l}${included ? " (réglée avec le premier paiement)" : " (sur devis)"}` : ""}`
                        : (p as { incl?: number }).incl
                          ? "Inclus dans la formule non-résident (fourni par JurisWoo)"
                          : p.opt
                            ? "Facultatif — non fourni"
                            : p.later
                              ? "À fournir plus tard"
                              : "Non fourni"}
                    {asked && opt && !included && srv.admin.optSent[p.id]
                      ? ` · lien envoyé le ${srv.admin.optSent[p.id]}`
                      : ""}
                    {asked && opt && !included && srv.admin.optPaid[p.id]
                      ? ` · payée le ${srv.admin.optPaid[p.id]}`
                      : ""}
                  </span>
                </div>
                <div className="clt-doc-checklist__actions">
                  {f && (
                    <button
                      type="button"
                      className="upload-btn upload-btn--view"
                      onClick={() => open(f.path)}
                    >
                      <Eye size={13} className="upload-btn__icon" aria-hidden="true" />
                      <span>Voir</span>
                    </button>
                  )}
                  {asked && opt && !included && (
                    <>
                      <button
                        type="button"
                        className="adm-btn adm-btn--sm adm-btn--ghost"
                        disabled={!!busy}
                        onClick={() => setOpt(p.id, "optSent", !srv.admin.optSent[p.id])}
                      >
                        {srv.admin.optSent[p.id] ? "Lien envoyé ✓" : "Lien de paiement envoyé"}
                      </button>
                      <button
                        type="button"
                        className="adm-btn adm-btn--sm"
                        disabled={!!busy}
                        onClick={() => setOpt(p.id, "optPaid", !srv.admin.optPaid[p.id])}
                      >
                        {srv.admin.optPaid[p.id] ? "Payée ✓ (annuler)" : "Marquer payée"}
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="adm-section" style={{ marginTop: 20 }}>
        <div className="adm-section-header">
          <h2>Actes générés par la plateforme</h2>
          {view.docs.length > 0 && (
            <button
              type="button"
              className="adm-btn adm-btn--sm"
              onClick={() => printDocs(view.docs)}
            >
              <FileDown size={14} aria-hidden="true" /> Tous les actes (PDF)
            </button>
          )}
        </div>
        <p style={{ fontSize: 14, color: "#5d6b78", marginTop: 0 }}>
          {s.sign
            ? `Signés électroniquement par ${view.director} le ${s.signAt}.`
            : "Pas encore signés par le client."}
          {view.hosted
            ? s.hebSign
              ? ` Attestation d’hébergement signée par ${s.siege.hebNom} le ${s.hebSignAt}.`
              : " Signature de l’hébergeur en attente."
            : ""}
        </p>
        <div className="clt-doc-checklist">
          {view.docs.map((d) => (
            <div className="clt-doc-checklist__row" key={d.id}>
              <div className="clt-doc-checklist__info">
                <span className="clt-doc-checklist__name">{d.t}</span>
                <span className="clt-doc-checklist__desc">{d.d}</span>
              </div>
              <div className="clt-doc-checklist__actions">
                <button
                  type="button"
                  className="upload-btn upload-btn--view"
                  onClick={() => setPreview(d)}
                >
                  <Eye size={13} className="upload-btn__icon" aria-hidden="true" />
                  <span>Aperçu</span>
                </button>
                <button
                  type="button"
                  className="upload-btn upload-btn--upload"
                  onClick={() => printDocs([d])}
                >
                  <FileDown size={13} className="upload-btn__icon" aria-hidden="true" />
                  <span>PDF</span>
                </button>
              </div>
            </div>
          ))}
          {view.docs.length === 0 && <p>Le client n’a pas encore choisi sa forme juridique.</p>}
        </div>
      </section>

      {preview && (
        <div className="mkc">
          <div
            className="ov"
            onClick={(e) => {
              if (e.target === e.currentTarget) setPreview(null);
            }}
          >
            <div className="mod" role="dialog" aria-modal="true" aria-label={preview.t}>
              <div className="mhead">
                <b>{preview.t}</b>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" className="btn" onClick={() => printDocs([preview])}>
                    Enregistrer en PDF
                  </button>
                  <button type="button" className="btn pri" onClick={() => setPreview(null)}>
                    Fermer
                  </button>
                </div>
              </div>
              {/* Contenu produit par les modèles d'actes : toutes les saisies y sont échappées. */}
              <div className="paper" dangerouslySetInnerHTML={{ __html: preview.html }} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
