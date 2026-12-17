// @ts-nocheck
/* eslint-disable */
//
// Parcours « Créer mon entreprise » — reprise fidèle de la maquette du client
// « JurisWoo espace client » (décembre 2026) : même rendu, mêmes textes, même
// processus en 13 étapes. Le script de la maquette est conservé presque mot
// pour mot (d'où le @ts-nocheck : c'est un portage, pas une réécriture) ; seuls
// les points où la maquette « simulait » ont été branchés sur le vrai système
// à travers l'objet `api` fourni par le composant React :
//   - enregistrement du dossier dans Supabase (company_incorporation_requests),
//   - dépôt des pièces dans le stockage privé `incorporation-documents`,
//   - paiement Stripe en deux fois (acompte 50 %, solde 50 % à la remise du Kbis),
//   - suivi du dossier piloté par l'équipe JurisWoo depuis l'admin.
//
// Sécurité : toutes les valeurs saisies passent par esc() comme dans la
// maquette, et l'état relu depuis la base est filtré par sanitize() (listes
// fermées pour les choix, signatures limitées à des images PNG en base64),
// parce que les mêmes actes sont rendus dans l'admin.

import { STATUTS_SASU } from './creationStatutsSasu';

export const MK_VERSION = 1;

/* ---------- helpers ---------- */
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const B = (v) => (v ? esc(v) : '<span class="blank">&nbsp;</span>');
const eur = (n) => { const v = Math.round(Number(n || 0) * 100) / 100; return v.toLocaleString('fr-FR', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }) + ' €'; };
const today = () => new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const nowStr = () => new Date().toLocaleString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const fmtD = (d) => (d ? new Date(d + 'T12:00').toLocaleDateString('fr-FR') : '');
const longD = (d) => (d ? new Date(d + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const isoToFr = (iso) => { if (!iso) return ''; const d = new Date(iso); return isNaN(d) ? String(iso) : d.toLocaleString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };

/* ---------- état ---------- */
// S : réponses du client (enregistrées dans answers.mk).
// SRV : ce qui ne dépend pas du client — paiements (webhook Stripe), fichiers
// réellement présents dans le stockage, et suivi saisi par JurisWoo (answers.mk_admin).
let S = null, SRV = null, API = null, ROOT = null;

export const blank = () => ({ v: MK_VERSION, step: 0, pays: 'FR', residence: null, nat: null, nb: null, forme: null,
  soc: { denom: '', sigle: '', activite: 'Conseil aux entreprises', objet: '', duree: '99', banque: '' },
  siege: { type: null, adresse: '', cp: '', ville: '', occup: 'Propriétaire', hebNom: '' },
  dir: { civ: 'M.', prenom: '', nom: '', naiss: '', lieu: '', nat: '', adresse: '', pays: '', pere: '', mere: '', email: '' },
  assoc: [], liberation: '100', fisc: { regime: 'IS', tva: 'franchise', cloture: '31 décembre', premier: '' }, files: {}, max: 0, formule: null, accept: false,
  sign: null, signAt: null, signHash: null, hebSign: null, hebSignAt: null, optSent: {} });

export const blankServer = () => ({ paymentStatus: 'unpaid', status: 'in_progress', files: {}, jwFiles: {}, admin: blankAdmin(), returning: false });
export const blankAdmin = () => ({ suivi: 0, jwSign: null, jwAt: {}, optPaid: {}, optSent: {} });

const PNG = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;
const pick = (v, list, d) => (list.includes(v) ? v : d);
const str = (v, max = 2000) => (typeof v === 'string' ? v.slice(0, max) : '');
const ACT_KEYS = ['Conseil aux entreprises', 'Commerce en ligne', 'Import-export', 'Services informatiques', 'Location meublée / immobilier', 'Autre'];
const FORMULE_IDS = ['r-std', 'r-pre', 'n-uni'];

/** Relit un état venu de la base sans lui faire confiance. */
export function sanitize(raw) {
  const b = blank();
  if (!raw || typeof raw !== 'object') return b;
  const r = raw;
  b.step = Math.min(Math.max(parseInt(r.step) || 0, 0), 12);
  b.max = Math.min(Math.max(parseInt(r.max) || 0, 0), 12);
  b.residence = pick(r.residence, ['FR', 'ETR'], null);
  b.nat = pick(r.nat, ['fr', 'ue', 'autre'], null);
  b.nb = pick(r.nb, ['seul', 'plusieurs'], null);
  b.forme = pick(r.forme, ['SASU', 'SAS', 'SARL', 'EURL'], null);
  const so = r.soc || {}; b.soc = { denom: str(so.denom, 200), sigle: str(so.sigle, 200), activite: pick(so.activite, ACT_KEYS, 'Conseil aux entreprises'), objet: str(so.objet, 3000), duree: String(parseInt(so.duree) || '').slice(0, 3), banque: str(so.banque, 300) };
  const si = r.siege || {}; b.siege = { type: pick(si.type, ['domicile', 'domiciliation', 'local'], null), adresse: str(si.adresse, 300), cp: str(si.cp, 20), ville: str(si.ville, 120), occup: pick(si.occup, ['Propriétaire', 'Locataire', 'Hébergé par un tiers'], 'Propriétaire'), hebNom: str(si.hebNom, 200) };
  const d = r.dir || {}; b.dir = { civ: pick(d.civ, ['M.', 'Mme'], 'M.'), prenom: str(d.prenom, 120), nom: str(d.nom, 120), naiss: /^\d{4}-\d{2}-\d{2}$/.test(d.naiss) ? d.naiss : '', lieu: str(d.lieu, 200), nat: str(d.nat, 120), adresse: str(d.adresse, 300), pays: str(d.pays, 120), pere: str(d.pere, 200), mere: str(d.mere, 200), email: str(d.email, 200) };
  b.assoc = Array.isArray(r.assoc) ? r.assoc.slice(0, 50).map((a) => ({ prenom: str(a?.prenom, 120), nom: str(a?.nom, 120), adresse: str(a?.adresse, 300), apport: String(Number(a?.apport) || '').slice(0, 12), ...(a?.dir ? { dir: true } : {}) })) : [];
  b.liberation = String(Math.min(Math.max(Number(r.liberation) || 0, 0), 100) || '100');
  const f = r.fisc || {}; b.fisc = { regime: pick(f.regime, ['IS', 'IR'], 'IS'), tva: pick(f.tva, ['franchise', 'réel simplifié', 'réel normal'], 'franchise'), cloture: pick(f.cloture, ['31 décembre', '31 mars', '30 juin', '30 septembre'], '31 décembre'), premier: /^\d{4}-\d{2}-\d{2}$/.test(f.premier) ? f.premier : '' };
  b.files = {};
  if (r.files && typeof r.files === 'object') for (const [k, v] of Object.entries(r.files)) if (v === '__jw' && /^[a-zA-Z]{1,20}$/.test(k)) b.files[k] = '__jw';
  b.formule = pick(r.formule, FORMULE_IDS, null);
  b.accept = !!r.accept;
  b.sign = typeof r.sign === 'string' && PNG.test(r.sign) && r.sign.length < 400000 ? r.sign : null;
  b.signAt = b.sign ? str(r.signAt, 80) : null;
  b.signHash = b.sign ? str(r.signHash, 40) : null;
  b.hebSign = typeof r.hebSign === 'string' && PNG.test(r.hebSign) && r.hebSign.length < 400000 ? r.hebSign : null;
  b.hebSignAt = b.hebSign ? str(r.hebSignAt, 80) : null;
  b.optSent = {};
  if (r.optSent && typeof r.optSent === 'object') for (const k of ['depot', 'domic', 'trad']) if (r.optSent[k]) b.optSent[k] = str(r.optSent[k], 80);
  return b;
}

export function sanitizeAdmin(raw) {
  const a = blankAdmin();
  if (!raw || typeof raw !== 'object') return a;
  a.suivi = Math.min(Math.max(parseInt(raw.suivi) || 0, 0), 5);
  a.jwSign = raw.jwSign ? str(raw.jwSign, 80) : null;
  for (const k of ['annonce', 'gu', 'gube', 'kbis']) if (raw.jwAt?.[k]) a.jwAt[k] = str(raw.jwAt[k], 80);
  for (const k of ['depot', 'domic', 'trad']) { if (raw.optPaid?.[k]) a.optPaid[k] = str(raw.optPaid[k], 80); if (raw.optSent?.[k]) a.optSent[k] = str(raw.optSent[k], 80); }
  return a;
}

/* ---------- règles métier (maquette) ---------- */
const isSAS = () => /^SAS/.test(S.forme || '');
const uni = () => S.nb === 'seul';
const cat = () => (S.residence === 'FR' ? (S.nat === 'autre' ? 'res-hue' : 'res') : S.nat === 'autre' ? 'nr-hue' : 'nr-ue');
const FORMES = { SASU: 'société par actions simplifiée unipersonnelle', SAS: 'société par actions simplifiée', SARL: 'société à responsabilité limitée', EURL: 'société à responsabilité limitée à associé unique (EURL)' };
// SARL et EURL restent fermées : les cartes s'affichent mais ne sont pas sélectionnables.
export const CLOSED_FORMS = ['SARL', 'EURL'];
const DIRT = () => (isSAS() ? 'Président' : 'Gérant');
const capital = () => S.assoc.reduce((a, x) => a + (+x.apport || 0), 0);
const minLib = () => (isSAS() ? 50 : 20);
// Dépositaire choisi en un clic (Notaire / Banque) ; une ancienne saisie libre reste reprise telle quelle.
const depotTxt = () => ({ Notaire: 'l’office notarial dépositaire des fonds', Banque: 'la banque dépositaire des fonds' })[S.soc.banque] || S.soc.banque;
const dirName = () => `${S.dir.civ} ${S.dir.prenom} ${S.dir.nom}`.trim();
const ne = () => (S.dir.civ === 'Mme' ? 'née' : 'né');
function syncAssoc() {
  if (uni()) { const ap = S.assoc[0]?.apport || '1000'; S.assoc = [{ prenom: S.dir.prenom, nom: S.dir.nom, adresse: fullAdr(), apport: ap, dir: true }]; }
  else if (!S.assoc.length) { S.assoc = [{ prenom: S.dir.prenom, nom: S.dir.nom, adresse: fullAdr(), apport: '500', dir: true }, { prenom: '', nom: '', adresse: '', apport: '500' }]; }
  else { const d = S.assoc.find((a) => a.dir); if (d) { d.prenom = S.dir.prenom; d.nom = S.dir.nom; d.adresse = fullAdr(); } }
}
const fullAdr = () => [S.dir.adresse, S.dir.pays].filter(Boolean).join(', ');
const siegeAdr = () => [S.siege.adresse, [S.siege.cp, S.siege.ville].filter(Boolean).join(' ')].filter(Boolean).join(', ');
const paid = () => SRV.paymentStatus === 'deposit_paid' || SRV.paymentStatus === 'paid';
const paid2 = () => SRV.paymentStatus === 'paid';
const suivi = () => (paid2() && SRV.jwFiles.kbis ? 5 : Math.min(SRV.admin.suivi, 4));
const jwAt = () => SRV.admin.jwAt;
const jwSign = () => SRV.admin.jwSign;

/* ---------- field helpers ---------- */
const get = (p) => p.split('.').reduce((o, k) => o?.[k], S);
function set(p, v) { const k = p.split('.'); let o = S; while (k.length > 1) o = o[k.shift()]; o[k[0]] = v; }
const F = (p, l, o = {}) => `<div class="f ${o.full ? 'full' : ''}"><label for="i-${p}">${l}</label>${o.ta ? `<textarea id="i-${p}" data-k="${p}">${esc(get(p))}</textarea>` : o.sel ? `<select id="i-${p}" data-k="${p}">${o.sel.map((x) => `<option ${get(p) === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>` : `<input id="i-${p}" data-k="${p}" type="${o.type || 'text'}" value="${esc(get(p))}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''}>`}${o.hint ? `<div class="hint">${o.hint}</div>` : ''}</div>`;
const OPT = (key, val, title, desc, o = {}) => `<button type="button" class="opt ${get(key) === val ? 'sel' : ''}" data-o="${key}" data-v="${val}" ${o.dis ? 'disabled' : ''}>${o.tag ? `<span class="tag">${o.tag}</span>` : ''}<b>${title}</b><span>${desc}</span>${o.ul ? `<ul>${o.ul.map((x) => `<li>${x}</li>`).join('')}</ul>` : ''}</button>`;

const ACTS = { 'Conseil aux entreprises': "le conseil, l'accompagnement et l'assistance aux entreprises en matière de stratégie, d'organisation et de gestion", 'Commerce en ligne': "la vente en ligne de tous produits non réglementés, l'achat, la revente, l'import et l'export de marchandises", 'Import-export': "l'achat, la vente, l'importation et l'exportation de tous produits et marchandises non réglementés", 'Services informatiques': "le développement de logiciels, la conception de sites internet, l'intégration de solutions numériques et le conseil en systèmes d'information", 'Location meublée / immobilier': "l'acquisition, la gestion et la location de biens immobiliers meublés ou non, à l'exclusion des activités réglementées d'agent immobilier", Autre: '' };

/* ---------- étapes ---------- */
const STEPS = [
  { t: 'Résidence', r: () => `<h2>Quelle est votre situation ?</h2><p class="sub">La liste des pièces obligatoires dépend du lieu de résidence du dirigeant et de sa nationalité.</p>
 <div class="f" style="margin-bottom:8px"><label>Où résidez-vous ?</label></div>
 <div class="opts">${OPT('residence', 'FR', 'Je réside en France', 'Résident fiscal et domicile en France')}${OPT('residence', 'ETR', "Je réside à l'étranger", "Non-résident : je crée et dirige la société depuis l'étranger")}</div>
 <div class="f" style="margin:20px 0 8px"><label>Votre nationalité</label></div>
 <div class="opts">${OPT('nat', 'fr', 'Française', '')}${OPT('nat', 'ue', 'UE / EEE / Suisse', '')}${OPT('nat', 'autre', 'Autre nationalité', 'Hors Union européenne')}</div>
 ${S.residence && S.nat ? `<div class="note ${cat().includes('hue') ? 'w' : ''}">${CATS[cat()].note}</div>` : ''}`, v: () => !!(S.residence && S.nat) || 'Indiquez votre résidence et votre nationalité.' },
  { t: 'Associés', r: () => `<h2>Combien serez-vous d'associés ?</h2><p class="sub">Ce choix oriente la forme juridique : société unipersonnelle ou pluripersonnelle.</p>
 <div class="opts">${OPT('nb', 'seul', 'Je suis seul', 'SASU ou EURL')}${OPT('nb', 'plusieurs', 'Nous sommes plusieurs', 'SAS ou SARL')}</div>`, v: () => !!S.nb || 'Faites un choix.' },
  { t: 'Forme juridique', r: () => { const nr = S.residence === 'ETR'; const a = uni() ? ['SASU', 'EURL'] : ['SAS', 'SARL'];
    return `<h2>Quelle forme juridique ?</h2><p class="sub">Notre recommandation tient compte de votre situation${nr ? ' de non-résident' : ''}.</p><div class="opts">
 ${OPT('forme', a[0], a[0], uni() ? 'Société par actions simplifiée unipersonnelle' : 'Société par actions simplifiée', { tag: 'Recommandé', ul: ['Statuts très libres', 'Dirigeant assimilé salarié', 'Capital libéré à 50 % minimum', 'Idéale pour les non-résidents et les levées de fonds'] })}
 ${OPT('forme', a[1], a[1], uni() ? 'Entreprise unipersonnelle à responsabilité limitée' : 'Société à responsabilité limitée', { tag: 'En construction', dis: CLOSED_FORMS.includes(a[1]), ul: ['Cadre légal plus encadré', 'Gérant majoritaire : régime TNS', 'Capital libéré à 20 % minimum', uni() ? 'Impôt sur le revenu par défaut (option IS)' : 'Cessions de parts encadrées par la loi'] })}</div>
 <p style="font-size:13px;color:var(--mute);margin-top:12px">La ${a[1]} n’est pas encore ouverte à la création en ligne. Contactez-nous pour être prévenu de son ouverture.</p>`; }, v: () => (!S.forme ? 'Choisissez une forme.' : CLOSED_FORMS.includes(S.forme) ? `La ${S.forme} n’est pas encore ouverte : choisissez la ${uni() ? 'SASU' : 'SAS'}.` : true) },
  { t: 'Société', r: () => `<h2>Votre société</h2><p class="sub">Ces informations figureront dans les statuts et l'annonce légale.</p><div class="fg">
 ${F('soc.denom', 'Dénomination sociale', { ph: 'Ex. Atlas Conseil' })}${F('soc.sigle', 'Sigle ou nom commercial (facultatif)')}
 ${F('soc.activite', 'Activité principale', { sel: Object.keys(ACTS), hint: 'L’objet social est proposé automatiquement, vous pouvez le modifier.' })}${F('soc.duree', 'Durée (années)', { type: 'number' })}
 ${F('soc.objet', 'Objet social', { ta: 1, full: 1 })}</div>`, v: () => !!(S.soc.denom.trim() && S.soc.objet.trim() && +S.soc.duree > 0 && +S.soc.duree <= 99) || 'Dénomination, objet social et durée (99 ans maximum) sont requis.' },
  { t: 'Siège social', r: () => { const nr = S.residence === 'ETR'; return `<h2>Où sera fixé le siège social ?</h2><p class="sub">Le siège doit se trouver en France. ${nr ? 'Sans adresse en France, la domiciliation commerciale est la solution habituelle.' : ''}</p>
 <div class="opts">${OPT('siege.type', 'domicile', 'Au domicile du dirigeant', nr ? 'Non disponible sans domicile en France' : 'Possible en France (art. L.123-11-1 C. com.)', { dis: nr })}${OPT('siege.type', 'domiciliation', 'Société de domiciliation', 'Contrat de domiciliation agréée', { tag: nr ? 'Recommandé' : '' })}${OPT('siege.type', 'local', 'Local commercial', 'Bail commercial ou professionnel')}</div>
 <div class="fg" style="margin-top:18px">${S.siege.type === 'domicile' ? F('siege.occup', 'À cette adresse, vous êtes', { sel: ['Propriétaire', 'Locataire', 'Hébergé par un tiers'] }) + (S.siege.occup === 'Hébergé par un tiers' ? F('siege.hebNom', 'Nom et prénom de l’hébergeur', { hint: 'Il signera l’attestation d’hébergement et fournira sa pièce d’identité et un justificatif de domicile.' }) : '') : ''}${F('siege.adresse', 'Adresse du siège', { full: 1 })}${F('siege.cp', 'Code postal')}${F('siege.ville', 'Ville')}</div>`; },
    v: () => (!(S.siege.type && S.siege.adresse && S.siege.cp && S.siege.ville) ? 'Choisissez un type de siège et complétez l’adresse.' : heb() && !S.siege.hebNom.trim() ? 'Indiquez le nom de l’hébergeur.' : true) },
  { t: 'Dirigeant', r: () => `<h2>Le ${DIRT().toLowerCase()} de la société</h2><p class="sub">Ces données servent aux statuts et à la déclaration de non-condamnation et de filiation.</p><div class="fg">
 ${F('dir.civ', 'Civilité', { sel: ['M.', 'Mme'] })}${F('dir.prenom', 'Prénom(s)')}${F('dir.nom', 'Nom de naissance')}
 ${F('dir.naiss', 'Date de naissance', { type: 'date' })}${F('dir.lieu', 'Lieu de naissance (ville, pays)')}${F('dir.nat', 'Nationalité')}
 ${F('dir.adresse', 'Adresse personnelle', { full: 1 })}${F('dir.pays', 'Pays de résidence')}${F('dir.email', 'E-mail', { type: 'email' })}
 ${F('dir.pere', 'Nom et prénom du père', { hint: 'Exigé pour la déclaration de filiation.' })}${F('dir.mere', 'Nom de naissance et prénom de la mère')}</div>`,
    v: () => ['prenom', 'nom', 'naiss', 'lieu', 'nat', 'adresse', 'pays', 'pere', 'mere'].every((k) => S.dir[k].trim()) || 'Tous les champs sont requis sauf l’e-mail.' },
  { t: 'Capital & apports', r: () => { syncAssoc(); return `<h2>Capital social et apports</h2><p class="sub">Apports en numéraire, valeur nominale de 1 € par ${isSAS() ? 'action' : 'part'}. Le capital minimum est de 1 €.</p>
 <div id="arows">${S.assoc.map((a, i) => `<div class="arow"><div class="f"><label>Prénom</label><input data-a="${i}" data-f="prenom" value="${esc(a.prenom)}" ${a.dir ? 'disabled' : ''}></div><div class="f"><label>Nom</label><input data-a="${i}" data-f="nom" value="${esc(a.nom)}" ${a.dir ? 'disabled' : ''}></div><div class="f"><label>Adresse</label><input data-a="${i}" data-f="adresse" value="${esc(a.adresse)}" ${a.dir ? 'disabled' : ''}></div><div class="f"><label>Apport (€)</label><input type="number" min="1" data-a="${i}" data-f="apport" value="${esc(a.apport)}"></div>${!a.dir && !uni() ? `<button type="button" class="x" data-del="${i}" aria-label="Retirer">✕</button>` : '<span></span>'}</div>`).join('')}</div>
 ${uni() ? '' : '<button type="button" class="btn" id="addA" style="margin-top:12px">+ Ajouter un associé</button>'}
 <div class="fg" style="margin-top:18px">${F('liberation', `Part libérée à la constitution (%) — minimum ${minLib()} %`, { type: 'number' })}</div>
 <div class="f" style="margin:18px 0 8px"><label>Dépositaire des fonds</label></div>
 <div class="opts">${OPT('soc.banque', 'Notaire', 'Notaire', S.residence === 'ETR' ? 'Notaire partenaire de JurisWoo, inclus dans votre formule' : 'Dépôt du capital chez un notaire')}${OPT('soc.banque', 'Banque', 'Banque', 'Dépôt du capital sur un compte bancaire')}</div>
 <div class="sum" id="capsum"></div>`; }, v: () => { const c = capital(); if (c < 1) return 'Le capital doit être d’au moins 1 €.'; if (S.assoc.some((a) => !a.prenom || !a.nom || !(+a.apport >= 1))) return 'Complétez chaque associé (nom, prénom, apport ≥ 1 €).'; if (+S.liberation < minLib() || +S.liberation > 100) return `La libération doit être comprise entre ${minLib()} % et 100 %.`; if (!S.soc.banque) return 'Choisissez le dépositaire des fonds : notaire ou banque.'; return true; } },
  { t: 'Fiscalité', r: () => { const eurl = S.forme === 'EURL'; return `<h2>Régime fiscal</h2><p class="sub">${eurl ? 'L’EURL dont l’associé est une personne physique relève de l’impôt sur le revenu par défaut.' : 'Votre société relève de l’impôt sur les sociétés par défaut.'}</p><div class="opts">
 ${OPT('fisc.regime', 'IS', 'Impôt sur les sociétés', eurl ? 'Sur option' : 'Régime par défaut')}${OPT('fisc.regime', 'IR', 'Impôt sur le revenu', eurl ? 'Régime par défaut' : 'Option temporaire (art. 239 bis AB CGI, sous conditions)')}</div>
 <div class="fg" style="margin-top:18px">${F('fisc.tva', 'Régime de TVA', { sel: ['franchise', 'réel simplifié', 'réel normal'] })}${F('fisc.cloture', 'Date de clôture des exercices', { sel: ['31 décembre', '31 mars', '30 juin', '30 septembre'] })}${F('fisc.premier', 'Clôture du premier exercice', { type: 'date', hint: 'Le premier exercice peut durer jusqu’à 24 mois environ.' })}</div>`; }, v: () => !!S.fisc.premier || 'Indiquez la clôture du premier exercice.' },
  { t: 'Pièces obligatoires', r: () => `<h2>Les documents de votre dossier</h2><p class="sub">Catégorie : <b>${CATS[cat()].label}</b>. Vous déposez vos pièces ; la plateforme génère les actes ; JurisWoo transmet les documents officiels au fil de la procédure.</p><p style="font-size:13px;color:var(--mute);margin:-12px 0 0">Formats acceptés : PDF, 10 Mo maximum par fichier.</p>${sections(dossier(cat(), true), 'step')}`,
    v: () => { const m = dossier(cat(), true).filter((p) => p.k === 'client' && !p.opt && !p.later && !p.incl && !S.files[p.id]); return !m.length || 'Pièces manquantes : ' + m.map((p) => p.l).join(', ') + '.'; } },
  { t: 'Formule', nx: 'Générer mes documents →', r: () => { if (nrHT() && !S.formule) S.formule = 'n-uni'; return `<h2>${nrHT() ? 'Votre formule' : 'Choisissez votre formule'}</h2><p class="sub">${nrHT() ? 'Formule unique non-résident : création complète à distance, frais de création compris (notaire, annonce légale, greffe, domiciliation 12 mois). Honoraires JurisWoo facturés HT, sans TVA.' : 'Formules résident. Prix TTC, TVA 20 % incluse. Les frais légaux (annonce légale, greffe) sont réglés au nom de votre société, à l’euro près.'} Paiement en deux fois : à la commande, 50 % des honoraires et la totalité des frais ; à la remise du Kbis, les 50 % d’honoraires restants.</p>
 <div class="opts">${FORMULES_FOR().map((f) => OPT('formule', f.id, `${f.n} — ${eur(f.p)} ${nrHT() ? 'HT' : 'TTC'}`, f.d, { tag: f.tag, ul: f.ul })).join('')}</div>
 ${priceTable(false)}
 <p style="font-size:13px;color:var(--mute);margin-top:12px">${nrHT() ? 'Traductions assermentées : sur devis, si nécessaire.' : 'Option : domiciliation du siège par JurisWoo (12 mois, 142,56 € TTC), ajoutée au premier paiement si vous la demandez à l’étape « Pièces obligatoires ». Le capital se dépose sur le compte bancaire de votre choix.'}</p>`; }, v: () => (!!S.formule && FORMULES_FOR().some((f) => f.id === S.formule)) || 'Choisissez une formule.' },
  { t: 'Génération', nx: 'Continuer vers le paiement →', r: () => { checkSignFresh(); const d = genDocs(), toSign = d.filter((x) => SIGN_CLIENT.includes(x.id)); return `<h2>Documents générés par la plateforme</h2><p class="sub">${esc(S.soc.denom)} · ${S.forme} · capital ${eur(capital())}. Relisez chaque acte, puis signez-les électroniquement ci-dessous.</p>
 ${STALE ? '<div class="note w">Vos réponses ont changé depuis votre signature : relisez les documents mis à jour et signez à nouveau.</div>' : ''}
 <div class="docs">${d.map((x) => `<div class="doc"><div class="sheet">${x.html}</div><h3>${x.t}</h3><p>${x.d}</p><div class="acts"><button type="button" class="btn pri" data-view="${x.id}">Aperçu</button><button type="button" class="btn" data-pdf="${x.id}">Enregistrer</button></div></div>`).join('')}</div>
 <div class="card" style="margin-top:20px" id="signbox"><h3 style="font-size:20px;margin-bottom:6px">Signature électronique de vos documents</h3><p style="color:var(--mute);margin:0 0 8px">Une seule signature s’applique aux ${toSign.length} documents ci-dessous. Le mandat est ensuite contresigné par JurisWoo.</p>
 <ul class="plist" style="margin:10px 0">${toSign.map((x) => `<li class="pi"><div><b>${esc(x.t)}</b></div><div style="display:flex;gap:8px;align-items:center"><span class="badge ${S.sign ? 'b-ok' : 'b-up'}">${S.sign ? 'Signé' : 'À signer'}</span><button type="button" class="up" data-view="${x.id}" style="background:transparent">Lire</button></div></li>`).join('')}</ul>
 <label style="display:flex;gap:10px;align-items:flex-start;margin:12px 0 16px;cursor:pointer"><input type="checkbox" id="acc" ${S.accept ? 'checked' : ''} style="width:22px;height:22px;flex:none;margin-top:2px"><span>J’ai lu les documents ci-dessus, dont le mandat JurisWoo, et j’accepte de les signer électroniquement. Je reconnais que ma signature électronique a la même valeur qu’une signature manuscrite (art. 1367 du Code civil).</span></label>
 ${S.sign ? `<div class="note"><b>${toSign.length} documents signés par ${esc(dirName())}</b> le ${esc(S.signAt)}<br><img src="${S.sign}" alt="Votre signature" style="max-width:260px;height:90px;object-fit:contain;background:#fff;border-radius:8px;margin-top:8px"><br>${paid() ? '' : '<button type="button" class="btn" id="resign" style="margin-top:8px">Signer à nouveau</button>'}</div>` :
   `<div class="f"><label>Votre signature (dessinez avec la souris ou le doigt)</label></div><canvas id="pad" style="width:100%;height:170px;background:#fff;border:2px dashed var(--teal);border-radius:14px;touch-action:none;cursor:crosshair"></canvas>
 <div style="display:flex;gap:10px;margin-top:10px;flex-wrap:wrap"><button type="button" class="btn" id="padClear">Effacer</button><button type="button" class="btn pri" id="padOk">Signer les ${toSign.length} documents</button></div>`}
 ${heb() ? `<div style="border-top:1px solid var(--line);margin-top:22px;padding-top:18px"><h3 style="font-size:18px;margin-bottom:4px">Signature de l’hébergeur — ${esc(S.siege.hebNom)}</h3><p style="color:var(--mute);margin:0 0 10px">L’attestation d’hébergement doit être signée par l’hébergeur. Il signe directement sur cet écran, dans le cadre ci-dessous.</p>
 ${S.hebSign ? `<div class="note"><b>Attestation d’hébergement signée par ${esc(S.siege.hebNom)}</b> le ${esc(S.hebSignAt)}<br><img src="${S.hebSign}" alt="Signature de l’hébergeur" style="max-width:260px;height:90px;object-fit:contain;background:#fff;border-radius:8px;margin-top:8px"><br>${paid() ? '' : '<button type="button" class="btn" id="resign2" style="margin-top:8px">Signer à nouveau</button>'}</div>` :
   `<canvas id="pad2" style="width:100%;height:150px;background:#fff;border:2px dashed var(--teal);border-radius:14px;touch-action:none;cursor:crosshair"></canvas><div style="display:flex;gap:10px;margin-top:10px;flex-wrap:wrap"><button type="button" class="btn" id="padClear2">Effacer</button><button type="button" class="btn pri" id="padOk2">Valider la signature de l’hébergeur</button></div>`}</div>` : ''}
 <button type="button" class="btn" id="saveAll" style="margin-top:14px">Enregistrer tous les documents (PDF)</button></div>`; },
    after: () => { initPad('pad', 'padClear', 'padOk', (u) => { S.sign = u; S.signAt = nowStr(); S.signHash = signHash(); STALE = false; }); initPad('pad2', 'padClear2', 'padOk2', (u) => { S.hebSign = u; S.hebSignAt = nowStr(); }); },
    v: () => (!S.accept ? 'Cochez la case confirmant que vous avez lu les documents.' : !S.sign ? 'Signez vos documents puis cliquez sur « Signer les documents ».' : heb() && !S.hebSign ? 'L’attestation d’hébergement doit être signée par l’hébergeur.' : true) },
  { t: 'Paiement', nx: 'Suivre mon dossier →', r: () => { const P = priceBreakdown(); return `<h2>Paiement de l’acompte</h2><p class="sub">Récapitulatif de votre commande pour ${esc(S.soc.denom)}. Vous réglez maintenant 50 % des honoraires et la totalité des frais ; le solde des honoraires sera demandé à la remise du Kbis.</p>
 ${priceTable(true)}
 ${paid() ? `<div class="note"><b>Premier paiement de ${eur(P.first / 100)} confirmé ✓</b> — votre dossier est transmis à l’équipe JurisWoo.</div>` : SRV.returning ? '<div class="note">Paiement reçu par notre prestataire, confirmation en cours… Cette page se met à jour automatiquement.</div>' : `<div class="note">Paiement sécurisé par carte bancaire via Stripe. Vous serez redirigé vers la page de paiement puis ramené ici.</div><div style="display:flex;gap:8px;align-items:center;margin:12px 0"><label for="promo" style="font-size:14px">Code promo</label><input id="promo" type="text" autocomplete="off" placeholder="Facultatif" style="max-width:200px"></div><button type="button" class="btn pri" id="pay">Payer ${eur(P.first / 100)}</button>`}`; }, v: () => paid() || 'Réglez le premier paiement pour continuer.' },
  { t: 'Suivi du dossier', r: () => { const T = (priceBreakdown().second / 100) * 2, last = SUIVI.length - 1, sv = suivi(); const st = SUIVI.map((s, k) => `<div style="${k <= sv ? '' : 'opacity:.45'}"><b>${k <= sv ? '✓ ' : ''}${s[0]}</b><span>${s[1]}</span></div>`).join('');
    const up = unpaidOpts(); const act = !paid() ? '<div class="note w" style="width:100%">Réglez l’acompte pour transmettre votre dossier à l’équipe JurisWoo.</div>' : up.length && sv >= 1 && sv < last - 1 ? `<div class="note w" style="width:100%">En attente du paiement de vos options JurisWoo : ${up.map((k) => esc(OPTIONS[k].l)).join(', ')}. Le lien de paiement vous est envoyé par e-mail par JurisWoo.</div>` : sv < last - 1 ? '<div class="note" style="width:100%">Votre dossier est entre les mains de l’équipe JurisWoo. Cette page est mise à jour à chaque étape de la procédure.</div>' : sv === last - 1 && !paid2() ? `<div class="note" style="width:100%">Votre dossier a été déposé au greffe. Réglez le solde de <b>${eur(T / 2)}</b> pour recevoir votre extrait Kbis.</div>${SRV.returning ? '<div class="note" style="width:100%">Paiement reçu, confirmation en cours…</div>' : `<button type="button" class="btn pri" id="pay2">Payer le solde de ${eur(T / 2)} et recevoir mon Kbis</button>`}` : paid2() && sv < last ? '<div class="note" style="width:100%">Solde réglé ✓ — votre extrait Kbis sera déposé ici dès sa réception du greffe.</div>' : '';
    return `<h2>${sv >= last ? 'Félicitations, votre société est immatriculée !' : 'Suivi de votre dossier'}</h2><p class="sub">${esc(S.soc.denom)} · ${S.forme} · étape ${sv + 1} sur ${SUIVI.length}</p>
 <div class="tl">${st}</div>
 ${sv >= last ? `<div class="card" style="background:var(--mint);margin-bottom:14px"><b>Extrait Kbis de ${esc(S.soc.denom)}</b><p style="margin:6px 0 10px;color:var(--mute)">Solde de ${eur(T / 2)} réglé ✓. Votre extrait Kbis officiel, transmis par le greffe, est disponible ci-dessous.</p><button type="button" class="btn" data-jv="kbis" data-p="1">Télécharger le Kbis</button></div>` : ''}
 <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px">${act}</div>
 <div class="card" style="margin-top:22px"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h3 style="font-size:22px">Tous les documents de ${esc(S.soc.denom)}</h3><button type="button" class="btn" id="saveAll2">Enregistrer les actes (PDF)</button></div>
 <p style="color:var(--mute);margin:6px 0 0;font-size:14px">Les documents s’ajoutent au fur et à mesure de la procédure.</p>${sections(dossier(cat(), true), 'dossier')}</div>`; }, v: () => true },
];

/* ---------- catégories & pièces ---------- */
export const CATS = {
  res: { label: 'Résident en France (nationalité française ou UE)', note: 'Résident en France : pièce d’identité et justificatif de domicile de moins de 3 mois suffisent pour le dirigeant.' },
  'res-hue': { label: 'Résident en France, hors UE', note: 'Résident hors UE : un titre de séjour en cours de validité permettant d’exercer une activité commerciale ou de diriger une société en France est exigé.' },
  'nr-ue': { label: 'Non-résident (nationalité française, UE / EEE / Suisse)', note: 'Non-résident : le siège doit être fixé en France (domiciliation ou local). Les justificatifs étrangers doivent être traduits en français.' },
  'nr-hue': { label: 'Non-résident hors UE', note: 'Non-résident hors UE : aucun titre de séjour n’est requis pour diriger la société depuis l’étranger. Un visa ou titre de séjour devient nécessaire si vous venez vous installer en France pour l’exploiter. Prévoyez des traductions assermentées et une vigilance bancaire renforcée.' } };
const heb = () => S.siege.type === 'domicile' && S.siege.occup === 'Hébergé par un tiers';
function dossier(c, ctx) {
  const nr = c.startsWith('nr'), sas = ctx ? isSAS() : true, P = [], A = (o) => P.push(o), R = !ctx;
  const H = ctx ? heb() : true, D = ctx ? S.siege.type === 'domicile' : true, pres = ctx ? DIRT() : 'Président';
  /* déposés par le client */
  A({ k: 'client', id: 'id', l: `${c === 'nr-hue' ? 'Passeport' : 'Pièce d’identité'} du ${pres}${ctx && S.dir.nom ? ' ' + dirName() : ''}`, d: 'En cours de validité, recto verso' });
  if (R || !uni()) A({ k: 'client', id: 'idAssoc', l: 'Pièces d’identité des autres associés', d: 'Associés personnes physiques', cond: R && 'Si plusieurs associés' });
  if (c === 'res-hue') A({ k: 'client', id: 'ts', l: 'Titre de séjour en cours de validité', d: 'Permettant de diriger une société ou d’exercer une activité commerciale' });
  if (R || !H) A({ k: 'client', id: 'dom', l: nr ? `Justificatif de domicile à l’étranger du ${pres}` : `Justificatif de domicile du ${pres}`, d: 'De moins de 3 mois' });
  if (H) { A({ k: 'client', id: 'idHeb', l: `Pièce d’identité de l’hébergeur${ctx && S.siege.hebNom ? ' ' + S.siege.hebNom : ''}`, d: 'Si le siège est fixé chez un tiers qui vous héberge', cond: R && 'Si hébergé' });
    A({ k: 'client', id: 'domHeb', l: `Justificatif de domicile au nom de l’hébergeur${ctx && S.siege.hebNom ? ' ' + S.siege.hebNom : ''}`, d: 'De moins de 3 mois', cond: R && 'Si hébergé' }); }
  if (nr) A({ k: 'client', id: 'trad', l: 'Traductions assermentées', d: 'À déposer, ou à demander à JurisWoo', jwOk: 1 });
  if (R || S.siege.type === 'domiciliation') A(nr && !R ? { k: 'client', id: 'domic', l: 'Contrat de domiciliation', d: 'Domiciliation fournie par JurisWoo (IDOMYOU, 12 mois), incluse dans votre formule', incl: 1 } : { k: 'client', id: 'domic', l: 'Contrat de domiciliation', d: 'À déposer, ou domiciliation fournie par JurisWoo', jwOk: 1, cond: R && 'Si domiciliation' });
  if (R || S.siege.type === 'local') A({ k: 'client', id: 'bail', l: 'Bail commercial ou titre de propriété', d: 'Justifiant l’occupation du local', cond: R && 'Si local' });
  A(nr && !R ? { k: 'client', id: 'depot', l: 'Attestation de dépôt des fonds', d: 'Dépôt du capital chez le notaire partenaire de JurisWoo, inclus dans votre formule. Vous versez le capital directement au notaire.', later: 1, incl: 1 } : { k: 'client', id: 'depot', l: 'Attestation de dépôt des fonds', d: R ? 'Délivrée par votre banque (résident) ou par le notaire partenaire (non-résident, inclus)' : 'Délivrée par votre banque après le dépôt du capital', later: 1 });
  if (c === 'nr-hue') A({ k: 'client', id: 'fonds', l: 'Justificatif de l’origine des fonds', d: 'Souvent demandé par la banque', opt: 1 });
  A({ k: 'client', id: 'regl', l: 'Diplôme, carte ou autorisation', d: 'Uniquement si l’activité est réglementée', opt: 1 });
  /* générés par la plateforme */
  const G = (id, l, d, cond) => A({ k: 'gen', id, l, d, cond });
  if (sas) G('liste', 'Liste des souscripteurs', 'Montant souscrit et versé par chaque associé');
  G('statuts', 'Statuts', 'À signer par tous les associés');
  if (sas) G('listeA', 'Liste des souscripteurs (sans adresses personnelles)', 'Version destinée au dépôt public');
  G('statutsA', 'Statuts (sans adresses personnelles)', 'Version destinée au dépôt public');
  G('mandat', 'Mandat JurisWoo', 'Signé par le client et contresigné par JurisWoo');
  G('nc', `Attestation de filiation et de non-condamnation${ctx && S.dir.nom ? ' de ' + S.dir.prenom + ' ' + S.dir.nom : ''}`, 'Pour chaque dirigeant');
  if (R || (D && !H)) G('attDom', 'Attestation de domiciliation au domicile du dirigeant', 'Si le siège est fixé chez le dirigeant', R && 'Si domicile');
  if (H) G('heb', 'Attestation d’hébergement', 'Signée par l’hébergeur', R && 'Si hébergé');
  G('conf', `Justificatif de confidentialité${ctx && S.dir.nom ? ' de ' + S.dir.prenom + ' ' + S.dir.nom : ''}`, 'Non-diffusion de l’adresse personnelle du dirigeant');
  /* transmis par JurisWoo */
  const J = (id, l, d, stage) => A({ k: 'jw', id, l, d, stage });
  J('annonce', 'Annonce légale', 'Attestation de parution, publiée par JurisWoo', 3);
  J('gu', 'Synthèse Guichet unique', 'Récapitulatif du dépôt au guichet unique (INPI)', 4);
  J('gube', 'Synthèse Guichet unique des bénéficiaires effectifs', 'Déclaration des bénéficiaires effectifs', 4);
  J('kbis', `Kbis${ctx && S.soc.denom ? ' de ' + S.soc.denom : ''}`, 'Extrait d’immatriculation au RCS', 5);
  return P;
}
const SEC = { client: ['Documents à déposer par vous', 'Pièces justificatives'], gen: ['Documents générés par la plateforme', 'Rédigés automatiquement à partir de vos réponses'], jw: ['Documents transmis par JurisWoo', 'Ajoutés à votre dossier au fil de la procédure'] };
const genReady = () => S.max >= 10;
function badgeFor(p, mode) {
  if (p.k === 'client') { const f = S.files[p.id]; if (p.incl && mode !== 'ref' && f !== '__jw' && !(f && f !== '__jw')) return ['b-ok', 'Inclus dans votre formule']; if (f === '__jw' && OPTIONS[p.id]) { const s = optState(p.id); return s === 'first' ? ['b-ok', paid() ? 'Réglée avec le premier paiement' : 'Ajoutée au premier paiement'] : s === 'paid' ? ['b-ok', 'Option payée'] : !paid() ? ['b-up', 'Demandé à JurisWoo'] : ['b-up', 'Devis en préparation']; } if (f === '__jw') return ['b-ok', 'Pris en charge par JurisWoo']; if (f) return ['b-ok', 'Reçu']; if (mode === 'ref' && p.cond) return ['b-opt', p.cond]; return p.opt ? ['b-opt', 'Facultatif'] : p.later && !p.jwOk ? ['b-opt', 'Plus tard'] : p.later ? ['b-opt', 'Plus tard ou via JurisWoo'] : p.jwOk ? ['b-up', 'À déposer ou via JurisWoo'] : ['b-up', 'À fournir']; }
  if (p.k === 'gen') { if (mode === 'ref') return ['b-auto', (p.cond ? p.cond + ' · ' : '') + (p.id === 'heb' ? 'Signature de l’hébergeur' : SIGN_CLIENT.includes(p.id) ? 'Signature électronique' : 'Générée')]; if (!(mode === 'dossier' || genReady())) return ['b-auto', 'Générée, à signer électroniquement']; if (p.id === 'mandat' && jwSign()) return ['b-ok', 'Signé par les deux parties']; if (p.id === 'heb') return S.hebSign ? ['b-ok', 'Signé par l’hébergeur'] : ['b-up', 'Signature de l’hébergeur en attente']; return S.sign ? ['b-ok', 'Signé électroniquement'] : ['b-up', 'À signer']; }
  if (mode === 'ref') return ['b-auto', 'Fourni par JurisWoo'];
  return SRV.jwFiles[p.id] ? ['b-ok', (jwAt()[p.id] || SRV.jwFiles[p.id].at) ? 'Transmis le ' + (jwAt()[p.id] || isoToFr(SRV.jwFiles[p.id].at)) : 'Transmis'] : ['b-opt', 'En attente — ' + SUIVI[p.stage][0]];
}
function rowHTML(p, mode) { const b = badgeFor(p, mode), f = S.files[p.id]; let act = '';
  const busy = UPLOADING === p.id;
  if (mode !== 'ref') {
    if (p.k === 'client') { if (f && f !== '__jw') act += `<button type="button" class="up" data-cv="${p.id}" style="background:transparent">Voir</button>`;
      if (busy) act += '<span class="up" aria-live="polite">Envoi…</span>';
      else if (!p.incl && (!f || f === '__jw' || (mode === 'step' && !paid()))) act += `<label class="up">${f && f !== '__jw' ? 'Remplacer' : 'Déposer'}<input type="file" accept="application/pdf" data-file="${p.id}"></label>`;
      if (p.jwOk && !paid() && (mode === 'step' || !f || f === '__jw')) act += `<button type="button" class="up" data-jw="${p.id}" style="background:transparent">${f === '__jw' ? 'Annuler la demande' : 'Je demande à JurisWoo'}</button>`; }
    if (p.k === 'gen' && mode === 'dossier') act += `<button type="button" class="up" data-view="${p.id}" style="background:transparent">Voir</button><button type="button" class="up" data-pdf="${p.id}" style="background:transparent">PDF</button>`;
    if (p.k === 'jw' && SRV.jwFiles[p.id]) act += `<button type="button" class="up" data-jv="${p.id}" style="background:transparent">Voir</button><button type="button" class="up" data-jv="${p.id}" data-p="1" style="background:transparent">PDF</button>`; }
  let opt = ''; const O = OPTIONS[p.id];
  if (mode !== 'ref' && p.k === 'client' && f === '__jw' && O) { const s = optState(p.id);
    opt = `<div class="optbox"><b>Option JurisWoo : ${esc(O.l)}${O.p ? ' — ' + eur(O.p) + ' TTC' : ''}</b><span>${esc(O.d)}</span>${s === 'first' ? `<span>${paid() ? 'Réglée avec votre premier paiement ✓' : 'Ajoutée à votre premier paiement.'}</span>` : s === 'paid' ? `<span>Payée le ${esc(SRV.admin.optPaid[p.id])} ✓</span>` : paid() ? `<span>Devis et lien de paiement envoyés${SRV.admin.optSent[p.id] ? ' le ' + esc(SRV.admin.optSent[p.id]) : ''} à ${esc(S.dir.email || 'votre adresse e-mail')}.</span>` : '<span>Le devis vous sera envoyé par e-mail sous 72 h après le premier paiement.</span>'}</div>`; }
  return `<li class="pi"><div><b>${esc(p.l)}</b><span>${esc(p.d)}</span>${opt}</div><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:flex-end"><span class="badge ${b[0]}">${esc(b[1])}</span>${act}</div></li>`; }
function sections(list, mode) { return ['client', 'gen', 'jw'].map((k) => { const it = list.filter((p) => p.k === k); return it.length ? `<h3 style="font-size:18px;margin:22px 0 4px">${SEC[k][0]}</h3><p style="color:var(--mute);font-size:14px;margin:0 0 10px">${SEC[k][1]}</p><ul class="plist">${it.map((p) => rowHTML(p, mode)).join('')}</ul>` : ''; }).join(''); }

/* ---------- actes ---------- */
const DEBUT = { '31 décembre': '1er janvier', '31 mars': '1er avril', '30 juin': '1er juillet', '30 septembre': '1er octobre' };
function headCo() { return `<p class="c" style="margin-top:10px">${esc(S.soc.denom)}<br>${FORMES[S.forme].replace(/^./, (m) => m.toUpperCase()).replace(' unipersonnelle', ' à associé unique')}<br>Capital : ${esc(capital().toLocaleString('fr-FR'))} euros<br>Siège social : ${B(siegeAdr())}</p>`; }
function docStatutsSASU() { const c = capital(), lib = +S.liberation;
  const V = { pres: esc(dirName()), nat: B(S.dir.nat), naiss: B(fmtD(S.dir.naiss)), lieu: B(S.dir.lieu), adr: ANON ? '' : `, demeurant ${B(fullAdr())}`, objet: B(S.soc.objet), denom: `<b>${esc(S.soc.denom)}</b>`, siege: B(siegeAdr()), debut: esc(DEBUT[S.fisc.cloture] || '1er janvier'), fin: esc(S.fisc.cloture), premier: B(longD(S.fisc.premier)) + '.', capital: esc(c.toLocaleString('fr-FR')), nb: esc(c.toLocaleString('fr-FR')), nominal: '1', deposant: esc(dirName()), banque: B(depotTxt()),
    liber: lib >= 100 ? 'Les actions ont été souscrites et libérées en totalité.' : `Les actions ont été souscrites en totalité et libérées à hauteur de ${esc(lib)} %, soit ${eur((c * lib) / 100)} ; le solde sera libéré dans un délai maximum de cinq (5) ans à compter de l’immatriculation de la Société.` };
  const body = STATUTS_SASU.map(([t, x]) => { const s = esc(x).replace(/\{\{(\w+)\}\}/g, (_, k) => V[k] ?? '').replace(/né\(e\)/g, ne()); return t === 'li' ? `<li>${s}</li>` : `<${t === 'p' ? 'p' : t}>${s}</${t === 'p' ? 'p' : t}>`; }).join('').replace(/<\/li><(?!li)/g, '</li></ul><').replace(/(<\/(?:p|h2|h3)>)<li>/g, '$1<ul><li>');
  const annexe = `<div style="border-top:2px solid #ccc;margin-top:36px;padding-top:24px">${headCo()}<h1 style="font-size:20px">ANNEXE 1</h1><p class="c"><b>État des actes accomplis au nom et pour le compte de la Société en formation avant la signature des Statuts</b></p><ul><li>Dépôt du capital social auprès de ${B(depotTxt())}.</li><li>Ouverture d’un compte au nom de la Société en formation auprès de ${B(depotTxt())}.</li>${S.siege.type === 'domiciliation' ? '<li>Contrat de domiciliation pour un montant mensuel de <span class="blank">&nbsp;</span> euros.</li>' : ''}</ul><p>Autres actes accomplis pour le compte de la société en formation : <span class="blank">&nbsp;</span></p><p>Fait à ${B(S.siege.ville)}, le ${today()}</p><div class="sig"><div>${esc(dirName())}, Associé unique${sigImg()}</div></div></div>`;
  return `${headCo()}<h1 style="margin:24px 0">STATUTS CONSTITUTIFS</h1>${body}<p style="margin-top:28px">Fait à ${B(S.siege.ville)}, le ${today()}</p><div class="sig"><div>${esc(dirName())}, Associé unique${sigImg()}</div><div>${esc(dirName())}, Président<br><i>Bon pour acceptation des fonctions de Président</i>${sigImg()}</div></div>${annexe}`; }
let ANON = false; const PA = (x) => (ANON ? '<i>[adresse personnelle non publiée]</i>' : B(x)); const anon = (f) => () => { ANON = true; try { return f(); } finally { ANON = false; } };
function docStatuts() { if (S.forme === 'SASU') return docStatutsSASU(); const sas = isSAS(), T = sas ? 'actions' : 'parts sociales', c = capital(), D = DIRT(), as = S.assoc, u = uni();
  const ass = u ? 'l’associé unique' : 'les associés';
  return `<h1>STATUTS</h1><p class="c">${esc(S.soc.denom)}<br>${FORMES[S.forme].replace(/^./, (m) => m.toUpperCase())} au capital de ${eur(c)}<br>Siège social : ${B(siegeAdr())}</p>
 <p>${u ? `Le soussigné, ${esc(dirName())}, demeurant ${PA(fullAdr())},` : 'Les soussignés :</p><ul>' + as.map((a) => `<li>${esc(a.prenom + ' ' + a.nom)}, demeurant ${PA(a.adresse)}</li>`).join('') + '</ul><p>'} a établi ainsi qu’il suit les statuts de la société ${u ? 'qu’il a décidé de constituer' : 'qu’ils ont décidé de constituer entre eux'}.</p>
 <h2>Article 1 — Forme</h2><p>Il est institué une ${FORMES[S.forme]} régie par les dispositions légales et réglementaires en vigueur, notamment les articles ${sas ? 'L.227-1 et suivants' : 'L.223-1 et suivants'} du Code de commerce, ainsi que par les présents statuts.</p>
 <h2>Article 2 — Objet</h2><p>La société a pour objet, en France et à l’étranger : ${B(S.soc.objet)} ; et plus généralement toutes opérations industrielles, commerciales, financières, mobilières ou immobilières se rattachant directement ou indirectement à cet objet ou susceptibles d’en faciliter la réalisation.</p>
 <h2>Article 3 — Dénomination</h2><p>La société a pour dénomination : <b>${esc(S.soc.denom)}</b>${S.soc.sigle ? ` ; sigle : ${esc(S.soc.sigle)}` : ''}. Dans tous les actes et documents émanant de la société, la dénomination doit être précédée ou suivie des mots « ${sas ? 'Société par actions simplifiée' : 'Société à responsabilité limitée'} » ou des initiales « ${sas ? 'SAS' : 'SARL'} » et de l’énonciation du capital social.</p>
 <h2>Article 4 — Siège social</h2><p>Le siège social est fixé au ${B(siegeAdr())}. Il pourra être transféré en tout autre lieu par décision du ${D.toLowerCase()}, sous réserve de ratification par ${ass}.</p>
 <h2>Article 5 — Durée</h2><p>La durée de la société est fixée à ${esc(S.soc.duree)} années à compter de son immatriculation au registre du commerce et des sociétés, sauf dissolution anticipée ou prorogation.</p>
 <h2>Article 6 — Apports</h2><p>Il est fait apport à la société de sommes en numéraire, soit :</p><ul>${as.map((a) => `<li>${esc(a.prenom + ' ' + a.nom)} : ${eur(a.apport)}</li>`).join('')}</ul><p>Soit un total de ${eur(c)}, libéré à hauteur de ${esc(S.liberation)} %, soit ${eur(Math.round(c * S.liberation) / 100)}, ainsi qu’il résulte de l’attestation du dépositaire, ${B(depotTxt())}, auprès duquel les fonds ont été déposés au nom de la société en formation.${+S.liberation < 100 ? ` Le solde sera libéré sur appel du ${D.toLowerCase()} dans un délai maximum de cinq ans à compter de l’immatriculation.` : ''}</p>
 <h2>Article 7 — Capital social</h2><p>Le capital social est fixé à ${eur(c)}. Il est divisé en ${c.toLocaleString('fr-FR')} ${T} de 1 € de valeur nominale chacune, ${sas ? 'souscrites' : 'souscrites et réparties'} comme suit :</p><table><tr><th>Associé</th><th>Nombre de ${T}</th></tr>${as.map((a) => `<tr><td>${esc(a.prenom + ' ' + a.nom)}</td><td>${(+a.apport).toLocaleString('fr-FR')}</td></tr>`).join('')}</table>
 <h2>Article 8 — ${sas ? 'Forme et transmission des actions' : 'Cession des parts sociales'}</h2><p>${sas ? `Les actions sont nominatives et inscrites en compte au nom de leur titulaire. ${u ? 'Les actions détenues par l’associé unique sont librement cessibles.' : 'Toute cession d’actions à un tiers non associé est soumise à l’agrément préalable de la collectivité des associés statuant à la majorité des deux tiers des droits de vote.'}` : `${u ? 'Les parts sociales de l’associé unique sont librement cessibles.' : 'Les parts sociales ne peuvent être cédées à des tiers qu’avec le consentement de la majorité des associés représentant au moins la moitié des parts sociales, conformément à l’article L.223-14 du Code de commerce.'} La cession est constatée par écrit et rendue opposable à la société dans les formes légales.`}</p>
 <h2>Article 9 — ${D}</h2><p>${sas ? `La société est représentée à l’égard des tiers par un Président, personne physique ou morale, associé ou non, désigné par ${ass}. Le Président est investi des pouvoirs les plus étendus pour agir en toute circonstance au nom de la société, dans la limite de l’objet social (art. L.227-6 C. com.).` : `La société est gérée par un ou plusieurs gérants, personnes physiques, associés ou non, nommés par ${ass}. Dans les rapports avec les tiers, le gérant est investi des pouvoirs les plus étendus pour agir au nom de la société, dans la limite de l’objet social.`} La durée du mandat est illimitée, sauf décision contraire.</p>
 <h2>Article 10 — Décisions ${u ? 'de l’associé unique' : 'collectives'}</h2><p>${u ? `L’associé unique exerce les pouvoirs dévolus par la loi à la collectivité des associés. Ses décisions sont répertoriées dans un registre.` : sas ? 'Les décisions ordinaires sont prises à la majorité simple des droits de vote des associés présents ou représentés ; les décisions extraordinaires (modification des statuts, augmentation ou réduction du capital, fusion, dissolution) à la majorité des deux tiers. Chaque action donne droit à une voix.' : 'Les décisions sont prises dans les conditions de majorité prévues aux articles L.223-29 et L.223-30 du Code de commerce. Chaque part sociale donne droit à une voix.'}</p>
 <h2>Article 11 — Commissaires aux comptes</h2><p>La désignation d’un commissaire aux comptes est obligatoire lorsque les seuils légaux sont dépassés ; elle est facultative dans les autres cas.</p>
 <h2>Article 12 — Exercice social</h2><p>L’exercice social commence le lendemain du ${esc(S.fisc.cloture)} et se termine le ${esc(S.fisc.cloture)} de chaque année. Par exception, le premier exercice commencera à la date d’immatriculation et sera clos le ${S.fisc.premier ? longD(S.fisc.premier) : B('')}.</p>
 <h2>Article 13 — Affectation des résultats</h2><p>Sur le bénéfice de l’exercice, diminué le cas échéant des pertes antérieures, il est prélevé 5 % pour constituer la réserve légale, jusqu’à ce que celle-ci atteigne le dixième du capital. Le solde est affecté sur décision de ${ass}.</p>
 <h2>Article 14 — Régime fiscal</h2><p>La société est soumise ${S.fisc.regime === 'IS' ? 'à l’impôt sur les sociétés' : 'à l’impôt sur le revenu'}${S.forme === 'EURL' ? (S.fisc.regime === 'IS' ? ', sur option exercée par l’associé unique' : ', régime de droit commun de l’EURL dont l’associé unique est une personne physique') : S.fisc.regime === 'IR' ? ', sur option exercée dans les conditions de l’article 239 bis AB du Code général des impôts' : ''}.</p>
 <h2>Article 15 — Nomination du premier ${D.toLowerCase()}</h2><p>Est nommé${S.dir.civ === 'Mme' ? 'e' : ''} en qualité de premier ${D.toLowerCase()} de la société, pour une durée illimitée : ${esc(dirName())}, ${ne()} le ${B(fmtD(S.dir.naiss))} à ${B(S.dir.lieu)}, de nationalité ${B(S.dir.nat)}, demeurant ${PA(fullAdr())}, qui déclare accepter ces fonctions et n’être frappé${S.dir.civ === 'Mme' ? 'e' : ''} d’aucune mesure susceptible de lui en interdire l’exercice.</p>
 <h2>Article 16 — Actes accomplis pour le compte de la société en formation</h2><p>Un état des actes accomplis pour le compte de la société en formation est annexé aux présents statuts. L’immatriculation emportera reprise de ces engagements par la société.</p>
 <h2>Article 17 — Formalités</h2><p>Tous pouvoirs sont donnés au porteur d’un original des présentes, ainsi qu’à la société JurisWoo, pour accomplir les formalités de publicité, de dépôt et d’immatriculation.</p>
 <p style="margin-top:28px">Fait à ${B(S.siege.ville)}, le ${today()}, en ${as.length + 2} exemplaires originaux.</p><div class="sig">${as.map((a) => `<div>${esc(a.prenom + ' ' + a.nom)}${a.dir ? sigImg() : '<br><i>Signature à recueillir auprès de cet associé</i>'}</div>`).join('')}</div>`; }
function docNC() { return `<h1>ATTESTATION DE FILIATION<br>DÉCLARATION DE NON-CONDAMNATION</h1><p class="c">(Souscrite en application de l’article A.123-51 du Code de commerce)</p>
 <p>Je soussigné${S.dir.civ === 'Mme' ? 'e' : ''},</p><p>${esc(S.dir.civ)} ${esc(S.dir.prenom + ' ' + S.dir.nom)}</p><p>${ne()[0].toUpperCase() + ne().slice(1)} le : ${B(fmtD(S.dir.naiss))}</p><p>À : ${B(S.dir.lieu)}</p><p>De nationalité : ${B(S.dir.nat)}</p><p>Demeurant : ${B(fullAdr())}</p>
 <p>Atteste avoir la filiation suivante :</p><p>Prénom et Nom du Père : ${B(S.dir.pere)}</p><p>Prénom et Nom de jeune fille de la Mère : ${B(S.dir.mere)}</p>
 <p>Déclare sur l’honneur, conformément à l’article A.123-51 du Code de commerce, n’avoir fait l’objet d’aucune condamnation pénale, ni de sanction civile ou administrative de nature à m’interdire de gérer, d’administrer ou de diriger une personne morale, ou d’exercer une activité commerciale.</p>
 <p>Fait à ${B(S.siege.ville)}, le ${today()}</p><div class="sig"><div>${esc(dirName())}, ${DIRT()}${S.dir.civ === 'Mme' ? 'e' : ''}${sigImg()}</div></div>`; }
function docListe() { const c = capital(), lib = +S.liberation, act = isSAS() ? 'actions' : 'parts sociales'; const tot = (c * lib) / 100;
  return `${headCo()}<h1 style="margin:24px 0">LISTE DES SOUSCRIPTEURS</h1><table><tr><th>Souscripteurs</th><th>Nombre d’${isSAS() ? 'actions' : 'parts'} souscrites</th><th>Montant total des souscriptions</th><th>Apports en numéraire versés</th><th>Apports en nature</th><th>Solde restant à libérer</th></tr>${S.assoc.map((a) => `<tr><td>${a.dir ? esc(S.dir.civ) + ' ' : ''}${esc(a.prenom + ' ' + a.nom)}${ANON ? '' : `<br>demeurant ${B(a.adresse)}`}</td><td>${(+a.apport).toLocaleString('fr-FR')} ${act}</td><td>${eur(a.apport)}</td><td>${eur((a.apport * lib) / 100)}</td><td>0 €</td><td>${eur(a.apport - (a.apport * lib) / 100)}</td></tr>`).join('')}</table>
 <p>Le présent état, qui constate la souscription de ${c.toLocaleString('fr-FR')} ${act} de la société, ainsi que le versement de la somme de ${eur(tot)} correspondant à la libération des apports en numéraire, dans les proportions visées ci-dessus, est certifié exact, sincère et véritable par le ${DIRT()} désigné dans les statuts constitutifs de la société.</p><p>Fait à ${B(S.siege.ville)}, le ${today()}</p><p>En un (1) exemplaire.</p><div class="sig"><div>${esc(dirName())}, ${uni() ? 'Associé unique' : DIRT()}${sigImg()}</div></div>`; }
function docDomicile() { return `<h1>ATTESTATION DE DOMICILIATION</h1><p class="c">Article L.123-11-1 du Code de commerce</p><p>Je soussigné${S.dir.civ === 'Mme' ? 'e' : ''}, <b>${esc(dirName())}</b>, futur ${DIRT()} de la société <b>${esc(S.soc.denom)}</b> en cours de constitution, atteste que le siège de cette société est fixé à mon domicile, situé ${B(siegeAdr())}.</p><p>Je certifie qu’aucune disposition législative ni stipulation contractuelle (bail, règlement de copropriété) ne s’y oppose ou, à défaut, que cette domiciliation est limitée à la durée prévue par la loi.</p><p style="margin-top:28px">Fait à ${B(S.siege.ville)}, le ${today()}</p><div class="sig"><div>${esc(dirName())}${sigImg()}</div></div>`; }

export const FORM_RES = [{ id: 'r-std', n: 'Standard', p: 99, d: 'Création clé en main, vérifiée par un juriste — dossier traité sous 72 h', tag: 'Recommandé', ul: ['JurisWoo prend en charge l’ensemble des formalités à travers sa plateforme', 'Signature électronique de tous les documents', 'Vérification du dossier par un juriste partenaire', 'Publication de l’annonce légale et dépôt au guichet unique', 'Suivi en ligne jusqu’au Kbis'] },
  { id: 'r-pre', n: 'Premium', p: 199, d: 'Accompagnement prioritaire — dossier traité en 24 h ouvrées', ul: ['Tout Standard', 'Traitement prioritaire du dossier en 24 h ouvrées', 'Rendez-vous de 30 min avec un juriste', 'Aide à l’ouverture du compte bancaire professionnel'] }];
export const FORM_NR = [{ id: 'n-uni', n: 'Formule non-résident', p: 400, d: 'Création complète à distance, frais de création compris', tag: 'Tout compris', ul: ['Dépôt du capital chez le notaire partenaire', 'Domiciliation du siège à Paris pendant 12 mois', 'Annonce légale, immatriculation au RCS et bénéficiaires effectifs', 'Statuts et actes signés électroniquement, suivi jusqu’au Kbis'] }];
const FORMULES_FOR = () => (S.residence === 'ETR' ? FORM_NR : FORM_RES);
// Non-résidents : formule unique, honoraires 400 € HT sans TVA + frais de création. Résidents : prix affichés TTC (99 € / 199 € TTC, TVA 20 % incluse) + frais légaux.
const nrHT = () => S.residence === 'ETR';
/* Frais de création (centimes TTC), d'après les feuilles de route JurisWoo du 11/12/2026.
   À garder identiques dans supabase/functions/create-incorporation-checkout. */
export const FEES = { notaire: 36000, annonceSASU: 17040, annonceSAS: 23880, rcs: 3745, be: 2141, domic: 14256 };
/** Décomposition du prix (en centimes) : honoraires, frais, premier paiement, solde au Kbis. */
export function priceBreakdown(st) {
  const s = st || S; const nr = s.residence === 'ETR';
  const f = (nr ? FORM_NR : FORM_RES).find((x) => x.id === s.formule) || (nr ? FORM_NR[0] : FORM_RES[0]);
  // Résidents : f.p est un prix TTC (décision du 17/12/2026) ; non-résidents : f.p est HT, sans TVA.
  const honoTotal = Math.round(f.p * 100), honoHT = nr ? honoTotal : Math.round(honoTotal / 1.2);
  const sas = s.forme === 'SAS';
  const lines = [];
  if (nr) lines.push(['Dépôt de capital (honoraires du notaire)', FEES.notaire]);
  // Non-résidents : prix unique (731,82 € de frais de création), quelle que soit la forme (décision du 12/12/2026).
  if (nr) lines.push(['Annonce légale de constitution', FEES.annonceSASU]);
  else lines.push([`Annonce légale de constitution ${sas ? 'SAS' : 'SASU'}`, sas ? FEES.annonceSAS : FEES.annonceSASU]);
  lines.push(['Immatriculation au RCS', FEES.rcs], ['Déclaration des bénéficiaires effectifs', FEES.be]);
  if (nr || (s.siege?.type === 'domiciliation' && s.files?.domic === '__jw')) lines.push(['Domiciliation 12 mois (IDOMYOU)', FEES.domic]);
  const frais = lines.reduce((a, l) => a + l[1], 0), half = Math.ceil(honoTotal / 2);
  return { nr, formule: f, honoHT, honoTotal, vat: honoTotal - honoHT, lines, frais, first: half + frais, second: honoTotal - half, total: honoTotal + frais };
}
function priceTable(full) { const P = priceBreakdown(); const row = (a, b, st = '') => `<div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px;${st}"><span style="flex:1 1 auto">${a}</span><b style="font-weight:${st.includes('teal') ? 700 : 600};text-align:right;${/€|HT$/.test(b) ? 'white-space:nowrap;flex:none' : 'flex:0 1 55%'}">${b}</b></div>`;
  return `<div class="card" style="max-width:560px;margin-top:16px;display:grid;gap:6px">${row(`Honoraires JurisWoo — ${esc(P.formule.n)}`, eur(P.honoHT / 100) + ' HT')}${P.nr ? row('TVA', 'Non applicable (client non-résident)', 'color:var(--mute)') : row('TVA 20 %', eur(P.vat / 100), 'color:var(--mute)')}
 <div style="border-top:1px solid var(--line);margin-top:4px;padding-top:6px;font-size:14px;color:var(--mute)">${P.nr ? 'Frais de création' : 'Frais légaux'} (réglés au nom de la société, à l’euro près)</div>${P.lines.map((l) => row(esc(l[0]), eur(l[1] / 100), 'font-size:14px')).join('')}
 ${row(P.nr ? 'Sous-total frais de création' : 'Sous-total frais légaux', eur(P.frais / 100), 'font-size:14px')}
 <div style="border-top:1px solid var(--line);margin-top:4px;padding-top:8px">${row('Total', eur(P.total / 100))}</div>
 ${full || true ? `${row('À la commande : 50 % des honoraires + frais', eur(P.first / 100), 'font-size:18px;color:var(--teal)')}${row('À la remise du Kbis : 50 % des honoraires', eur(P.second / 100), 'color:var(--mute)')}` : ''}</div>`; }
/* Options JurisWoo demandées à l'étape « Pièces obligatoires » */
export const OPTIONS = { domic: { l: 'Domiciliation du siège à Paris (IDOMYOU, 12 mois)', p: 142.56, d: '9,90 € HT par mois en engagement annuel, réglés avec votre premier paiement.' },
  trad: { l: 'Traductions assermentées', p: null, d: 'Sur devis, selon le nombre de pages. Devis et lien de paiement envoyés sous 72 h.' } };
const optState = (k) => (k === 'domic' ? 'first' : SRV.admin.optPaid[k] ? 'paid' : 'sent');
const unpaidOpts = () => Object.keys(OPTIONS).filter((k) => S.files[k] === '__jw' && OPTIONS[k].p && optState(k) === 'sent');
export const SUIVI = [['Dossier reçu', 'Premier paiement réglé, pièces et actes réceptionnés'], ['Société en formation', 'Vérification de vos statuts, pièces et informations par un juriste JurisWoo'], ['Mandat contresigné par JurisWoo', 'Le mandat est signé par les deux parties'], ['Annonce légale publiée', 'JurisWoo publie l’avis et transmet l’attestation de parution'], ['Dossier déposé au guichet unique (INPI)', 'JurisWoo transmet les synthèses du guichet unique'], ['Kbis disponible', 'Solde des honoraires réglé, extrait Kbis remis']];
const fml = () => FORMULES_FOR().find((x) => x.id === S.formule) || FORMULES_FOR()[0];
function docMandat() { const D = DIRT() + (S.dir.civ === 'Mme' && DIRT() === 'Président' ? 'e' : '');
  return `<h1>MANDAT</h1><p>Je soussigné${S.dir.civ === 'Mme' ? 'e' : ''},</p>
 <p>${esc(dirName()) || B('')}, ${D} de la société ${B(S.soc.denom)}, reconnais que la société JurisWoo agit en mon nom et pour mon compte dans le cadre des formalités d’immatriculation de la société ${B(S.soc.denom)}.</p>
 <p>Donne mandat à :</p>
 <p class="c" style="color:inherit"><b>JurisWoo</b><br>Société par actions simplifiée à associé unique au capital de 5 euros<br>Immatriculée au RCS de Paris sous le numéro 108 733 486<br>(société éditrice des sites juriswoo.com et juriswoo.my)<br>représentée par son Président, M. Berrahma Mohammed Nadir<br>8 bis Rue Abel<br>75012 PARIS</p>
 <p>aux fins d’effectuer toutes les formalités prescrites par les dispositions législatives et réglementaires en vigueur auprès de l’INPI, du Greffe du Tribunal de Commerce ou de toute autre administration, en ce compris toute formalité d’inscription, de création, de modification, de radiation, de demande de confidentialité au RCS, de correction/complétion auprès du Registre National des Entreprises, du registre du Commerce et des Sociétés ou du registre des bénéficiaires effectifs.</p>
 <p>Fait à ${B(S.siege.ville)}, le ${today()}</p>
 <div class="sig"><div>Le mandant<br>${esc(dirName())}, ${D}<br>${S.sign ? `<img src="${S.sign}" alt="Signature du mandant" style="height:70px;max-width:100%;object-fit:contain"><br><small>Signé électroniquement le ${esc(S.signAt)}</small>` : '<i>En attente de signature</i>'}</div>
 <div>Le mandataire<br>Pour JurisWoo, M. Berrahma Mohammed Nadir, Président<br>Bon pour acceptation du mandat<br>${jwSign() ? `<span style="display:inline-block;border:2px solid #1f7a63;color:#1f7a63;border-radius:8px;padding:6px 12px;margin:8px 0;font:600 14px Inter,sans-serif;transform:rotate(-3deg)">JurisWoo · Mandat accepté</span><br><small>Contresigné électroniquement le ${esc(jwSign())}</small>` : '<i>Contresignature après vérification du dossier</i>'}</div></div>`; }
function initPad(id, clr, ok, done) { const c = ROOT.querySelector('#' + id); if (!c) return; const r = window.devicePixelRatio || 1; c.width = c.clientWidth * r; c.height = c.clientHeight * r; const x = c.getContext('2d'); x.scale(r, r); x.lineWidth = 2.4; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#14273d'; let d = false, inked = false;
  const pt = (e) => { const b = c.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  c.onpointerdown = (e) => { d = true; c.setPointerCapture(e.pointerId); const [a, b] = pt(e); x.beginPath(); x.moveTo(a, b); };
  c.onpointermove = (e) => { if (!d) return; const [a, b] = pt(e); x.lineTo(a, b); x.stroke(); inked = true; };
  c.onpointerup = c.onpointercancel = () => { d = false; };
  ROOT.querySelector('#' + clr).onclick = () => { x.clearRect(0, 0, c.width, c.height); inked = false; };
  ROOT.querySelector('#' + ok).onclick = () => { if (!inked) { $('#qerr').textContent = 'Dessinez la signature dans le cadre.'; return; } done(c.toDataURL('image/png')); const y = scrollY; render(); scrollTo(0, y); }; }
export const SIGN_CLIENT = ['liste', 'statuts', 'listeA', 'statutsA', 'mandat', 'nc', 'attDom', 'conf'];
const sigImg = () => (S.sign ? `<br><img src="${S.sign}" alt="Signature" style="height:60px;max-width:100%;object-fit:contain"><br><small>Signé électroniquement le ${esc(S.signAt)}</small>` : '<br><i>Signature électronique en attente</i>');
const hebImg = () => (S.hebSign ? `<br><img src="${S.hebSign}" alt="Signature" style="height:60px;max-width:100%;object-fit:contain"><br><small>Signé électroniquement le ${esc(S.hebSignAt)}</small>` : '<br><i>Signature électronique de l’hébergeur en attente</i>');
function docHeb() { return `<h1>ATTESTATION D’HÉBERGEMENT</h1><p>Je soussigné(e), <b>${B(S.siege.hebNom)}</b>, demeurant ${B(siegeAdr())},</p><p>atteste sur l’honneur héberger à mon domicile <b>${esc(dirName())}</b>, ${ne()} le ${B(fmtD(S.dir.naiss))} à ${B(S.dir.lieu)},</p><p>et autoriser la fixation du siège social de la société <b>${esc(S.soc.denom)}</b>, ${FORMES[S.forme]} en cours de constitution, à cette adresse.</p><p>Je joins à la présente une copie de ma pièce d’identité et un justificatif de domicile de moins de trois mois.</p><p style="margin-top:28px">Fait à ${B(S.siege.ville)}, le ${today()}</p><div class="sig"><div>${B(S.siege.hebNom)}<br><i>L’hébergeur</i>${hebImg()}</div></div>`; }
function docConf() { return `<h1>JUSTIFICATIF DE CONFIDENTIALITÉ</h1><p class="c">Non-diffusion de l’adresse personnelle du dirigeant</p><p>Je soussigné${S.dir.civ === 'Mme' ? 'e' : ''}, <b>${esc(dirName())}</b>, futur ${DIRT()} de la société <b>${esc(S.soc.denom)}</b> en cours de constitution,</p><p>demande que mon adresse personnelle ne soit pas rendue accessible au public, et que soient seules diffusées les versions des statuts et de la liste des souscripteurs établies sans adresses personnelles.</p><p>Mon adresse personnelle est communiquée aux seules autorités et organismes habilités à en connaître. L’adresse du siège social, ${B(siegeAdr())}, est retenue pour toute correspondance publique.</p><p style="margin-top:28px">Fait à ${B(S.siege.ville)}, le ${today()}</p><div class="sig"><div>${esc(dirName())}${sigImg()}</div></div>`; }
function genDocs() { if (!S.forme) return []; const L = dossier(cat(), true).filter((p) => p.k === 'gen'), Fn = { liste: docListe, statuts: docStatuts, listeA: anon(docListe), statutsA: anon(docStatuts), mandat: docMandat, nc: docNC, attDom: docDomicile, heb: docHeb, conf: docConf };
  return L.map((p) => ({ id: p.id, t: p.l, d: p.id === 'mandat' ? (jwSign() ? 'Signé par les deux parties' : S.sign ? 'Signé par le client — contresignature JurisWoo en attente' : 'À signer ci-dessous') : p.d, html: Fn[p.id]() })); }

/* ---------- intégrité de la signature ---------- */
// Une signature vaut pour un contenu : si le client revient modifier ses
// réponses après avoir signé, la signature est retirée et redemandée.
function signHash() { const j = JSON.stringify([S.forme, S.nb, S.residence, S.nat, S.soc, S.siege, S.dir, S.assoc, S.liberation, S.fisc]); let h = 5381; for (let i = 0; i < j.length; i++) h = ((h << 5) + h + j.charCodeAt(i)) | 0; return String(h >>> 0); }
let STALE = false;
function checkSignFresh() { if (S.sign && !paid() && S.signHash && S.signHash !== signHash()) { S.sign = null; S.signAt = null; S.signHash = null; S.accept = false; S.hebSign = null; S.hebSignAt = null; STALE = true; } }

/* ---------- impression / PDF ---------- */
export const PAPER_CSS = `body{margin:0;background:#fff;color:#1b1b1b;font:12pt/1.6 'Source Serif 4',Georgia,serif}.paper{padding:18mm 16mm}.paper h1{font-size:18pt;text-align:center;margin:0 0 6px;font-weight:600}.paper h2{font-size:12.5pt;margin:18px 0 6px;font-weight:600}.paper h3{font-size:12pt;margin:14px 0 4px}.paper .c{text-align:center;color:#555;margin:0 0 20px}.paper table{width:100%;border-collapse:collapse;font-size:10.5pt;margin:10px 0}.paper td,.paper th{border:1px solid #ccc;padding:6px 8px;text-align:left}.paper .sig{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:24px;margin-top:36px;break-inside:avoid}.paper .sig div{border-top:1px solid #999;padding-top:6px;font-size:10.5pt}.paper .blank{border-bottom:1px dotted #888;padding:0 40px}.brk{break-after:page}@page{size:A4;margin:0}`;
export function printDocs(list) {
  const f = document.createElement('iframe'); f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(f);
  const d = f.contentDocument;
  d.open(); d.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${esc(list.length === 1 ? list[0].t : 'Actes ' + (S?.soc?.denom || ''))}</title><link href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,400;8..60,600&display=swap" rel="stylesheet"><style>${PAPER_CSS}</style></head><body>${list.map((x, i) => `<div class="paper ${i < list.length - 1 ? 'brk' : ''}">${x.html}</div>`).join('')}</body></html>`); d.close();
  const go = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } finally { setTimeout(() => f.remove(), 60000); } };
  setTimeout(go, 600);
}

/* ---------- rendu ---------- */
let UPLOADING = null;
const $ = (s) => ROOT.querySelector(s);
const locked = () => paid();
function render() { const i = S.step, N = STEPS.length;
  $('#steps').innerHTML = STEPS.map((s, k) => { const dis = k > S.max || (locked() && k < N - 1); return `<li class="${k < i || (k <= S.max && k !== i) ? 'done' : ''} ${k === i ? 'cur' : ''}"><button type="button" data-go="${k}" ${dis ? 'disabled' : ''}><i>${k < i || (k <= S.max && k !== i) ? '✓' : k + 1}</i>${s.t}</button></li>`; }).join('');
  $('#stxt').textContent = `Étape ${i + 1} sur ${N}`; $('#spct').textContent = Math.round(((i + 1) / N) * 100) + ' %'; $('#sbar').style.width = ((i + 1) / N) * 100 + '%';
  $('#qbody').innerHTML = STEPS[i].r(); $('#qerr').textContent = ERR; ERR = '';
  $('#prev').disabled = i === 0 || locked(); $('#next').hidden = i === N - 1; $('#next').textContent = STEPS[i].nx || 'Suivant →'; if (STEPS[i].after) STEPS[i].after();
  $('#demo').hidden = locked(); $('#reset').hidden = locked();
  if (i === 6) capSum();
  if (!locked()) API.save(S);
}
let ERR = '';
function capSum() { const c = capital(); const el = $('#capsum'); if (el) el.innerHTML = `<div><span>Capital social</span><b>${eur(c)}</b></div><div><span>Libéré à la constitution</span><b>${eur(Math.round(c * (+S.liberation || 0)) / 100)}</b></div><div><span>${isSAS() ? 'Actions' : 'Parts'} de 1 €</span><b>${c.toLocaleString('fr-FR')}</b></div>`; }
function go(n) { S.step = n; S.max = Math.max(S.max, n); render(); $('.q').scrollIntoView({ block: 'start', behavior: 'smooth' }); }
const rerenderKeep = () => { const y = scrollY; render(); scrollTo(0, y); };

const SHELL = `<div class="top"><h1>Créer mon entreprise en France</h1>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn ghost" id="demo">Remplir avec un exemple</button><button type="button" class="btn ghost" id="reset">Recommencer</button></div></div>
  <div class="wz">
    <div class="card" style="padding:8px"><ol class="steps" id="steps"></ol></div>
    <div class="card q">
      <div style="display:flex;justify-content:space-between;font-size:14px;color:var(--mute)"><span id="stxt"></span><span id="spct"></span></div>
      <div class="bar"><i id="sbar"></i></div>
      <div id="qbody"></div>
      <div class="err" id="qerr" role="alert"></div>
      <div class="nav2"><button type="button" class="btn" id="prev">← Précédent</button><button type="button" class="btn pri" id="next">Suivant →</button></div>
    </div>
  </div>
<div class="ov" id="ov" hidden>
  <div class="mod" role="dialog" aria-modal="true" aria-labelledby="mtitle">
    <div class="mhead"><b id="mtitle"></b><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn" id="mprint">Enregistrer en PDF</button><button type="button" class="btn" id="mcopy">Copier le texte</button><button type="button" class="btn pri" id="mclose">Fermer</button></div></div>
    <div class="paper" id="mbody"></div>
  </div>
</div>`;

let curTxt = '', curDoc = null;
function openDoc(t, html) { curDoc = { t, html }; $('#mtitle').textContent = t; $('#mbody').innerHTML = html; curTxt = $('#mbody').innerText; $('#ov').hidden = false; $('#mclose').focus(); }

/** Exemple de la maquette : fondateur non-résident créant une SAS à Nice avec une associée.
 *  Les pièces ne sont pas simulées : il faut les déposer réellement. */
function demoState() { return Object.assign(blank(), { residence: 'ETR', nat: 'autre', nb: 'plusieurs', forme: 'SAS',
  soc: { denom: 'Atlas Conseil', sigle: '', activite: 'Conseil aux entreprises', objet: ACTS['Conseil aux entreprises'], duree: '99', banque: 'Banque' },
  siege: { type: 'domiciliation', adresse: '12 avenue Jean Médecin', cp: '06000', ville: 'Nice', occup: 'Propriétaire', hebNom: '' },
  dir: { civ: 'M.', prenom: 'Karim', nom: 'Benali', naiss: '1985-03-14', lieu: 'Oran (Algérie)', nat: 'algérienne', adresse: '24 rue Larbi Ben M’hidi, Alger', pays: 'Algérie', pere: 'Ahmed Benali', mere: 'Fatima Haddad', email: 'k.benali@exemple.com' },
  assoc: [{ prenom: 'Karim', nom: 'Benali', adresse: '24 rue Larbi Ben M’hidi, Alger, Algérie', apport: '6000', dir: true }, { prenom: 'Sofia', nom: 'Martin', adresse: '8 rue de France, 06000 Nice', apport: '4000' }],
  liberation: '50', fisc: { regime: 'IS', tva: 'réel simplifié', cloture: '31 décembre', premier: '2027-12-31' }, formule: 'n-uni', files: { trad: '__jw' }, step: 8, max: 8 }); }

function mergeFiles() { for (const [k, v] of Object.entries(SRV.files)) if (S.files[k] !== '__jw') S.files[k] = v.name; for (const k of Object.keys(S.files)) if (S.files[k] !== '__jw' && !SRV.files[k]) delete S.files[k]; }

/**
 * Monte le parcours dans `root`. Retourne { update, destroy }.
 * api : { save(state), upload(pieceId, file) -> Promise<{ok, name?, message?}>, viewFile(pieceId), viewJw(docId, download),
 *         payDeposit(state, promoCode) -> Promise<string|null> (message d'erreur), payBalance(), confirm(msg) -> boolean }
 */
export function mountCreation(root, api, initialState, server) {
  ROOT = root; API = api; S = sanitize(initialState); SRV = server; mergeFiles();
  if (paid()) { S.step = 12; S.max = 12; }
  root.innerHTML = SHELL;
  const onClick = async (e) => {
    const t = e.target;
    if (t.closest('#ov')) {
      if (t.id === 'mclose' || t.id === 'ov') $('#ov').hidden = true;
      else if (t.id === 'mprint' && curDoc) printDocs([curDoc]);
      else if (t.id === 'mcopy') { try { await navigator.clipboard.writeText(curTxt); t.textContent = 'Copié ✓'; } catch { t.textContent = 'Copie refusée'; } setTimeout(() => (t.textContent = 'Copier le texte'), 1800); }
      return;
    }
    if (t.id === 'next') { const r = STEPS[S.step].v(); if (r !== true) { $('#qerr').textContent = r; return; } go(S.step + 1); return; }
    if (t.id === 'prev') { if (S.step > 0) go(S.step - 1); return; }
    if (t.id === 'reset') { if (!api.confirm('Effacer toutes vos réponses et recommencer ? Les pièces déjà déposées restent dans votre dossier.')) return; S = blank(); mergeFiles(); render(); return; }
    if (t.id === 'demo') { if (!api.confirm('Remplacer vos réponses par le dossier d’exemple (SAS à Nice, fondateur non-résident) ? Les pièces restent à déposer.')) return; S = demoState(); mergeFiles(); render(); return; }
    const g = t.closest('[data-go]'); if (g && !g.disabled && t.closest('#steps')) { go(+g.dataset.go); return; }
    if (!t.closest('#qbody')) return;
    const o = t.closest('[data-o]'); if (o && !o.disabled) { set(o.dataset.o, o.dataset.v); if (o.dataset.o === 'nb') { S.forme = null; S.assoc = []; } if (o.dataset.o === 'residence') S.formule = null; if (o.dataset.o === 'residence' && o.dataset.v === 'ETR' && S.siege.type === 'domicile') S.siege.type = null; if (o.dataset.o === 'forme' && S.forme === 'EURL') S.fisc.regime = 'IR'; rerenderKeep(); return; }
    const d = t.closest('[data-del]'); if (d) { S.assoc.splice(+d.dataset.del, 1); render(); return; }
    if (t.id === 'addA') { S.assoc.push({ prenom: '', nom: '', adresse: '', apport: '500' }); render(); return; }
    const v = t.closest('[data-view]'); if (v) { const x = genDocs().find((z) => z.id === v.dataset.view); if (x) openDoc(x.t, x.html); return; }
    const pdf = t.closest('[data-pdf]'); if (pdf) { const x = genDocs().find((z) => z.id === pdf.dataset.pdf); if (x) printDocs([x]); return; }
    if (t.id === 'saveAll' || t.id === 'saveAll2') { printDocs(genDocs()); return; }
    if (t.id === 'resign') { S.sign = null; S.signAt = null; S.signHash = null; render(); return; }
    if (t.id === 'resign2') { S.hebSign = null; S.hebSignAt = null; render(); return; }
    if (t.id === 'pay' || t.id === 'pay2') { t.disabled = true; t.textContent = 'Redirection vers le paiement…'; const err = await (t.id === 'pay' ? api.payDeposit(S, (ROOT.querySelector('#promo')?.value || '').trim()) : api.payBalance()); if (err) { t.disabled = false; ERR = err; rerenderKeep(); } return; }
    const jw = t.closest('[data-jw]'); if (jw && !paid()) { const k = jw.dataset.jw; if (S.files[k] === '__jw') { delete S.files[k]; delete S.optSent[k]; if (SRV.files[k]) S.files[k] = SRV.files[k].name; } else { S.files[k] = '__jw'; if (OPTIONS[k]) S.optSent[k] = nowStr(); } rerenderKeep(); return; }
    const cv = t.closest('[data-cv]'); if (cv) { api.viewFile(cv.dataset.cv); return; }
    const jv = t.closest('[data-jv]'); if (jv) { api.viewJw(jv.dataset.jv, !!jv.dataset.p); return; }
  };
  const onInput = (e) => { const t = e.target; if (!t.closest('#qbody')) return;
    if (t.dataset.k) { set(t.dataset.k, t.value); if (t.dataset.k === 'siege.occup') { rerenderKeep(); return; } if (t.dataset.k === 'soc.activite' && ACTS[t.value] !== undefined) { S.soc.objet = ACTS[t.value]; const ta = ROOT.querySelector('#i-soc\\.objet'); if (ta) ta.value = S.soc.objet; } if (t.dataset.k === 'liberation') capSum(); if (!locked()) api.save(S); }
    if (t.dataset.a) { S.assoc[+t.dataset.a][t.dataset.f] = t.value; capSum(); if (!locked()) api.save(S); } };
  const onChange = async (e) => { const t = e.target; if (!t.closest('#qbody')) return; if (t.id === 'acc') { S.accept = t.checked; $('#qerr').textContent = ''; if (!locked()) api.save(S); return; }
    if (t.dataset.file && t.files[0]) { const fl = t.files[0], k = t.dataset.file;
      if (fl.type !== 'application/pdf') { $('#qerr').textContent = 'Seuls les fichiers PDF sont acceptés.'; t.value = ''; return; }
      if (fl.size > 10 * 1024 * 1024) { $('#qerr').textContent = 'Le fichier dépasse 10 Mo.'; t.value = ''; return; }
      UPLOADING = k; rerenderKeep();
      const res = await api.upload(k, fl);
      UPLOADING = null;
      if (res.ok) { SRV.files[k] = { name: res.name, path: res.path }; S.files[k] = res.name; } else ERR = 'Le dépôt a échoué : ' + (res.message || 'erreur inconnue') + '.';
      rerenderKeep(); } };
  const onKey = (e) => { if (e.key === 'Escape') { const ov = ROOT.querySelector('#ov'); if (ov) ov.hidden = true; } };
  root.addEventListener('click', onClick); root.addEventListener('input', onInput); root.addEventListener('change', onChange); addEventListener('keydown', onKey);
  render();
  return {
    /** Nouvelles infos serveur (retour de paiement, suivi admin…). */
    update(server2) { SRV = server2; mergeFiles(); if (paid() && S.step < 12) { S.step = 12; S.max = 12; } rerenderKeep(); },
    getState() { return S; },
    destroy() { root.removeEventListener('click', onClick); root.removeEventListener('input', onInput); root.removeEventListener('change', onChange); removeEventListener('keydown', onKey); root.innerHTML = ''; ROOT = null; },
  };
}

/* ---------- lecture seule (admin) ---------- */
/** Actes et liste des pièces d'un dossier, pour l'admin. */
export function dossierView(state, server) {
  const prevS = S, prevSRV = SRV; S = sanitize(state); SRV = server;
  try {
    const formule = (S.residence === 'ETR' ? FORM_NR : FORM_RES).find((f) => f.id === S.formule) || null;
    return {
      state: S,
      category: S.residence && S.nat ? CATS[cat()].label : '—',
      company: S.soc.denom, forme: S.forme, capital: S.forme ? capital() : 0, director: dirName(), siege: siegeAdr(),
      formule, docs: genDocs(), pieces: S.forme ? dossier(cat(), true) : [],
      hosted: heb(),
      price: S.formule ? priceBreakdown() : null,
    };
  } finally { S = prevS; SRV = prevSRV; }
}

/** Texte des étapes, pour les libellés de l'admin. */
export const STEP_TITLES = STEPS.map((s) => s.t);

/** Plan et prix payé (centimes : TTC pour les résidents, HT pour les non-résidents) d'une formule — doit rester aligné avec create-incorporation-checkout. */
export function formulePriceCents(state) { return priceBreakdown(sanitize(state)).total; }

/** Champs « à plat » lus par d'autres écrans (Mes entreprises, mandats, juristes). */
export function flatAnswers(state) {
  const s = sanitize(state);
  return { company: s.soc.denom, director: `${s.dir.prenom} ${s.dir.nom}`.trim(), address: [s.siege.adresse, [s.siege.cp, s.siege.ville].filter(Boolean).join(' ')].filter(Boolean).join(', '), activity: s.soc.activite, headCity: s.siege.ville };
}
