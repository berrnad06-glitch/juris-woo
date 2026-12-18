import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { supabase } from "../../lib/supabaseClient";
import { callCreateDocumentCheckout } from "../../shared/lib/documentCheckout";
import { callRedeemMonitoringDocumentCredit } from "../../shared/lib/monitoringDocumentCredit";
import { fetchCatalog, formatDocumentPrice, type CatalogRow } from "../../shared/lib/catalog";
import { fetchCompanyProfile } from "../../shared/lib/companyProfile";
import { EnterpriseInquiryModal } from "../../client/components/EnterpriseInquiryModal";
import type { WizardAuth } from "../WizardSection";
import {
  CATS,
  CLAUSE_POOL,
  COUNTRIES,
  DOCS,
  INCOTERMS,
  OTHER_COUNTRY,
  Q,
  WORLD,
  type CountryConfig,
  type DocConfig,
  type Field,
} from "./config";
import "./documentWizard.css";
import { UiTranslated } from "../../shared/i18n/UiTranslated";

/* Parcours « Créer un document » v2 : 6 étapes, questions propres à chaque
   document (config.ts) et adaptées au pays du droit applicable. L'envoi
   reste identique à l'ancien assistant : une ligne document_requests
   (statut pending_payment) puis Stripe Checkout, ou le crédit gratuit
   « mentions légales ». Toutes les réponses détaillées partent dans
   type_answers, que generate-document injecte déjà dans le prompt. */

type Val = string | string[] | boolean | undefined;
type Answers = Record<string, Val>;

const STEPS: [string, string][] = [
  ["Document", "Type de document"],
  ["Cadre juridique", "Pays, langue, litiges"],
  ["Les parties", "Qui signe"],
  ["Questions du document", "Adaptées au document et au pays"],
  ["Clauses", "Protections"],
  ["Validation", "Récapitulatif"],
];
const LANGS: [string, string][] = [
  ["Français", "French"],
  ["Anglais", "English"],
  ["Espagnol", "Spanish"],
  ["Italien", "Italian"],
  ["Turc", "Turkish"],
  ["Arabe", "Arabic"],
  ["Russe", "Russian"],
];
const FREE_LEGAL_NOTICE_CATALOG_ID = "mentions_legales";
const TYPES: Record<string, string> = {
  societe: "Société",
  ei: "Entrepreneur individuel",
  particulier: "Particulier",
};
const GENERIC: DocConfig = {
  id: "generic",
  catalogId: "",
  cat: "",
  name: "Document sur mesure",
  desc: "",
  price: 0,
  parties: ["Partie A", "Partie B"],
  clauses: [],
  sections: [
    {
      t: "Votre besoin",
      f: [
        { id: "objet", l: "Objet du document", t: "area", req: 1, full: 1 },
        Q["dateEffet"]!,
        { id: "montant", l: "Montant en jeu", t: "money" },
      ],
    },
  ],
};
const CATEGORY_MAP: Record<string, string> = {
  Creation: "gov",
  Commercial: "com",
  Employment: "rh",
  Compliance: "rgpd",
  International: "intl",
};
const COUNTRY_BY_KEY: Record<string, string> = Object.fromEntries(
  Object.entries(COUNTRIES).map(([fr, c]) => [c.key, fr]),
);

function parseAmount(raw: Val): number | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/[^\d.]/g, "");
  if (!cleaned) return null;
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) ? n : null;
}
const isEmpty = (v: Val) => v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
const fmt = (v: Val) =>
  Array.isArray(v)
    ? v.length
      ? v.join(", ")
      : "—"
    : v === undefined || v === ""
      ? "—"
      : typeof v === "boolean"
        ? v
          ? "Oui"
          : "Non"
        : v;
const readableKey = (label: string) =>
  label.charAt(0) + label.slice(1).replace(/[A-Z]/g, (c) => c.toLowerCase());

export function DocumentWizard({ auth = { mode: "public" } }: { auth?: WizardAuth }) {
  const [step, setStep] = useState(1);
  const [cat, setCat] = useState("all");
  const [search, setSearch] = useState("");
  const [catalogId, setCatalogId] = useState("");
  const [ans, setAns] = useState<Answers>({ nbAssocies: "2" });
  const [errors, setErrors] = useState<Record<string, boolean>>({});
  const [catalogRows, setCatalogRows] = useState<CatalogRow[]>([]);
  const [cgv, setCgv] = useState(false);
  const [cgvErr, setCgvErr] = useState(false);
  const [promoCode, setPromoCode] = useState("");
  // Mentions légales : prix TTC pour les résidents, HT pour les non-résidents.
  const [residesInFrance, setResidesInFrance] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submittedDocId, setSubmittedDocId] = useState<string | null>(null);
  const [inquiryOpen, setInquiryOpen] = useState(false);
  const [docError, setDocError] = useState(false);

  useEffect(() => {
    void fetchCatalog().then(setCatalogRows);
  }, []);
  // Pré-remplit la partie A avec le profil « Mon entreprise » s'il existe.
  useEffect(() => {
    if (auth.mode !== "dashboard") return;
    void fetchCompanyProfile(auth.clientId).then((p) => {
      if (!p) return;
      setAns((a) => ({
        ...a,
        A_nom: a["A_nom"] || p.company_name || "",
        A_pays: a["A_pays"] || (p.country ? COUNTRY_BY_KEY[p.country] || p.country : ""),
      }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.mode === "dashboard" ? auth.clientId : null]);

  const row = catalogRows.find((r) => r.id === catalogId);
  const doc: DocConfig =
    DOCS.find((d) => d.catalogId === catalogId) ??
    (row ? { ...GENERIC, catalogId: row.id, name: row.name_fr || row.name } : GENERIC);
  const law = (ans["c_droit"] as string) || "";
  const C = (country?: string): CountryConfig => COUNTRIES[country || law] || OTHER_COUNTRY;
  const tok = (s: string) =>
    s.replace(/\{(\w+)\}/g, (m, k) => String((C() as unknown as Record<string, unknown>)[k] ?? m));
  const jurisdictionKey = law === "Autre pays" ? "Other" : C().key;
  const isQuote = law === "Autre pays";
  const isLegalNotice = catalogId === FREE_LEGAL_NOTICE_CATALOG_ID;
  const freeLegalNotice =
    auth.mode === "dashboard" &&
    auth.hasFreeLegalNoticeCredit &&
    catalogId === FREE_LEGAL_NOTICE_CATALOG_ID;

  const set = (k: string, v: Val) => {
    setAns((a) => {
      const next = { ...a, [k]: v };
      if (k === "c_droit") {
        next["c_langue"] = (COUNTRIES[v as string] || OTHER_COUNTRY).lang;
        if (!a["c_exec"] && v !== "Autre pays") next["c_exec"] = v;
        delete next["c_litige"];
      }
      return next;
    });
    setErrors((e) => {
      if (!e[k]) return e;
      const n = { ...e };
      delete n[k];
      return n;
    });
  };
  const toggle = (k: string, v: string) => {
    const cur = (ans[k] as string[]) || [];
    set(k, cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]);
  };

  const options = (o: Field["o"]): string[] => {
    if (Array.isArray(o)) return o;
    const c = C();
    return (
      (
        {
          "@forms": c.forms,
          "@contracts": c.contracts,
          "@emirates": c.emirates || [],
          "@zones": c.zones || [],
          "@incoterms": INCOTERMS,
          "@arbitration": c.arbitration,
        } as Record<string, string[]>
      )[o || ""] || []
    );
  };
  const visible = (f: Field, prefix: string) => {
    if (!f.show) return true;
    const cur = ans[prefix + f.show.f],
      want = ([] as string[]).concat(f.show.v);
    return Array.isArray(cur) ? cur.some((x) => want.includes(x)) : want.includes(cur as string);
  };

  /* ---------- Champs ---------- */
  const renderField = (f: Field, key: string, tag?: string) => {
    const lab = tok(f.l);
    const full = f.full || ["area", "checks", "info"].includes(f.t);
    const badge = tag ? <span className="tag">{tag}</span> : null;
    const hint = f.hint ? <div className="hint">{tok(f.hint)}</div> : null;
    const v = ans[key];
    const cls = `field${full ? " full" : ""}${errors[key] ? " invalid" : ""}`;
    const req = f.req ? <span className="req"> *</span> : null;
    if (f.t === "info")
      return (
        <div className={cls} key={key}>
          <div className="info-box">
            {badge}
            <b>{lab}</b>
            {f.hint && (
              <>
                <br />
                {tok(f.hint)}
              </>
            )}
          </div>
        </div>
      );
    if (f.t === "radio" || f.t === "checks")
      return (
        <div className={cls} key={key}>
          <span className="legend">
            {lab}
            {req} {badge}
          </span>
          <div className={`radios ${f.t === "checks" ? "grid2" : "row"}`}>
            {options(f.o).map((o) => (
              <label className="opt" key={o}>
                {f.t === "radio" ? (
                  <input type="radio" name={key} checked={v === o} onChange={() => set(key, o)} />
                ) : (
                  <input
                    type="checkbox"
                    checked={((v as string[]) || []).includes(o)}
                    onChange={() => toggle(key, o)}
                  />
                )}
                <span>{o}</span>
              </label>
            ))}
          </div>
          {hint}
          <div className="err">Réponse requise.</div>
        </div>
      );
    let input;
    if (f.t === "area")
      input = (
        <textarea id={key} value={(v as string) || ""} onChange={(e) => set(key, e.target.value)} />
      );
    else if (f.t === "sel")
      input = (
        <select id={key} value={(v as string) || ""} onChange={(e) => set(key, e.target.value)}>
          <option value="">Sélectionner…</option>
          {options(f.o).map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      );
    else if (f.t === "money" || f.t === "pct")
      input = (
        <div className="suffix">
          <input
            type="number"
            min={0}
            id={key}
            value={(v as string) || ""}
            onChange={(e) => set(key, e.target.value)}
          />
          <span>{f.t === "money" ? C().cur : "%"}</span>
        </div>
      );
    else
      input = (
        <input
          type={f.t === "num" ? "number" : f.t === "date" ? "date" : "text"}
          id={key}
          value={(v as string) || ""}
          onChange={(e) => set(key, e.target.value)}
        />
      );
    return (
      <div className={cls} key={key}>
        <label htmlFor={key}>
          {lab}
          {req} {badge}
        </label>
        {input}
        {hint}
        <div className="err">Champ requis.</div>
      </div>
    );
  };
  const countrySelect = (key: string, withWorld: boolean, label: string, hint?: string) => (
    <div className={`field${errors[key] ? " invalid" : ""}`} key={key}>
      <label htmlFor={key}>
        {label}
        <span className="req"> *</span>
      </label>
      <select
        id={key}
        value={(ans[key] as string) || ""}
        onChange={(e) => set(key, e.target.value)}
      >
        <option value="">Sélectionner un pays…</option>
        <optgroup label="Pays couverts par JurisWoo">
          {Object.keys(COUNTRIES).map((c) => (
            <option key={c}>{c}</option>
          ))}
        </optgroup>
        {withWorld ? (
          <optgroup label="Autres pays">
            {WORLD.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </optgroup>
        ) : (
          <optgroup label="Autre">
            <option value="Autre pays">Autre pays (sur devis)</option>
          </optgroup>
        )}
      </select>
      {hint && <div className="hint">{hint}</div>}
      <div className="err">Indiquez le pays.</div>
    </div>
  );

  /* ---------- Parties ---------- */
  type Block = {
    p: string;
    title: string;
    allowed: string[];
    extra?: (Field & { only?: string })[];
  };
  const blocks: Block[] = useMemo(() => {
    const P = doc.parties;
    if (Array.isArray(P)) {
      const role = (ans["role"] as string) || P[0];
      const other = P[0] === role ? P[1] : P[0];
      return [
        { p: "A", title: `Vous — ${role}`, allowed: ["societe", "ei", "particulier"] },
        { p: "B", title: `L'autre partie — ${other}`, allowed: ["societe", "ei", "particulier"] },
      ];
    }
    if (P === "seul") return [{ p: "A", title: "Votre entreprise", allowed: ["societe", "ei"] }];
    if (P === "societe")
      return [
        {
          p: "A",
          title: "La société concernée",
          allowed: ["societe"],
          extra: [{ id: "capital", l: "Capital social", t: "money" }],
        },
      ];
    if (P === "travail")
      return [
        { p: "A", title: "L'employeur", allowed: ["societe", "ei"] },
        {
          p: "B",
          title: "Le salarié",
          allowed: ["particulier"],
          extra: [
            { id: "naissance", l: "Date de naissance", t: "date" },
            { id: "nationalite", l: "Nationalité", t: "text" },
            { id: "secu", l: "{idPerson}", t: "text" },
          ],
        },
      ];
    const n = Number(ans["nbAssocies"] || 2);
    const extra: (Field & { only?: string })[] =
      doc.id === "statuts"
        ? [
            { id: "apport", l: "Montant de l'apport", t: "money" },
            { id: "titres", l: "Nombre de parts ou d'actions reçues", t: "num" },
            { id: "nationalite", l: "Nationalité", t: "text", only: "particulier" },
          ]
        : [{ id: "pct", l: "Part du capital détenue", t: "pct" }];
    return Array.from({ length: n }, (_, i) => ({
      p: `S${i + 1}`,
      title: `Associé ${i + 1}`,
      allowed: ["particulier", "societe"],
      extra,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, ans["role"], ans["nbAssocies"]]);

  const partyType = (b: Block) => {
    const t = ans[`${b.p}_type`] as string;
    return t && b.allowed.includes(t) ? t : (b.allowed[0] ?? "societe");
  };
  const partyFields = (b: Block): Field[] => {
    const type = partyType(b);
    const pc = C((ans[`${b.p}_pays`] as string) || law);
    const f: Field[] = [];
    if (type === "societe")
      f.push(
        { id: "nom", l: "Dénomination sociale", t: "text", req: 1, full: 1 },
        { id: "forme", l: "Forme juridique", t: "sel", o: pc.forms },
        { id: "immat", l: pc.reg, t: "text" },
        { id: "rep", l: "Représentée par (nom et prénom)", t: "text", req: 1 },
        {
          id: "qualite",
          l: "Qualité du représentant",
          t: "text",
          hint: "Ex. : Président, Gérant, Director, Manager",
        },
      );
    else {
      f.push({ id: "nom", l: "Nom et prénom", t: "text", req: 1, full: 1 });
      if (type === "ei") f.push({ id: "immat", l: pc.regInd, t: "text" });
    }
    f.push(
      ...(b.extra || [])
        .filter((x) => !x.only || x.only === type)
        .map((x) => ({ ...x, l: x.l.replace("{idPerson}", pc.idPerson) })),
    );
    f.push(
      { id: "adresse", l: "Adresse", t: "text", req: 1, full: 1 },
      { id: "ville", l: "Code postal et ville", t: "text", req: 1 },
    );
    return f;
  };

  /* ---------- Questions du document ---------- */
  const docFields = doc.sections.map((s) => ({
    t: s.t,
    f: s.f.filter((f) => !f.c || f.c.includes(law)),
  }));
  const specCount = docFields.reduce((n, s) => n + s.f.filter((f) => f.c).length, 0);
  const recClauses = useMemo(() => {
    const r = [...doc.clauses];
    if (law && ans["c_exec"] && ans["c_exec"] !== law && !r.includes("Clause d'arbitrage"))
      r.push("Clause d'arbitrage");
    return r;
  }, [doc, law, ans["c_exec"]]);

  /* ---------- Validation ---------- */
  const requiredKeys = (s: number): string[] => {
    if (s === 2) return ["c_droit", "c_exec", "c_langue"];
    if (s === 3)
      return blocks.flatMap((b) => [
        ...partyFields(b)
          .filter((f) => f.req)
          .map((f) => `${b.p}_${f.id}`),
        `${b.p}_pays`,
      ]);
    if (s === 4)
      return docFields.flatMap((sec) =>
        sec.f.filter((f) => f.req && f.t !== "info" && visible(f, "q_")).map((f) => "q_" + f.id),
      );
    return [];
  };
  const validate = (s: number) => {
    if (s === 1) {
      const ok = !!catalogId;
      setDocError(!ok);
      return ok;
    }
    if (s === 6) {
      setCgvErr(!cgv);
      return cgv;
    }
    const missing = requiredKeys(s).filter((k) => isEmpty(ans[k]));
    setErrors(Object.fromEntries(missing.map((k) => [k, true])));
    if (missing.length)
      window.setTimeout(
        () =>
          document
            .querySelector(".jwd .invalid")
            ?.scrollIntoView({ behavior: "smooth", block: "center" }),
        30,
      );
    return missing.length === 0;
  };
  const go = (n: number) => {
    if (n === 5 && ans["cl"] === undefined) set("cl", recClauses);
    setStep(n);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const goTo = (n: number) => {
    if (n <= step) return go(n);
    for (let s = step; s < n; s++)
      if (!validate(s)) {
        setStep(s);
        return;
      }
    go(n);
  };

  /* ---------- Envoi ---------- */
  const firstAns = (...ids: string[]) => {
    for (const id of ids) if (!isEmpty(ans["q_" + id])) return ans["q_" + id] as string;
    return "";
  };
  const countryKey = (fr: Val) =>
    typeof fr === "string" && COUNTRIES[fr] ? COUNTRIES[fr].key : (fr as string) || null;
  const buildTypeAnswers = () => {
    const out: Record<string, unknown> = {};
    out["Droit applicable"] = law;
    out["Pays d'exécution"] = ans["c_exec"];
    out["Règlement des litiges"] = ans["c_litige"] || litiges[0];
    if (ans["c_bilingue"]) out["Version bilingue"] = "Oui";
    blocks.forEach((b) => {
      const parts = partyFields(b)
        .map((f) =>
          isEmpty(ans[`${b.p}_${f.id}`]) ? null : `${f.l} : ${fmt(ans[`${b.p}_${f.id}`])}`,
        )
        .filter(Boolean);
      out[readableKey(b.title)] = [
        TYPES[partyType(b)] ?? "",
        ...parts,
        `Pays : ${ans[`${b.p}_pays`] || "—"}`,
      ].join(" ; ");
    });
    docFields.forEach((s) =>
      s.f.forEach((f) => {
        if (f.t === "info") {
          if (visible(f, "q_")) out[readableKey(tok(f.l))] = "À mentionner dans le document";
          return;
        }
        const v = ans["q_" + f.id];
        if (!visible(f, "q_") || isEmpty(v)) return;
        out[readableKey(tok(f.l))] = Array.isArray(v)
          ? v
          : `${v}${f.t === "money" ? " " + C().cur : f.t === "pct" ? " %" : ""}`;
      }),
    );
    return out;
  };
  const submit = async () => {
    if (!validate(6)) return;
    if (isQuote) {
      setInquiryOpen(true);
      return;
    }
    if (auth.mode !== "dashboard") return;
    setSubmitting(true);
    setSubmitError("");
    const parties = Array.isArray(doc.parties) || doc.parties === "travail";
    const dateRaw = firstAns("dateEffet", "dateDebut", "dateAG", "dateTransfert");
    const lang = LANGS.find(([fr]) => fr === ans["c_langue"])?.[1] || "French";
    const { data, error } = await supabase
      .from("document_requests")
      .insert({
        client_id: auth.clientId,
        document_type: row?.name || doc.name,
        jurisdiction: jurisdictionKey,
        objective:
          firstAns(
            "objet",
            "description",
            "mission",
            "projet",
            "finalite",
            "service",
            "biens",
            "produits",
            "activite",
            "poste",
            "nomService",
            "site",
          ) || doc.name,
        party_a_name: (ans["A_nom"] as string) || (ans["S1_nom"] as string) || null,
        party_a_country: countryKey(ans["A_pays"] || ans["S1_pays"]),
        party_b_name: parties
          ? (ans["B_nom"] as string) || null
          : (ans["S2_nom"] as string) || null,
        party_b_country: parties ? countryKey(ans["B_pays"]) : countryKey(ans["S2_pays"]),
        relationship_type: null,
        contract_date: /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : null,
        duration:
          [firstAns("duree"), firstAns("dureeMois") && `${firstAns("dureeMois")} mois`]
            .filter(Boolean)
            .join(" — ") || null,
        amount: parseAmount(firstAns("montant", "prix", "prixTotal", "salaire", "capital")),
        payment_terms:
          firstAns("delaiPaiement", "modePaiement", "paiementPrix", "echeancier") || null,
        language: lang,
        business_context: null,
        clauses: (ans["cl"] as string[]) || [],
        notes: (ans["remarques"] as string) || null,
        is_premium: false,
        catalog_id: catalogId || null,
        status: "pending_payment",
        payment_status: "unpaid",
        type_answers: buildTypeAnswers(),
      })
      .select("id")
      .single();
    if (error || !data) {
      setSubmitting(false);
      setSubmitError("L'enregistrement de votre demande a échoué. Merci de réessayer.");
      return;
    }
    setSubmittedDocId(data.id);
    auth.onSubmitted?.();
    await pay(data.id);
  };
  const pay = async (id: string) => {
    setSubmitting(true);
    setSubmitError("");
    const result = freeLegalNotice
      ? await callRedeemMonitoringDocumentCredit(id)
      : await callCreateDocumentCheckout(
          id,
          promoCode.trim(),
          isLegalNotice ? residesInFrance : undefined,
        );
    if (!result.ok) {
      setSubmitting(false);
      setSubmitError(result.message);
      return;
    }
    window.location.href =
      "url" in result && typeof result.url === "string"
        ? result.url
        : `/dashboard/documents?checkout=success&doc=${id}`;
  };

  /* ---------- Rendu ---------- */
  const price = row ? formatDocumentPrice(row, jurisdictionKey || "France") : null;
  const priceLabel = freeLegalNotice
    ? "Offert"
    : isQuote
      ? "Sur devis"
      : price
        ? isLegalNotice
          ? residesInFrance
            ? `${price} € TTC`
            : `${price} € HT`
          : `${price} €`
        : "—";
  const docCat = (r: CatalogRow) =>
    CATEGORY_MAP[r.category || ""] || DOCS.find((d) => d.catalogId === r.id)?.cat || "";
  const rows = catalogRows
    .filter(
      (r) =>
        (cat === "all" || docCat(r) === cat) &&
        `${r.name_fr || r.name} ${r.description_fr || r.description || ""}`
          .toLowerCase()
          .includes(search.toLowerCase()),
    )
    .sort(
      (a, b) =>
        DOCS.findIndex((d) => d.catalogId === a.id) - DOCS.findIndex((d) => d.catalogId === b.id),
    );
  const litiges = law
    ? [
        ...C().courts.map((x) => "Tribunaux : " + x),
        "Médiation préalable, puis tribunaux",
        ...C().arbitration.map((x) => "Arbitrage : " + x),
      ]
    : [];
  const pct = Math.round((step / 6) * 100);

  const recap: [string, Val, number][] = [];
  if (step === 6) {
    recap.push(
      ["Document", doc.name, 1],
      ["Droit applicable", law, 2],
      ["Pays d'exécution", ans["c_exec"], 2],
      ["Langue", `${ans["c_langue"] || "—"}${ans["c_bilingue"] ? " (bilingue)" : ""}`, 2],
      ["Litiges", ans["c_litige"] || litiges[0], 2],
    );
    blocks.forEach((b) =>
      recap.push([
        b.title,
        `${ans[`${b.p}_nom`] || "—"} — ${ans[`${b.p}_pays`] || "pays non indiqué"}`,
        3,
      ]),
    );
    docFields.forEach((s) =>
      s.f.forEach((f) => {
        if (f.t !== "info" && visible(f, "q_") && !isEmpty(ans["q_" + f.id]))
          recap.push([
            tok(f.l),
            `${fmt(ans["q_" + f.id])}${f.t === "money" ? " " + C().cur : f.t === "pct" ? " %" : ""}`,
            4,
          ]);
      }),
    );
    recap.push(["Clauses", ans["cl"], 5]);
    if (ans["remarques"]) recap.push(["Remarques", ans["remarques"], 5]);
  }

  return (
    <UiTranslated as="section" className="jwd">
      <div className="jwd-wrap">
        <div className="jwd-top">
          <div>
            <h1>Créer un document</h1>
            <p>
              Les questions s'adaptent au document choisi et au droit du pays. Chaque document est
              vérifié par un professionnel du droit avant livraison.
            </p>
          </div>
        </div>
        <div className="layout">
          <aside className="side">
            <h3>Votre parcours</h3>
            <ol className="steps">
              {STEPS.map((s, i) => {
                const n = i + 1;
                return (
                  <li key={s[0]} className={n === step ? "active" : n < step ? "done" : ""}>
                    <button type="button" onClick={() => goTo(n)}>
                      <span className="num">{n < step ? "✓" : n}</span>
                      <span className="lbl">
                        {s[0]}
                        <small>{s[1]}</small>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <div className="assure">
              <div>
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path d="M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z" />
                  <path d="M9 12l2 2 4-4" />
                </svg>
                <span>Vérification par un professionnel du droit avant livraison</span>
              </div>
              <div>
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" />
                </svg>
                <span>Livraison sous 72 h</span>
              </div>
              <div>
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <rect x="4" y="10" width="16" height="10" rx="2" />
                  <path d="M8 10V7a4 4 0 018 0v3" />
                </svg>
                <span>Aucun paiement avant la dernière étape</span>
              </div>
            </div>
          </aside>

          <div className="main">
            <div className="head">
              <div className="meta">
                <span>
                  Étape {step} sur 6 — {STEPS[step - 1]?.[0]}
                </span>
                <span>{pct} %</span>
              </div>
              <div className="bar">
                <span style={{ width: `${pct}%` }} />
              </div>
            </div>
            <div className="body">
              {step === 1 && (
                <div>
                  <h2>Quel document souhaitez-vous ?</h2>
                  <p className="lead">
                    Choisissez le type de document. Le prix final dépend du pays choisi à l'étape
                    suivante.
                  </p>
                  <div className="field search">
                    <input
                      type="text"
                      aria-label="Rechercher un document"
                      placeholder="Rechercher : NDA, statuts, CGV…"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </div>
                  <div className="chips">
                    {CATS.map(([k, l]) => (
                      <button
                        type="button"
                        key={k}
                        className={`chip${k === cat ? " on" : ""}`}
                        onClick={() => setCat(k)}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                  <div className="docs">
                    {rows.map((r) => {
                      const cfg = DOCS.find((d) => d.catalogId === r.id);
                      const p = formatDocumentPrice(r, "France");
                      const free =
                        auth.mode === "dashboard" &&
                        auth.hasFreeLegalNoticeCredit &&
                        r.id === FREE_LEGAL_NOTICE_CATALOG_ID;
                      return (
                        <button
                          type="button"
                          key={r.id}
                          className={`doc${r.id === catalogId ? " on" : ""}`}
                          onClick={() => {
                            if (r.id !== catalogId)
                              setAns((a) =>
                                Object.fromEntries(
                                  Object.entries(a).filter(([k]) => !/^(q_|role$|cl$)/.test(k)),
                                ),
                              );
                            setCatalogId(r.id);
                            setDocError(false);
                          }}
                        >
                          <strong>{cfg?.name || r.name_fr || r.name}</strong>
                          <span>{cfg?.desc || r.description_fr || r.description}</span>
                          <em>{free ? "Offert" : p ? `À partir de ${p} €` : "Sur devis"}</em>
                        </button>
                      );
                    })}
                  </div>
                  {catalogRows.length === 0 && <p className="lead">Chargement des documents…</p>}
                  {docError && (
                    <div className="err" style={{ display: "block" }}>
                      Choisissez un document pour continuer.
                    </div>
                  )}
                </div>
              )}

              {step === 2 && (
                <div>
                  <h2>Cadre juridique</h2>
                  <p className="lead">
                    Le pays choisi détermine le droit applicable et adapte toutes les questions
                    suivantes.
                  </p>
                  <div className="grid">
                    <div className="full">
                      {countrySelect(
                        "c_droit",
                        false,
                        "Selon le droit de quel pays ce document doit-il être rédigé ?",
                        "Les questions des étapes suivantes s'adaptent à ce pays.",
                      )}
                    </div>
                    {countrySelect(
                      "c_exec",
                      true,
                      "Dans quel pays le document sera-t-il principalement exécuté ?",
                    )}
                    <div className={`field${errors["c_langue"] ? " invalid" : ""}`}>
                      <label htmlFor="c_langue">
                        Langue du document<span className="req"> *</span>
                      </label>
                      <select
                        id="c_langue"
                        value={(ans["c_langue"] as string) || ""}
                        onChange={(e) => set("c_langue", e.target.value)}
                      >
                        <option value="">Sélectionner…</option>
                        {LANGS.map(([fr]) => (
                          <option key={fr}>{fr}</option>
                        ))}
                      </select>
                      <div className="err">Choisissez la langue.</div>
                    </div>
                    <div className="field full">
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={!!ans["c_bilingue"]}
                          onChange={(e) => set("c_bilingue", e.target.checked)}
                        />{" "}
                        Version bilingue (traduction en regard)
                      </label>
                    </div>
                    {law && (
                      <div className="field full">
                        <span className="legend">
                          En cas de désaccord, comment le litige sera-t-il réglé ?
                        </span>
                        <div className="radios">
                          {litiges.map((l) => (
                            <label className="opt" key={l}>
                              <input
                                type="radio"
                                name="c_litige"
                                checked={(ans["c_litige"] || litiges[0]) === l}
                                onChange={() => set("c_litige", l)}
                              />
                              <span>{l}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    )}
                    {isQuote && (
                      <div className="notice warn full">
                        Ce pays n'est pas encore couvert par la génération automatique. Continuez :
                        à la fin, vous nous enverrez une demande de devis, avec une réponse sous 72
                        h.
                      </div>
                    )}
                    {law === "Turquie" && (
                      <div className="notice info full">
                        Lorsqu'une partie est une entreprise turque, une version en turc est
                        fortement recommandée.
                      </div>
                    )}
                    {law && ans["c_exec"] && ans["c_exec"] !== law && (
                      <div className="notice info full">
                        Le document est exécuté dans un autre pays que celui du droit applicable :
                        un arbitrage ou une médiation est recommandé.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {step === 3 && (
                <div>
                  <h2>Les parties</h2>
                  <p className="lead">
                    Les champs d'identification (numéro d'immatriculation, formes juridiques…)
                    s'adaptent au pays de chaque partie.
                  </p>
                  {Array.isArray(doc.parties) && (
                    <>
                      <span className="legend">Dans ce document, vous êtes</span>
                      <div className="radios row" style={{ marginBottom: 22 }}>
                        {doc.parties.map((r) => (
                          <label className="opt" key={r}>
                            <input
                              type="radio"
                              name="role"
                              checked={((ans["role"] as string) || doc.parties[0]) === r}
                              onChange={() => set("role", r)}
                            />
                            <span>{r}</span>
                          </label>
                        ))}
                      </div>
                    </>
                  )}
                  {doc.parties === "associes" && (
                    <div className="field" style={{ maxWidth: 280, marginBottom: 18 }}>
                      <label htmlFor="nbAssocies">Nombre d'associés</label>
                      <select
                        id="nbAssocies"
                        value={(ans["nbAssocies"] as string) || "2"}
                        onChange={(e) => set("nbAssocies", e.target.value)}
                      >
                        {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                          <option key={i}>{i}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  {blocks.map((b) => {
                    const type = partyType(b);
                    return (
                      <div className="party" key={b.p}>
                        <h3>{b.title}</h3>
                        <div className="grid">
                          {b.allowed.length > 1 && (
                            <div className="radios row full">
                              {b.allowed.map((t) => (
                                <label className="opt" key={t}>
                                  <input
                                    type="radio"
                                    name={`${b.p}_type`}
                                    checked={t === type}
                                    onChange={() => set(`${b.p}_type`, t)}
                                  />
                                  <span>{TYPES[t]}</span>
                                </label>
                              ))}
                            </div>
                          )}
                          {partyFields(b).map((f) => renderField(f, `${b.p}_${f.id}`))}
                          {countrySelect(
                            `${b.p}_pays`,
                            true,
                            "Pays",
                            "Les champs d'identification s'adaptent à ce pays.",
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {step === 4 && (
                <div>
                  <h2>{doc.name}</h2>
                  <p className="lead">
                    {law && !isQuote ? (
                      <>
                        Questions propres à ce document, adaptées au droit applicable : <b>{law}</b>
                        {specCount
                          ? ` (${specCount} question${specCount > 1 ? "s" : ""} spécifique${specCount > 1 ? "s" : ""} à ce pays)`
                          : ""}
                        .
                      </>
                    ) : (
                      "Questions propres à ce document. Notre équipe complétera les points liés au pays choisi."
                    )}
                  </p>
                  {docFields.map(
                    (s) =>
                      s.f.length > 0 && (
                        <div key={s.t}>
                          <div className="section-t">{s.t}</div>
                          <div className="grid">
                            {s.f
                              .filter((f) => visible(f, "q_"))
                              .map((f) =>
                                renderField(f, "q_" + f.id, f.c ? `Spécifique ${law}` : undefined),
                              )}
                          </div>
                        </div>
                      ),
                  )}
                </div>
              )}

              {step === 5 && (
                <div>
                  <h2>Clauses</h2>
                  <p className="lead">
                    Les clauses recommandées pour ce document sont présélectionnées. Vous pouvez en
                    ajouter ou en retirer.
                  </p>
                  <div className="clauses">
                    {[
                      ...recClauses,
                      ...Object.keys(CLAUSE_POOL).filter((c) => !recClauses.includes(c)),
                    ].map((c) => (
                      <label className="opt" key={c}>
                        <input
                          type="checkbox"
                          checked={((ans["cl"] as string[]) || []).includes(c)}
                          onChange={() => toggle("cl", c)}
                        />
                        <span>
                          <b>
                            {c}
                            {recClauses.includes(c) && <span className="tag">Recommandée</span>}
                          </b>
                          <small>{CLAUSE_POOL[c] || ""}</small>
                        </span>
                      </label>
                    ))}
                  </div>
                  <div className="field" style={{ marginTop: 20 }}>
                    <label htmlFor="remarques">Remarques particulières</label>
                    <textarea
                      id="remarques"
                      placeholder="Un point précis à prévoir, une situation à anticiper…"
                      value={(ans["remarques"] as string) || ""}
                      onChange={(e) => set("remarques", e.target.value)}
                    />
                  </div>
                </div>
              )}

              {step === 6 && (
                <div>
                  <h2>Vérifiez et validez</h2>
                  <p className="lead">
                    Contrôlez vos réponses. Vous pouvez revenir sur chaque partie.
                  </p>
                  <div className="recap">
                    {recap.map(([l, v, s], i) => (
                      <div className="recap-row" key={l + i}>
                        <span>{l}</span>
                        <span>
                          {fmt(v)}
                          <button type="button" className="edit" onClick={() => go(s)}>
                            Modifier
                          </button>
                        </span>
                      </div>
                    ))}
                  </div>
                  {isLegalNotice && !isQuote && !freeLegalNotice && (
                    <div className="residence" role="radiogroup" aria-label="Votre résidence">
                      <strong>Votre résidence</strong>
                      <label>
                        <input
                          type="radio"
                          name="residence"
                          checked={residesInFrance}
                          onChange={() => setResidesInFrance(true)}
                        />
                        <span>Je réside en France</span>
                      </label>
                      <label>
                        <input
                          type="radio"
                          name="residence"
                          checked={!residesInFrance}
                          onChange={() => setResidesInFrance(false)}
                        />
                        <span>Je réside hors de France</span>
                      </label>
                    </div>
                  )}
                  <div className="price">
                    <div>
                      <small>Total à régler</small>
                      <b>{priceLabel}</b>
                    </div>
                    <div style={{ fontSize: 13, opacity: 0.9, maxWidth: 320 }}>
                      Rédaction selon le droit choisi, vérification par un professionnel du droit,
                      livraison sous 72 h dans « Mes documents ».
                    </div>
                  </div>
                  {auth.mode === "dashboard" && !isQuote && !freeLegalNotice && (
                    <input
                      type="text"
                      className="promo"
                      aria-label="Code promo"
                      placeholder="Code promo (facultatif)"
                      autoComplete="off"
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value)}
                    />
                  )}
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={cgv}
                      onChange={(e) => {
                        setCgv(e.target.checked);
                        setCgvErr(false);
                      }}
                    />{" "}
                    J'accepte les conditions générales de vente et je confirme l'exactitude des
                    informations fournies.
                  </label>
                  {cgvErr && (
                    <div className="err" style={{ display: "block" }}>
                      Veuillez accepter les CGV pour continuer.
                    </div>
                  )}
                  {auth.mode === "public" && !isQuote && (
                    <div className="notice info" style={{ marginTop: 16 }}>
                      Connectez-vous pour finaliser votre document.{" "}
                      <Link to="/login">Se connecter</Link>
                    </div>
                  )}
                  {submitError && (
                    <div className="err" style={{ display: "block", marginTop: 12 }}>
                      {submitError}
                    </div>
                  )}
                  {submittedDocId && submitError && (
                    <button
                      type="button"
                      className="btn"
                      style={{ marginTop: 10 }}
                      onClick={() => pay(submittedDocId)}
                    >
                      Relancer le paiement
                    </button>
                  )}
                </div>
              )}
            </div>
            <div className="foot">
              {step > 1 ? (
                <button type="button" className="btn" onClick={() => go(step - 1)}>
                  ← Précédent
                </button>
              ) : (
                <span />
              )}
              {step < 6 ? (
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => {
                    if (validate(step)) go(step + 1);
                  }}
                >
                  Continuer →
                </button>
              ) : (
                <button
                  type="button"
                  className="btn primary"
                  disabled={
                    submitting ||
                    (auth.mode === "public" && !isQuote) ||
                    (!!submittedDocId && !submitError)
                  }
                  onClick={() => (submittedDocId ? pay(submittedDocId) : submit())}
                >
                  {submitting
                    ? "Redirection vers le paiement…"
                    : isQuote
                      ? "Envoyer ma demande de devis"
                      : freeLegalNotice
                        ? "Obtenir mon document offert"
                        : "Procéder au paiement"}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      {inquiryOpen && (
        <EnterpriseInquiryModal
          defaultName={auth.mode === "dashboard" ? auth.clientName : ""}
          defaultEmail={auth.mode === "dashboard" ? auth.clientEmail : ""}
          onClose={() => setInquiryOpen(false)}
        />
      )}
    </UiTranslated>
  );
}
