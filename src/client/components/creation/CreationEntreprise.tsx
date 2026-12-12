import { useEffect, useRef, useState } from "react";
import { supabase } from "../../../lib/supabaseClient";
import { useClientAuth } from "../../../shared/context/AuthContext";
import { CompanyIncorporationWizard } from "../CompanyIncorporationWizard";
import { callCreateIncorporationCheckout } from "../../../shared/lib/incorporationCheckout";
import {
  INCORPORATION_BUCKET,
  getIncorporationDocSignedUrl,
} from "../../../shared/lib/incorporationUpload";
import {
  mountCreation,
  blankServer,
  sanitizeAdmin,
  flatAnswers,
  type MkServer,
} from "../../../shared/lib/creationMaquetteApi";
import { listDossierFiles, legacyToMk, safeFileName } from "../../../shared/lib/creationDossier";
import "./creation.css";
import { uiT } from "../../../shared/i18n/uiAutoTranslate";

// « Créer mon entreprise » : le parcours de la maquette du client, branché sur
// le vrai dossier (company_incorporation_requests), le stockage des pièces,
// le paiement Stripe en deux fois et le suivi saisi par JurisWoo dans l'admin.

interface Row {
  id: string;
  country: string;
  answers: Record<string, string> | null;
  payment_status: "unpaid" | "deposit_paid" | "paid" | "refunded";
  status: string;
  mandate_signed_at?: string | null;
}

const FONT_HREF =
  "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Source+Serif+4:opsz,wght@8..60,400;8..60,600&display=swap";

function parseJson(v: string | undefined): unknown {
  if (!v) return null;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
}

export function CreationEntreprise() {
  const { user } = useClientAuth();
  const [phase, setPhase] = useState<"loading" | "legacy" | "ready" | "error">("loading");
  const rootRef = useRef<HTMLDivElement>(null);
  const appRef = useRef<ReturnType<typeof mountCreation> | null>(null);
  const rowRef = useRef<Row | null>(null);
  const initRef = useRef<{ state: unknown; server: MkServer } | null>(null);
  const saveTimer = useRef<number | null>(null);
  const pending = useRef<unknown>(null);
  const creating = useRef<Promise<string | null> | null>(null);

  // Police de la maquette (Source Serif pour les actes).
  useEffect(() => {
    if (document.querySelector(`link[href="${FONT_HREF}"]`)) return;
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = FONT_HREF;
    document.head.appendChild(l);
  }, []);

  async function serverFor(row: Row | null): Promise<MkServer> {
    const srv = blankServer();
    if (!row) return srv;
    srv.paymentStatus = row.payment_status === "refunded" ? "unpaid" : row.payment_status;
    srv.status = row.status;
    srv.admin = sanitizeAdmin(parseJson(row.answers?.["mk_admin"]));
    const { files, jwFiles } = await listDossierFiles(row.id);
    srv.files = files;
    srv.jwFiles = jwFiles;
    return srv;
  }

  async function fetchRow(id: string): Promise<Row | null> {
    const { data } = await supabase
      .from("company_incorporation_requests")
      .select("id, country, answers, payment_status, status, mandate_signed_at")
      .eq("id", id)
      .maybeSingle();
    return (data as Row) ?? null;
  }

  // Chargement du dernier dossier du client.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from("company_incorporation_requests")
        .select("id, country, answers, payment_status, status, mandate_signed_at")
        .eq("client_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (cancelled) return;
      if (error) {
        setPhase("error");
        return;
      }
      let row: Row | null = (data as Row) ?? null;
      let state: unknown = null;
      if (row) {
        const mk = parseJson(row.answers?.["mk"]);
        if (mk) state = mk;
        else if (row.payment_status !== "unpaid" || row.country !== "France") {
          // Dossier ouvert avec l'ancien parcours et déjà payé (ou d'un autre
          // pays) : il reste suivi dans l'écran d'origine.
          setPhase("legacy");
          return;
        } else if (row.status === "in_progress") {
          state = legacyToMk(row.answers ?? {});
        } else {
          row = null; // brouillon clos : on repart d'un nouveau dossier
        }
      }
      rowRef.current = row;
      const server = await serverFor(row);
      const params = new URLSearchParams(window.location.search);
      if (row && params.get("checkout") === "success" && params.get("req") === row.id) {
        const wanted = params.get("phase") === "balance" ? "paid" : "deposit_paid";
        if (
          (wanted === "paid" && server.paymentStatus !== "paid") ||
          (wanted === "deposit_paid" && server.paymentStatus === "unpaid")
        ) {
          server.returning = true;
        }
      }
      if (params.has("checkout")) {
        window.history.replaceState(null, "", window.location.pathname);
      }
      if (cancelled) return;
      initRef.current = { state, server };
      setPhase("ready");
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  async function ensureRow(): Promise<string | null> {
    if (rowRef.current) return rowRef.current.id;
    if (!user) return null;
    if (!creating.current) {
      creating.current = (async () => {
        const { data, error } = await supabase
          .from("company_incorporation_requests")
          .insert({ client_id: user.id, country: "France", answers: {} })
          .select("id, country, answers, payment_status, status, mandate_signed_at")
          .single();
        if (error || !data) {
          creating.current = null;
          return null;
        }
        rowRef.current = data as Row;
        return (data as Row).id;
      })();
    }
    return creating.current;
  }

  async function writeState(state: unknown): Promise<boolean> {
    const id = await ensureRow();
    const row = rowRef.current;
    if (!id || !row || row.payment_status !== "unpaid") return false;
    const s = state as {
      step: number;
      forme: string | null;
      formule: string | null;
      sign: string | null;
      signAt: string | null;
      dir: { prenom: string; nom: string; email: string };
    };
    const answers = { ...(row.answers ?? {}), ...flatAnswers(state), mk: JSON.stringify(state) };
    const patch: Record<string, unknown> = {
      answers,
      legal_form: s.forme,
      plan: s.formule,
      current_step_index: s.step,
      mandate_signature_status: s.sign ? "signed" : "unsigned",
      mandate_signer_name: s.sign ? `${s.dir.prenom} ${s.dir.nom}`.trim() : null,
      mandate_signer_email: s.sign ? s.dir.email || null : null,
      // Horodatage de la première signature, conservé tant qu'elle reste valable.
      mandate_signed_at: s.sign ? row.mandate_signed_at || new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase
      .from("company_incorporation_requests")
      .update(patch)
      .eq("id", id);
    if (!error) {
      row.answers = answers;
      row.mandate_signed_at = patch["mandate_signed_at"] as string | null;
    }
    return !error;
  }

  function scheduleSave(state: unknown) {
    pending.current = JSON.parse(JSON.stringify(state));
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      void flush();
    }, 700);
  }

  async function flush(): Promise<boolean> {
    if (saveTimer.current) {
      window.clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    const s = pending.current;
    pending.current = null;
    if (!s) return true;
    return writeState(s);
  }

  function openUrlLater(getUrl: () => Promise<string | null>) {
    const w = window.open("", "_blank");
    void getUrl().then((url) => {
      if (url && w) w.location.href = url;
      else if (w) w.close();
    });
  }

  async function refreshServer() {
    const row = rowRef.current;
    if (!row) return;
    const fresh = await fetchRow(row.id);
    if (!fresh) return;
    rowRef.current = { ...fresh, answers: { ...(fresh.answers ?? {}) } };
    const srv = await serverFor(rowRef.current);
    appRef.current?.update(srv);
    return srv;
  }

  // Montage du parcours une fois les données prêtes.
  useEffect(() => {
    if (phase !== "ready" || !rootRef.current || !initRef.current) return;
    const { state, server } = initRef.current;
    const app = mountCreation(
      rootRef.current,
      {
        save: scheduleSave,
        confirm: (msg: string) => window.confirm(uiT(msg)),
        async upload(pieceId: string, file: File) {
          const id = await ensureRow();
          if (!id) return { ok: false, message: "dossier introuvable" };
          const folder = `${id}/${pieceId}`;
          const path = `${folder}/${safeFileName(file.name)}`;
          const { error } = await supabase.storage
            .from(INCORPORATION_BUCKET)
            .upload(path, file, { upsert: true, contentType: "application/pdf" });
          if (error) return { ok: false, message: error.message };
          // Une seule pièce par emplacement : l'ancienne version est retirée.
          const { data: old } = await supabase.storage.from(INCORPORATION_BUCKET).list(folder);
          const stale = (old ?? []).map((o) => `${folder}/${o.name}`).filter((p) => p !== path);
          if (stale.length) await supabase.storage.from(INCORPORATION_BUCKET).remove(stale);
          return { ok: true, name: file.name, path };
        },
        viewFile(pieceId: string) {
          const f = appRefServer()?.files[pieceId];
          if (f) openUrlLater(() => getIncorporationDocSignedUrl(f.path));
        },
        viewJw(docId: string, download: boolean) {
          const f = appRefServer()?.jwFiles[docId];
          if (f) openUrlLater(() => getIncorporationDocSignedUrl(f.path, download));
        },
        async payDeposit(s: unknown, promoCode?: string) {
          pending.current = JSON.parse(JSON.stringify(s));
          const ok = await flush();
          const id = rowRef.current?.id;
          if (!ok || !id)
            return "Votre dossier n’a pas pu être enregistré. Vérifiez votre connexion et réessayez.";
          const res = await callCreateIncorporationCheckout(id, "deposit", promoCode);
          if (!res.ok) return res.message;
          window.location.href = res.url;
          return null;
        },
        async payBalance() {
          const id = rowRef.current?.id;
          if (!id) return "Dossier introuvable.";
          const res = await callCreateIncorporationCheckout(id, "balance");
          if (!res.ok) return res.message;
          window.location.href = res.url;
          return null;
        },
      },
      state,
      server,
    );
    appRef.current = app;
    let srvNow = server;
    function appRefServer() {
      return srvNow;
    }
    const origUpdate = app.update;
    app.update = (s2: MkServer) => {
      srvNow = s2;
      origUpdate(s2);
    };

    // Retour de Stripe : le webhook peut avoir quelques secondes de retard.
    let tries = 0;
    let poll: number | null = null;
    if (server.returning) {
      poll = window.setInterval(async () => {
        tries += 1;
        const srv = await refreshServer();
        const done = srv && srv.paymentStatus !== server.paymentStatus;
        if (done || tries > 30) {
          if (poll) window.clearInterval(poll);
          if (!done && srv) {
            srv.returning = false;
            app.update(srv);
          }
        }
      }, 3000);
    }
    const onUnload = () => {
      void flush();
    };
    window.addEventListener("beforeunload", onUnload);
    return () => {
      if (poll) window.clearInterval(poll);
      window.removeEventListener("beforeunload", onUnload);
      void flush();
      app.destroy();
      appRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  if (phase === "legacy") return <CompanyIncorporationWizard />;
  if (phase === "error") {
    return (
      <div className="mkc">
        <div className="card">
          Votre dossier n’a pas pu être chargé. Rechargez la page ou contactez-nous.
        </div>
      </div>
    );
  }
  return (
    <div className="mkc" ref={rootRef}>
      {phase === "loading" ? <div className="card">Chargement de votre dossier…</div> : null}
    </div>
  );
}
