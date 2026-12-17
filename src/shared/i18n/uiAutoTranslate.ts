/*
 * Traduction de l'interface des parcours « Créer un document » et
 * « Créer mon entreprise ».
 *
 * Ces deux parcours (DocumentWizard + config.ts, et creationMaquette.ts qui
 * construit son HTML à la main) ont leurs textes écrits en français dans le
 * code. Plutôt que de réécrire ces ~1 400 textes en clés i18n, on traduit le
 * rendu : un MutationObserver remplace chaque texte français affiché par sa
 * traduction (dictionnaires src/locales/ui/<langue>.json, clé = texte
 * français). Les valeurs enregistrées (réponses, choix, données envoyées à la
 * génération) restent en français : seul l'affichage change.
 *
 * Ne sont jamais traduits : les actes juridiques (aperçus .sheet, fenêtre
 * #mbody, .paper), les champs de saisie, et tout élément marqué
 * data-no-translate.
 */
import i18n from "../../i18n";
import en from "../../locales/ui/en.json";
import es from "../../locales/ui/es.json";
import it from "../../locales/ui/it.json";
import tr from "../../locales/ui/tr.json";
import ru from "../../locales/ui/ru.json";
import ar from "../../locales/ui/ar.json";

type Dict = Record<string, string>;
// Une entrée par langue proposée par le sélecteur (src/i18n.ts), français excepté (langue source).
const DICTS: Record<string, Dict> = {
  en: en as Dict,
  es: es as Dict,
  it: it as Dict,
  tr: tr as Dict,
  ru: ru as Dict,
  ar: ar as Dict,
};

/** Ajoute (ou remplace) le dictionnaire d'une langue. */
export function registerUiDictionary(lang: string, dict: Dict) {
  DICTS[lang] = dict;
  compiled.delete(lang);
}

const NUM = "\\d(?:[\\d\\u00a0\\u202f .,]*\\d)?";
const NUM_RE = new RegExp(NUM, "g");

interface Tpl {
  re: RegExp;
  out: string;
  kinds: ("n" | "s")[];
}
const compiled = new Map<string, Tpl[]>();

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function templates(lang: string): Tpl[] {
  let list = compiled.get(lang);
  if (list) return list;
  list = [];
  const dict = DICTS[lang] || {};
  for (const [k, v] of Object.entries(dict)) {
    if (!k.includes("{}")) continue; // les modèles purement numériques passent par la voie rapide
    const kinds: ("n" | "s")[] = [];
    const parts = k.split(/(\{n\}|\{\})/);
    const src = parts
      .map((p) => {
        if (p === "{n}") {
          kinds.push("n");
          return `(${NUM})`;
        }
        if (p === "{}") {
          kinds.push("s");
          return "(.+?)";
        }
        return escapeRe(p);
      })
      .join("");
    list.push({ re: new RegExp(`^${src}$`), out: v, kinds });
  }
  // Les modèles les plus longs (les plus précis) d'abord.
  list.sort((a, b) => b.re.source.length - a.re.source.length);
  compiled.set(lang, list);
  return list;
}

function fill(out: string, values: string[]) {
  let i = 0;
  return out.replace(/\{(\d+)\}|\{n\}|\{\}/g, (_m, idx) =>
    idx !== undefined ? (values[+idx] ?? "") : (values[i++] ?? ""),
  );
}

function translatePiece(s: string, lang: string, depth: number): string {
  const t = translateCore(s.trim(), lang, depth + 1);
  if (t !== null) return s.replace(s.trim(), t);
  if (s.includes(", ")) return s.split(", ").map((p) => translatePiece(p, lang, depth + 1)).join(", ");
  return s;
}

function translateCore(key: string, lang: string, depth = 0): string | null {
  if (!key || depth > 4) return null;
  const dict = DICTS[lang];
  if (!dict) return null;
  const exact = dict[key];
  if (exact !== undefined) return exact;
  // Textes contenant des nombres : « Étape 3 sur 13 » -> « Étape {n} sur {n} ».
  if (/\d/.test(key)) {
    const nums = key.match(NUM_RE) || [];
    const tpl = dict[key.replace(NUM_RE, "{n}")];
    if (tpl !== undefined) return fill(tpl, nums);
  }
  for (const t of templates(lang)) {
    const m = t.re.exec(key);
    if (!m) continue;
    const vals = m.slice(1).map((v, i) => (t.kinds[i] === "s" ? translatePiece(v, lang, depth) : v));
    return fill(t.out, vals);
  }
  return null;
}

/** Traduit un texte français de l'interface (null si aucune traduction). */
export function translateUiText(text: string, lang = i18n.language): string | null {
  if (!text || !lang || lang === "fr") return null;
  const norm = text.replace(/\s+/g, " ").trim();
  if (!norm || !/\p{L}/u.test(norm)) return null;
  const t = translateCore(norm, lang);
  if (t === null) return null;
  const lead = text.match(/^\s*/)![0];
  const trail = text.match(/\s*$/)![0];
  return lead + t + trail;
}

/** Version « toujours une chaîne » pour confirm(), alert()… */
export const uiT = (text: string) => translateUiText(text) ?? text;

const EXCLUDE =
  "[data-no-translate],.sheet,#mbody,.paper,script,style,textarea,input,[contenteditable='true']";
const ATTRS = ["placeholder", "title", "aria-label", "alt"] as const;

/**
 * Traduit en continu le contenu de `root`. Retourne la fonction de nettoyage.
 */
export function attachUiTranslator(root: HTMLElement): () => void {
  const origText = new WeakMap<Node, string>();
  const mineText = new WeakMap<Node, string>();
  const origAttr = new WeakMap<Element, Record<string, string>>();
  const mineAttr = new WeakMap<Element, Record<string, string>>();
  let busy = false;

  const excluded = (el: Element | null) => !el || !!el.closest(EXCLUDE);

  function doText(node: Text) {
    const parent = node.parentElement;
    if (excluded(parent)) return;
    const cur = node.nodeValue ?? "";
    if (mineText.get(node) !== cur) origText.set(node, cur);
    const orig = origText.get(node) ?? cur;
    const next = translateUiText(orig) ?? orig;
    if (next === cur) return;
    // <option> sans attribut value : sa valeur est son texte. On fige la
    // valeur française pour que le parcours continue de lire le bon choix.
    if (parent instanceof HTMLOptionElement && !parent.hasAttribute("value")) {
      parent.setAttribute("value", orig);
    }
    node.nodeValue = next;
    mineText.set(node, next);
  }

  function doAttrs(el: Element) {
    if (el.closest("[data-no-translate],.sheet,#mbody,.paper")) return;
    for (const a of ATTRS) {
      const cur = el.getAttribute(a);
      if (cur === null) continue;
      const o = origAttr.get(el) ?? {};
      const m = mineAttr.get(el) ?? {};
      if (m[a] !== cur) o[a] = cur;
      const next = translateUiText(o[a] ?? cur) ?? o[a] ?? cur;
      origAttr.set(el, o);
      if (next !== cur) {
        m[a] = next;
        mineAttr.set(el, m);
        el.setAttribute(a, next);
      }
    }
  }

  function walk(n: Node) {
    if (n.nodeType === Node.TEXT_NODE) {
      doText(n as Text);
      return;
    }
    if (n.nodeType !== Node.ELEMENT_NODE) return;
    const el = n as Element;
    if (el.matches("script,style")) return;
    doAttrs(el);
    for (let c = el.firstChild; c; c = c.nextSibling) walk(c);
  }

  function run(fn: () => void) {
    if (busy) return;
    busy = true;
    try {
      fn();
    } finally {
      busy = false;
    }
  }

  const obs = new MutationObserver((records) => {
    run(() => {
      for (const r of records) {
        if (r.type === "characterData") doText(r.target as Text);
        else if (r.type === "attributes") doAttrs(r.target as Element);
        else r.addedNodes.forEach(walk);
      }
    });
    obs.takeRecords();
  });
  obs.observe(root, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: [...ATTRS],
  });

  const onLang = () => {
    run(() => walk(root));
    obs.takeRecords();
  };
  i18n.on("languageChanged", onLang);
  onLang();

  return () => {
    obs.disconnect();
    i18n.off("languageChanged", onLang);
  };
}
