import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";
import { EmptyState } from "../../shared/components/EmptyState";

/* Messages envoyés par les clients depuis l'accueil de leur espace
   (« Écrire à JurisWoo »). Ils sont stockés dans enterprise_inquiries,
   reconnus par le préfixe « Espace client — » dans la colonne company. */
const PREFIX = "Espace client — ";

export const Route = createFileRoute("/admin/client-messages")({
  component: ClientMessages,
});

type Status = "new" | "contacted" | "closed";
interface Msg {
  id: string;
  name: string;
  email: string;
  company: string | null;
  message: string | null;
  created_at: string;
  status: Status;
}
const STATUS_LABEL: Record<Status, string> = {
  new: "Nouveau",
  contacted: "Répondu",
  closed: "Clos",
};
const FILTERS: [string, string][] = [
  ["open", "À traiter"],
  ["all", "Tous"],
  ["closed", "Clos"],
];

function ClientMessages() {
  const [rows, setRows] = useState<Msg[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("open");

  const refetch = useCallback(async () => {
    setLoading(true);
    const { data, error: e } = await supabase
      .from("enterprise_inquiries")
      .select("id, name, email, company, message, created_at, status")
      .like("company", `${PREFIX}%`)
      .order("created_at", { ascending: false });
    if (e) setError(e.message);
    else {
      setError("");
      setRows((data as Msg[] | null) ?? []);
    }
    setLoading(false);
  }, []);
  useEffect(() => {
    void refetch();
  }, [refetch]);

  async function setStatus(id: string, status: Status) {
    const { error: e } = await supabase
      .from("enterprise_inquiries")
      .update({ status })
      .eq("id", id);
    if (e) return setError(e.message);
    setRows((r) => r.map((x) => (x.id === id ? { ...x, status } : x)));
  }

  const shown = rows.filter((r) =>
    filter === "all" ? true : filter === "closed" ? r.status === "closed" : r.status !== "closed",
  );
  const nbNew = rows.filter((r) => r.status === "new").length;

  return (
    <div className="adm-clients">
      <div
        className="adm-section-header"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <h2>Messages clients{nbNew ? ` (${nbNew} nouveau${nbNew > 1 ? "x" : ""})` : ""}</h2>
        <div style={{ display: "flex", gap: 8 }}>
          {FILTERS.map(([k, l]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className="adm-login-input"
              style={{
                width: "auto",
                cursor: "pointer",
                fontWeight: filter === k ? 700 : 400,
                borderColor: filter === k ? "#0e7c7b" : undefined,
              }}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
      <p style={{ margin: "0 0 16px", color: "#5b6878" }}>
        Messages envoyés par les clients depuis l'accueil de leur espace. Répondez par e-mail, puis
        passez le message en « Répondu ».
      </p>
      {error && <p className="adm-login-error">{error}</p>}

      {!loading && shown.length === 0 ? (
        <EmptyState
          icon="✉"
          title="Aucun message"
          body="Les messages de vos clients apparaîtront ici."
        />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {shown.map((m) => {
            const subject = (m.company ?? "").replace(PREFIX, "");
            const mailto = `mailto:${m.email}?subject=${encodeURIComponent(`Re : ${subject} — JurisWoo`)}&body=${encodeURIComponent(
              `Bonjour,\n\n\n\n---\nVotre message :\n${m.message ?? ""}\n\nL'équipe JurisWoo`,
            )}`;
            return (
              <article
                key={m.id}
                style={{
                  background: "#fff",
                  border: `1px solid ${m.status === "new" ? "#0e7c7b" : "#dde3ea"}`,
                  borderRadius: 12,
                  padding: 16,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 12,
                    flexWrap: "wrap",
                    alignItems: "baseline",
                  }}
                >
                  <div>
                    <b style={{ color: "#0f2a44" }}>{m.name}</b>{" "}
                    <span style={{ color: "#5b6878", fontSize: 14 }}>· {m.email}</span>
                  </div>
                  <span style={{ color: "#5b6878", fontSize: 13 }}>
                    {new Date(m.created_at).toLocaleString("fr-FR")}
                  </span>
                </div>
                <div
                  style={{ margin: "6px 0 10px", fontSize: 13, fontWeight: 600, color: "#0e7c7b" }}
                >
                  {subject}
                </div>
                <p style={{ margin: 0, whiteSpace: "pre-wrap", lineHeight: 1.55 }}>
                  {m.message ?? "—"}
                </p>
                <div
                  style={{
                    display: "flex",
                    gap: 10,
                    marginTop: 14,
                    flexWrap: "wrap",
                    alignItems: "center",
                  }}
                >
                  <a
                    href={mailto}
                    className="adm-login-input"
                    style={{
                      width: "auto",
                      textDecoration: "none",
                      fontWeight: 600,
                      color: "#0f2a44",
                    }}
                  >
                    Répondre par e-mail
                  </a>
                  <select
                    className="adm-login-input"
                    style={{ width: "auto" }}
                    value={m.status}
                    onChange={(e) => void setStatus(m.id, e.target.value as Status)}
                    aria-label="Statut du message"
                  >
                    {(Object.keys(STATUS_LABEL) as Status[]).map((s) => (
                      <option key={s} value={s}>
                        {STATUS_LABEL[s]}
                      </option>
                    ))}
                  </select>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
