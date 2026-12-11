import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Upload, Download, RefreshCw, Loader2, Trash2 } from 'lucide-react';
import type { TFunction } from 'i18next';
import { supabase } from '../../lib/supabaseClient';
import { useClientAuth } from '../../shared/context/AuthContext';
import {
  LEGAL_FORMS_BY_COUNTRY,
  formFamiliesFor,
  isFormInConstruction,
  FRANCE_PLANS,
  FRANCE_TIER_DISPLAY,
  determineFrancePlan,
  franceResidentTierKey,
  ALGERIA_PACK,
  ALGERIA_OFFICIAL_SOURCES,
  getSteps,
  getWorkflow,
  legalFormDisplayName,
  resolveStepKind,
  translateCountryName,
  translateStepName,
  translateIncorporationText,
  translateDocName,
  translateDocDescription,
  translateLegalFormDescription,
  translateAlgeriaLaw,
  translateAlgeriaConditions,
  translateFranceQuestions,
  translateAlgeriaFiscal,
  translateMicroEligibilityNote,
  translateGuichetUniqueDisclaimer,
  validateUploadFile,
  sourceForDoc,
  ALLOWED_UPLOAD_MIME_TYPE,
  MANDATE_ROLE_KEYS,
  translateMandateRole,
  YES_NO_OPTION_KEYS,
  YES_NO_UNKNOWN_OPTION_KEYS,
  YES_NO_TBD_OPTION_KEYS,
  translateCommonOption,
  TAX_REGIME_KEYS,
  translateTaxRegime,
  VAT_REGIME_KEYS,
  translateVatRegime,
  CAPITAL_DEPOSIT_STATUS_KEYS,
  translateCapitalDepositStatus,
  type IncorporationCountry,
  type StepKind,
  type IncorporationDoc,
  splitPaymentCents,
  type PaymentPhase,
} from '../../shared/lib/companyIncorporation';
import { uploadIncorporationDoc, getIncorporationDocSignedUrl, type UploadedDocMeta } from '../../shared/lib/incorporationUpload';
import {
  callGenerateIncorporationDocuments,
  canGenerateDocuments,
  type GeneratedPack,
} from '../../shared/lib/incorporationDocuments';
import { callCreateIncorporationCheckout } from '../../shared/lib/incorporationCheckout';
// Left in place, unused — create-yousign-request/yousign-webhook are kept
// as a rollback path, same no-deletion pattern as everywhere else in this
// project. See signwellMandate.ts for the active provider.
import { callCreateYousignRequest } from '../../shared/lib/yousignMandate';
import { callCreateSignwellRequest } from '../../shared/lib/signwellMandate';
import { callDownloadMandateTranslationEnglish } from '../../shared/lib/mandateTranslation';
import { requestDeletion } from '../../shared/lib/deletionRequests';
import { residenceCategoryOf } from '../../shared/lib/requiredDocs';

// Yousign SDK loader — dead code, kept unused for the same rollback reason
// as the import above. Not wired into any effect below anymore.
const YOUSIGN_SDK_URL = 'https://cdn.yousign.tech/iframe-sdk-1.6.0.min.js';
const YOUSIGN_IFRAME_CONTAINER_ID = 'yousign-mandate-iframe';

const SIGNWELL_SDK_URL = 'https://static.signwell.com/assets/embedded.js';
const SIGNWELL_IFRAME_CONTAINER_ID = 'signwell-mandate-iframe';

declare global {
  interface Window {
    Yousign?: new (config: { signatureLink: string; iframeContainerId: string; isSandbox: boolean }) => {
      onSuccess: (cb: () => void) => void;
      onError: (cb: () => void) => void;
    };
    SignWellEmbed?: new (config: {
      url: string;
      containerId: string;
      events?: {
        completed?: (e: unknown) => void;
        closed?: (e: unknown) => void;
        error?: (e: unknown) => void;
      };
    }) => { open: () => void };
  }
}

function loadYousignSdk(): Promise<void> {
  if (window.Yousign) return Promise.resolve();
  const existing = document.querySelector(`script[src="${YOUSIGN_SDK_URL}"]`);
  if (existing) {
    return new Promise((resolve) => existing.addEventListener('load', () => resolve()));
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = YOUSIGN_SDK_URL;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load the Yousign signing widget.'));
    document.body.appendChild(script);
  });
}

function loadSignWellSdk(): Promise<void> {
  if (window.SignWellEmbed) return Promise.resolve();
  const existing = document.querySelector(`script[src="${SIGNWELL_SDK_URL}"]`);
  if (existing) {
    return new Promise((resolve) => existing.addEventListener('load', () => resolve()));
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SIGNWELL_SDK_URL;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load the SignWell signing widget.'));
    document.body.appendChild(script);
  });
}

type Answers = Record<string, string>;
type UploadedDocs = Record<string, UploadedDocMeta>;

interface IncorpRow {
  id: string;
  client_id: string;
  country: IncorporationCountry;
  legal_form: string | null;
  current_step_index: number;
  answers: Answers;
  uploaded_docs: UploadedDocs;
  plan: string | null;
  price_cents: number | null;
  payment_status: 'unpaid' | 'deposit_paid' | 'paid';
  status: 'in_progress' | 'submitted' | 'in_review' | 'delivered';
  mandate_signature_status: 'unsigned' | 'pending' | 'signed';
  mandate_signed_doc_path: string | null;
  deletion_requested_at: string | null;
}

// Client, 2026-12-04: company creation is France only — Algeria and Turkey
// are no longer offered. Only this list shrank: their legal forms,
// workflows, official-source text and the Algeria pack price all stay in
// companyIncorporation.ts, because incorporation_cases rows already created
// for those countries still have to render in the client, admin and lawyer
// views. Re-adding a country is adding its entry back here.
// France's "Associés" step. Canonical answer keys, French labels supplied
// by i18n — same key/label split used everywhere else in this file.
const PARTNER_COUNT_KEYS = ['seul', 'plusieurs'] as const;

// Which legal forms each answer leads to. The client's reference
// prototype narrows the form list this way so the client sees two cards
// instead of four; a dossier that already has a form keeps it (see
// formsForPartnerCount's caller).
// EI and Micro belong under 'seul': a sole trader is by definition on
// their own, and leaving them out hid every card in the "entreprise
// individuelle" family while still drawing its heading — an empty
// section offering nothing. They are absent from 'plusieurs' because
// a sole trader with co-founders is not a thing.
const FORMS_BY_PARTNER_COUNT: Record<string, string[]> = {
  seul: ['SASU', 'EURL', 'EI', 'Micro'],
  plusieurs: ['SAS', 'SARL'],
};

// France's "Suivi du dossier" timeline. Display-only: the stage is derived
// from what the dossier already records (mandate signed, deposit paid),
// not stored as its own field, so it can never disagree with them.
const TRACKING_STAGE_KEYS = ['submitted', 'signed', 'filed', 'registered'] as const;

// France narrows the legal-form cards to those matching the answer given
// on "Associés" — alone gets SASU/EURL/EI/Micro, several gets SAS/SARL.
// A dossier that already holds a form keeps showing it whatever the
// answer, so an in-progress case never loses its own form off the
// screen. Every other country shows its full list.
function visibleFormsFor(
  forms: string[],
  country: IncorporationCountry,
  partnerCount: string | undefined,
  legalForm: string | null,
): string[] {
  if (country !== 'France' || !partnerCount) return forms;
  const allowed = FORMS_BY_PARTNER_COUNT[partnerCount];
  if (!allowed) return forms;
  return forms.filter((form) => form === legalForm || allowed.includes(form));
}

// A saved step index is only meaningful against the step list it was
// saved under. Whenever that list changes shape — as France's did going
// from 16 steps to 13 — stored indexes from before the change can fall
// off the end. Everything that reads a stored index goes through here.
function clampStepIndex(
  index: number | null | undefined,
  country: IncorporationCountry,
  legalForm: string | null,
): number {
  const total = getSteps(country, legalForm).length;
  if (total === 0) return 0;
  if (!Number.isFinite(index as number)) return 0;
  return Math.min(Math.max(Math.trunc(index as number), 0), total - 1);
}

const COUNTRY_CARDS: { country: IncorporationCountry; flag: string }[] = [
  { country: 'France', flag: '🇫🇷' },
];

// Required/optional split — B3 says "use judgment, flag uncertain calls".
// Only fields genuinely necessary to identify the company/parties/capital
// are required; everything else (trade name, website, capital mode,
// qualification, etc.) is optional, same reasoning as the document
// wizard's own split (see feedback_wizard_validation_pattern memory).
function getStepErrors(
  kind: StepKind,
  answers: Answers,
  legalForm: string | null,
  country: IncorporationCountry,
  plan: string | null,
  paymentStatus: 'unpaid' | 'deposit_paid' | 'paid',
  mandateStatus: 'unsigned' | 'pending' | 'signed',
  t: TFunction,
  docs: IncorporationDoc[] = [],
  uploadedDocs: UploadedDocs = {},
): Record<string, string> {
  const required = t('wizard.errors.required');
  const e: Record<string, string> = {};
  switch (kind) {
    case 'project':
      if (!(answers['project'] || '').trim()) e['project'] = required;
      if (!(answers['activity'] || '').trim()) e['activity'] = required;
      break;
    // France only — standalone step, asked before 'legalForm'. France's
    // pricing tier is derived from residency (see determineFrancePlan) —
    // block progress until it's answered, same as any other required
    // early-step field.
    case 'residency':
      if (country === 'France' && !(answers['isResidentOfCreationCountry'] || '').trim()) e['residency'] = required;
      // Nationality is not cosmetic: with residency it picks which of the
      // four "Pieces obligatoires" categories applies, and so which
      // documents the client is asked for. An unanswered one would
      // silently fall back to the resident/EU list.
      if (country === 'France' && !(answers['founderNationality'] || '').trim()) e['founderNationality'] = required;
      break;
    // France only — drives which two forms the next step offers, so it
    // has to be answered before the client can move on.
    case 'partnerCount':
      if (!(answers['partnerCount'] || '').trim()) e['partnerCount'] = required;
      break;
    case 'legalForm':
      if (!legalForm) e['legalForm'] = required;
      break;
    case 'companyName':
      if (!(answers['company'] || '').trim()) e['company'] = required;
      // France asks for the seat on its own "Siège social" step now, so
      // the address is only required here for the countries whose
      // "Dénomination & siège" step still collects both.
      if (country !== 'France' && !(answers['address'] || '').trim()) e['address'] = required;
      if (country === 'France' && !(answers['purpose'] || '').trim()) e['purpose'] = required;
      break;
    case 'seatLocal':
      if (!(answers['address'] || '').trim()) e['address'] = required;
      break;
    case 'directors':
      if (!(answers['director'] || '').trim()) e['director'] = required;
      if (!(answers['role'] || '').trim()) e['role'] = required;
      // France generates documents, and every gendered word in them —
      // né/née, Président/Présidente, soussigné/soussignée — comes off
      // this one answer. Guessing it from the first name is not something
      // a filed document should rest on.
      if (country === 'France' && !(answers['civility'] || '').trim()) e['civility'] = required;
      // Both print in the attestation de filiation (art. A.123-51 C.
      // com.). Leaving them blank is what produced unfilable documents.
      if (country === 'France' && !(answers['directorFatherName'] || '').trim()) e['directorFatherName'] = required;
      if (country === 'France' && !(answers['directorMotherMaidenName'] || '').trim()) e['directorMotherMaidenName'] = required;
      break;
    case 'capital':
      if (!(answers['capital'] || '').trim()) e['capital'] = required;
      if (country === 'France') {
        if (!(answers['paidUpPercent'] || '').trim()) e['paidUpPercent'] = required;
        if (!(answers['depositaryBank'] || '').trim()) e['depositaryBank'] = required;
      }
      break;
    case 'taxActivity':
      // Both print in the "Exercice social" article; without them the
      // statuts come out with a blank where a date belongs.
      if (country === 'France') {
        if (!(answers['yearEnd'] || '').trim()) e['yearEnd'] = required;
        if (!(answers['firstYearEnd'] || '').trim()) e['firstYearEnd'] = required;
      }
      break;
    case 'beneficialOwners':
      if (!(answers['uboName'] || '').trim()) e['uboName'] = required;
      break;
    case 'domiciliation':
      if (!(answers['address'] || '').trim()) e['address'] = required;
      break;
    case 'identityActivity':
      if (!(answers['activity'] || '').trim()) e['activity'] = required;
      if (!(answers['director'] || '').trim()) e['director'] = required;
      if (!(answers['role'] || '').trim()) e['role'] = required;
      break;
    case 'documents': {
      // Only docs actually marked 'required' for this legal form block
      // progression — 'conditional' docs have no machine-readable trigger
      // condition in the data (status is the only structured field; the
      // rest is free-text description), so treating them as blocking would
      // mean guessing at a condition that was never modeled. Leaving them
      // non-blocking matches "don't change which documents are required/
      // conditional" — it's the enforcement that was missing, not the
      // classification.
      const missing = docs.some((doc, idx) => doc.status === 'required' && !uploadedDocs[String(idx)]?.path);
      if (missing) e['documents'] = t('incorporation.errors.documentsRequired');
      break;
    }
    case 'formule':
      if (country === 'France' && !plan) e['plan'] = required;
      break;
    case 'payment':
      // Turkey: pricing is deferred (no Stripe product yet) — the step
      // shows "pricing to be confirmed" instead of a real charge, so it
      // must never block progress to Finalisation.
      if (country !== 'Turquie' && paymentStatus === 'unpaid') e['payment'] = t('incorporation.errors.paymentRequired');
      break;
    case 'mandate':
      if (mandateStatus !== 'signed') e['mandate'] = t('incorporation.errors.mandateRequired');
      break;
    // France's merged generate-and-sign step. The mandate is still the
    // thing that has to be signed before JurisWoo can file anything, so
    // the same gate applies — it is just reached on this screen now
    // instead of on a step of its own.
    case 'generation':
      if (mandateStatus !== 'signed') e['mandate'] = t('incorporation.errors.mandateRequired');
      break;
    case 'turkeyCompanyName':
      if (!(answers['company'] || '').trim()) e['company'] = required;
      break;
    case 'turkeyCapital':
      if (!(answers['capital'] || '').trim()) e['capital'] = required;
      break;
    case 'turkeyPartnersOfficers':
      if (!(answers['director'] || '').trim()) e['director'] = required;
      break;
    default:
      break;
  }
  return e;
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  full = false,
  error,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  full?: boolean;
  error?: string | undefined;
  /** Short note under the label, for fields whose reason is not obvious. */
  hint?: string | undefined;
}) {
  return (
    <div className={`jw-field${full ? ' full' : ''}`}>
      <label className="jw-label">{label}</label>
      {hint ? <p className="jw-field-hint">{hint}</p> : null}
      <input
        className="jw-input"
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(ev) => onChange(ev.target.value)}
      />
      {error && <div className="jw-field-error">{error}</div>}
    </div>
  );
}

// Shared Mandant identity block (Mandat JurisWoo step's Section 1 source
// data) — rendered from both the 'directors' step (SAS/SARL/EURL/etc, one
// named director/associate signs) and the 'identityActivity' step (EI/
// Micro, the sole entrepreneur signs). Same answer keys either way so
// buildMandatePdf (create-yousign-request edge function) reads a single
// consistent shape regardless of legal form.
// ── Fields the generated statuts need ────────────────────────────────────
// Added 2026-12-10. Every one of these appears in the client's own statuts
// model and had no question behind it, so the generator was returning them
// in `missing` (see generate-incorporation-documents/statuts.ts). They are
// France-only: no other country's workflow generates documents.

/** Financial-year ends the statuts template knows how to phrase. */
const YEAR_END_OPTIONS = ['31 décembre', '31 mars', '30 juin', '30 septembre'] as const;

/** Paid-up fractions allowed at incorporation. SAS/SASU may pay up 50%, SARL/EURL 20%. */
const PAID_UP_OPTIONS = ['100', '50', '20'] as const;

interface AssociateAnswer {
  firstName: string;
  lastName: string;
  contribution: string;
  address: string;
  nationality: string;
  birthDate: string;
  birthPlace: string;
  isDirector: boolean;
}

const EMPTY_ASSOCIATE: AssociateAnswer = {
  firstName: '',
  lastName: '',
  contribution: '',
  address: '',
  nationality: '',
  birthDate: '',
  birthPlace: '',
  isDirector: false,
};

/**
 * Associates are stored as JSON under a single answer key, because
 * `answers` is a flat Record<string, string> everywhere else — in the DB
 * row, in the edge functions and in the admin/lawyer views. Giving each
 * founder its own key would mean teaching all of those about a variable
 * number of columns.
 */
function parseAssociates(raw: string | undefined): AssociateAnswer[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((entry) => ({ ...EMPTY_ASSOCIATE, ...(entry as Partial<AssociateAnswer>) }));
  } catch {
    // A hand-edited or truncated value must not take the wizard down; the
    // founder list is re-enterable and the validator will ask for it.
    return [];
  }
}

function AssociatesField({
  answers,
  setAnswer,
  t,
  singleAssociate,
}: {
  answers: Answers;
  setAnswer: (key: string, value: string) => void;
  t: TFunction;
  singleAssociate: boolean;
}) {
  const rows = parseAssociates(answers['associates']);
  const list = rows.length ? rows : [{ ...EMPTY_ASSOCIATE, isDirector: true }];
  const write = (next: AssociateAnswer[]) => setAnswer('associates', JSON.stringify(next));
  const update = (index: number, patch: Partial<AssociateAnswer>) =>
    write(list.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  const total = list.reduce((sum, row) => sum + (Number(row.contribution) || 0), 0);
  const capital = Number(answers['capital']) || 0;
  const mismatch = capital > 0 && total > 0 && total !== capital;

  return (
    <div className="jw-field full">
      <label className="jw-label">{t('incorporation.fields.associates')}</label>
      <p className="jw-note">{t('incorporation.notes.associates')}</p>
      {list.map((row, index) => (
        <div className="jw-associate-row" key={index}>
          <div className="jw-form-grid">
            <Field label={t('incorporation.fields.associateFirstName')} value={row.firstName} onChange={(v) => update(index, { firstName: v })} />
            <Field label={t('incorporation.fields.associateLastName')} value={row.lastName} onChange={(v) => update(index, { lastName: v })} />
            <Field label={t('incorporation.fields.associateContribution')} type="number" value={row.contribution} onChange={(v) => update(index, { contribution: v })} />
            <Field label={t('incorporation.fields.associateNationality')} value={row.nationality} onChange={(v) => update(index, { nationality: v })} />
            <Field label={t('incorporation.fields.associateBirthDate')} type="date" value={row.birthDate} onChange={(v) => update(index, { birthDate: v })} />
            <Field label={t('incorporation.fields.associateBirthPlace')} value={row.birthPlace} onChange={(v) => update(index, { birthPlace: v })} />
            <Field label={t('incorporation.fields.associateAddress')} full value={row.address} onChange={(v) => update(index, { address: v })} />
          </div>
          <div className="jw-associate-row__foot">
            <label className="jw-checkbox">
              <input
                type="checkbox"
                checked={row.isDirector}
                onChange={(e) =>
                  write(list.map((r, i) => ({ ...r, isDirector: i === index ? e.target.checked : false })))
                }
              />
              <span>{t('incorporation.fields.associateIsDirector')}</span>
            </label>
            {list.length > 1 && (
              <button type="button" className="jw-link-btn" onClick={() => write(list.filter((_, i) => i !== index))}>
                {t('incorporation.actions.removeAssociate')}
              </button>
            )}
          </div>
        </div>
      ))}
      {!singleAssociate && (
        <button type="button" className="jw-btn jw-btn-ghost jw-btn-sm" onClick={() => write([...list, { ...EMPTY_ASSOCIATE }])}>
          {t('incorporation.actions.addAssociate')}
        </button>
      )}
      {mismatch && (
        <div className="jw-field-error">
          {t('incorporation.errors.associatesTotal', { total, capital })}
        </div>
      )}
    </div>
  );
}

function MandatePersonFields({
  answers,
  setAnswer,
  errors,
  t,
}: {
  answers: Answers;
  setAnswer: (key: string, value: string) => void;
  errors: Record<string, string>;
  t: TFunction;
}) {
  const role = answers['role'] || '';
  return (
    <>
      <div className="jw-field">
        <label className="jw-label">{t('incorporation.fields.civility')}</label>
        <select className="jw-select" value={answers['civility'] || ''} onChange={(e) => setAnswer('civility', e.target.value)}>
          <option value="">{t('wizard.select')}</option>
          <option value="M">{t('incorporation.civility.m')}</option>
          <option value="Mme">{t('incorporation.civility.mme')}</option>
        </select>
        {errors['civility'] && <div className="jw-field-error">{errors['civility']}</div>}
      </div>
      <Field label={t('incorporation.fields.directorName')} full value={answers['director'] || ''} onChange={(v) => setAnswer('director', v)} error={errors['director']} />
      <div className="jw-field">
        <label className="jw-label">{t('incorporation.fields.role')}</label>
        <select className="jw-select" value={role} onChange={(e) => setAnswer('role', e.target.value)}>
          <option value="">{t('wizard.select')}</option>
          {MANDATE_ROLE_KEYS.map((key) => (
            <option key={key} value={key}>{translateMandateRole(key, t)}</option>
          ))}
        </select>
        {errors['role'] && <div className="jw-field-error">{errors['role']}</div>}
      </div>
      {role === 'other' && (
        <Field label={t('incorporation.fields.roleOther')} value={answers['roleOther'] || ''} onChange={(v) => setAnswer('roleOther', v)} />
      )}
      <Field label={t('incorporation.fields.birthDate')} type="date" value={answers['birthDate'] || ''} onChange={(v) => setAnswer('birthDate', v)} />
      <Field label={t('incorporation.fields.birthPlace')} value={answers['birthPlace'] || ''} onChange={(v) => setAnswer('birthPlace', v)} />
      <Field label={t('incorporation.fields.nationality')} value={answers['nationality'] || ''} onChange={(v) => setAnswer('nationality', v)} />
      <Field label={t('incorporation.fields.directorAddress')} full value={answers['directorAddress'] || ''} onChange={(v) => setAnswer('directorAddress', v)} />
    </>
  );
}

// Yes/No(/Unknown/TBD) select — Turkey's Résidence & nationalité,
// Investissement étranger and Mandat/procuration steps each ask one of
// these three-ish-state questions. Same canonical-key/translated-label
// pattern as the role select above (translateCommonOption).
function CommonOptionSelect({
  label,
  value,
  onChange,
  options,
  t,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: readonly string[];
  t: TFunction;
}) {
  return (
    <div className="jw-field">
      <label className="jw-label">{label}</label>
      <select className="jw-select" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t('wizard.select')}</option>
        {options.map((key) => (
          <option key={key} value={key}>{translateCommonOption(key, t)}</option>
        ))}
      </select>
    </div>
  );
}

// Pick-one cards, the shape the client's espace-client model uses for its
// simple questions (residence, nationality, seat type, tax regime) instead
// of a dropdown: each option carries a short explanation, so the client
// chooses without having to know what the words mean. One option per card,
// rendered as real radios so keyboard and screen-reader users get the
// grouping for free.
function ChoiceCards({
  name,
  label,
  hint,
  value,
  onChange,
  options,
  error,
}: {
  name: string;
  label: string;
  hint?: string | undefined;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; title: string; desc?: string | undefined }[];
  error?: string | undefined;
}) {
  return (
    <div className="jw-field jw-field--full">
      <span className="jw-label">{label}</span>
      {hint ? <p className="jw-subcopy">{hint}</p> : null}
      <div className="jw-choices" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <label
            key={o.value}
            className={`jw-choice${value === o.value ? ' on' : ''}`}
          >
            <input
              type="radio"
              name={name}
              className="jw-choice__input"
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            <span className="jw-choice__body">
              <span className="jw-choice__title">{o.title}</span>
              {o.desc ? <span className="jw-choice__desc">{o.desc}</span> : null}
            </span>
          </label>
        ))}
      </div>
      {error ? <div className="jw-field-error">{error}</div> : null}
    </div>
  );
}

export function CompanyIncorporationWizard() {
  const { t } = useTranslation();
  const { user } = useClientAuth();

  const [loading, setLoading] = useState(true);
  const [requestId, setRequestId] = useState<string | null>(null);
  const [country, setCountry] = useState<IncorporationCountry>('France');
  const [legalForm, setLegalForm] = useState<string | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const [uploadedDocs, setUploadedDocs] = useState<UploadedDocs>({});
  const [plan, setPlan] = useState<string | null>(null);
  const [priceCents, setPriceCents] = useState<number | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<'unpaid' | 'deposit_paid' | 'paid'>('unpaid');
  const [status, setStatus] = useState<IncorpRow['status']>('in_progress');
  const [stepErrors, setStepErrors] = useState<Record<string, string>>({});
  const [checkoutPending, setCheckoutPending] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [uploadingIndex, setUploadingIndex] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState('');
  const pendingUploadIndex = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [mandateStatus, setMandateStatus] = useState<IncorpRow['mandate_signature_status']>('unsigned');
  const [mandateSignedPath, setMandateSignedPath] = useState<string | null>(null);
  const [signatureLink, setSignatureLink] = useState<string | null>(null);
  const [signaturePending, setSignaturePending] = useState(false);
  const [englishDownloadPending, setEnglishDownloadPending] = useState(false);
  const [signatureConfirming, setSignatureConfirming] = useState(false);
  const [signwellSdkLoadError, setSignwellSdkLoadError] = useState(false);
  // Bumped on retry to force the SDK-load effect to run again — loadSignWellSdk
  // itself is cached (see its own module), so a retry is cheap.
  const [signwellSdkRetryToken, setSignwellSdkRetryToken] = useState(0);
  const [deletionRequestedAt, setDeletionRequestedAt] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  // Generated document pack (France, SAS/SASU/SARL/EURL). Held in state
  // rather than persisted: it is cheap to rebuild, and rebuilding is the
  // right thing to do anyway once the client corrects an answer.
  const [generatedPack, setGeneratedPack] = useState<GeneratedPack | null>(null);
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void supabase
      .from('company_incorporation_requests')
      .select('*')
      .eq('client_id', user.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        // Only auto-resume a genuinely still-in-progress draft. A most-recent
        // request that's already submitted/in_review/delivered is a
        // finished case, not something to silently reload into an editable
        // wizard (that previously made this component wrongly show
        // "Download" for the Mandate step on what the client thought was a
        // brand-new case) — treat it exactly like having no prior requests
        // at all and start fresh instead.
        // Resume a draft, and also any dossier that has been paid for.
        // The guard used to be status === 'in_progress' alone, which was
        // right about not reloading a finished case into an EDITABLE
        // wizard but wrong about what happens next: payment sets status
        // to 'submitted', and the return trip from Stripe is a full page
        // load, so the paid dossier was never read back and the client
        // landed on a blank step 1 of a dossier they had just paid for.
        // A paid row renders the read-only summary screen below, never
        // the editable wizard, so loading it is safe — and now necessary,
        // since the closing instalment is paid from that screen.
        const resumable =
          data &&
          ((data as IncorpRow).status === 'in_progress' ||
            (data as IncorpRow).payment_status !== 'unpaid');
        if (resumable) {
          const row = data as IncorpRow;
          setRequestId(row.id);
          setCountry(row.country);
          setLegalForm(row.legal_form);
          // Clamped, not trusted. France went from 16 steps to 13, so a
          // dossier saved before that carries an index that can point
          // past the end of the list it now belongs to. Restoring it raw
          // left the client on a step that resolved to nothing, with a
          // progress bar reading "16 of 13" — which reads as "my dossier
          // is broken", or worse, as "nothing changed".
          // Clamping into range is enough on its own: moving forward
          // re-validates every step in between (see the loop in goTo)
          // and drops the client back on the first one still missing an
          // answer, so a resumed dossier can't skip a question the new
          // flow asks but the old one didn't.
          setStepIndex(clampStepIndex(row.current_step_index, row.country, row.legal_form));
          setAnswers(row.answers || {});
          setUploadedDocs(row.uploaded_docs || {});
          setPlan(row.plan);
          setPriceCents(row.price_cents);
          setPaymentStatus(row.payment_status);
          setStatus(row.status);
          setMandateStatus(row.mandate_signature_status);
          setMandateSignedPath(row.mandate_signed_doc_path);
          setDeletionRequestedAt(row.deletion_requested_at);
        }
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  // Mirrors the mockup's own currentWorkflow() fallback
  // (`D.form || (country==="France"?"SASU":"EURL")`) — the step LIST needs
  // a workflow to read from even before the client has picked a legal
  // form (steps 0-1, Projet/Forme juridique, are identically named and
  // positioned across every form in a country), while `legalForm` itself
  // stays genuinely null until chosen, so the picker/required-check below
  // still correctly treat it as unset. Turkey has no 'EURL' form, so it
  // needs its own fallback (its first LEGAL_FORMS_BY_COUNTRY entry).
  const effectiveLegalForm = legalForm || (country === 'France' ? 'SASU' : country === 'Turquie' ? 'LtdSti' : 'EURL');
  const steps = getSteps(country, effectiveLegalForm);
  const workflow = getWorkflow(country, effectiveLegalForm);
  const lastStep = Math.max(steps.length - 1, 0);
  const currentStepName = steps[stepIndex] ?? steps[0] ?? '';
  const currentKind = resolveStepKind(currentStepName, country);
  const stepTitle = translateStepName(currentStepName, t);
  // 'turkeyGenericStep' is now only "Formalités" (2026-09-12: "Vérification
  // du dossier" got its own real review screen, see 'turkeyReview' below) —
  // kept as its own prefixed answer key for consistency with that step's
  // existing persisted data.
  const genericStepKeyPrefix = 'formalities';

  // Creates the DB row on first save if it doesn't exist yet (mirrors the
  // document wizard's "explore freely, insert on first real action"
  // pattern) — needed before file uploads can target a request id.
  async function ensureRequestId(): Promise<string | null> {
    if (requestId || !user) return requestId;
    const { data, error } = await supabase
      .from('company_incorporation_requests')
      .insert({ client_id: user.id, country, legal_form: legalForm, current_step_index: stepIndex, answers })
      .select('id')
      .single();
    if (error || !data) return null;
    setRequestId(data.id);
    return data.id;
  }

  async function persist(patch: Partial<IncorpRow>) {
    const id = await ensureRequestId();
    if (!id) return;
    await supabase
      .from('company_incorporation_requests')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', id);
  }

  /**
   * Same write as `persist`, but reports whether it landed. Document
   * generation reads the stored row, so it has to know the row is current
   * before it builds anything — unlike the autosave, where a failed write
   * just means trying again on the next change.
   */
  async function persistAnswersNow(): Promise<boolean> {
    const id = await ensureRequestId();
    if (!id) return false;
    const { error } = await supabase
      .from('company_incorporation_requests')
      .update({
        answers,
        legal_form: legalForm,
        current_step_index: stepIndex,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);
    return !error;
  }

  /** The sample dossier from the client's model: a non-resident Algerian
   *  founder creating a SAS in Nice with a second associate. Kept as the
   *  model has it so the walk-through he demos matches ours step for
   *  step — including the pieces it triggers (passport, foreign address
   *  proof, sworn translations). Values use this wizard's own option keys,
   *  not the model's, so every select lands on a real choice. */
  function exampleAnswers(): Answers {
    return {
      isResidentOfCreationCountry: 'no',
      founderNationality: 'autre',
      founderResidenceCountry: 'Algérie',
      foreignAddress: '24 rue Larbi Ben M’hidi, Alger',
      partnerCount: 'plusieurs',
      company: 'Atlas Conseil',
      activity: 'Conseil aux entreprises',
      purpose: 'Conseil aux entreprises',
      durationYears: '99',
      depositaryBank: 'Banque Exemple, agence Nice Masséna',
      domiciliation: 'domiciliation',
      address: '12 avenue Jean Médecin',
      zip: '06000',
      headCity: 'Nice',
      civility: 'M',
      director: 'Karim Benali',
      role: 'president',
      birthDate: '1985-03-14',
      birthPlace: 'Oran (Algérie)',
      nationality: 'algérienne',
      directorAddress: '24 rue Larbi Ben M’hidi, Alger',
      directorFatherName: 'Ahmed Benali',
      directorMotherMaidenName: 'Fatima Haddad',
      capital: '10000',
      paidUpPercent: '50',
      taxRegime: 'is',
      vatRegime: 'simplified_real',
      yearEnd: '31 décembre',
      firstYearEnd: '2027-12-31',
      associates: JSON.stringify([
        {
          firstName: 'Karim', lastName: 'Benali', contribution: '6000',
          address: '24 rue Larbi Ben M’hidi, Alger, Algérie',
          nationality: 'algérienne', birthDate: '1985-03-14',
          birthPlace: 'Oran (Algérie)', isDirector: true,
        },
        {
          firstName: 'Sofia', lastName: 'Martin', contribution: '4000',
          address: '8 rue de France, 06000 Nice',
          nationality: 'française', birthDate: '1990-06-02',
          birthPlace: 'Nice', isDirector: false,
        },
      ]),
    };
  }

  /** True once the client has typed anything worth protecting. */
  function hasAnswers() {
    return Object.values(answers).some((v) => (v ?? '').trim() !== '');
  }

  function handleFillExample() {
    if (hasAnswers() && !window.confirm(t('incorporation.actions.fillExampleConfirm'))) return;
    setAnswers(exampleAnswers());
    setLegalForm('SAS');
    setStepErrors({});
  }

  function handleRestart() {
    if (hasAnswers() && !window.confirm(t('incorporation.actions.restartConfirm'))) return;
    setAnswers({});
    setLegalForm(null);
    setStepIndex(0);
    setStepErrors({});
  }

  function setAnswer(key: string, value: string) {
    setAnswers((a) => ({ ...a, [key]: value }));
    setStepErrors((errs) => {
      if (!(key in errs)) return errs;
      const next = { ...errs };
      delete next[key];
      return next;
    });
  }

  // B7: switching country resets step index, legal form, plan, and clears
  // collected answers — answers gathered under one country's step sequence
  // don't map onto the other country's different sequence anyway (see the
  // phase report for the full reasoning). In practice this can only ever
  // run while the request is still unpaid — RLS itself blocks any client
  // update once payment_status flips to 'paid', so there's no real path
  // where a "reset payment status" case is reachable here.
  function handleCountryChange(next: IncorporationCountry) {
    setCountry(next);
    setLegalForm(null);
    setPlan(null);
    setAnswers({});
    setUploadedDocs({});
    setStepIndex(0);
    setStepErrors({});
    void persist({ country: next, legal_form: null, plan: null, answers: {}, uploaded_docs: {}, current_step_index: 0 });
  }

  function handleChooseForm(form: string) {
    setLegalForm(form);
    void persist({ legal_form: form, country });
  }

  // France's tier is fully determined by residency + legal form (+ the
  // Complex-dossier override) — see determineFrancePlan — so there's no
  // user click to persist it from; keep `plan` in sync with those answers
  // as soon as they change instead. Algeria/Turkey are untouched (their
  // own plan/no-plan paths don't call this).
  useEffect(() => {
    if (country !== 'France') return;
    const isResident = (answers['isResidentOfCreationCountry'] as 'yes' | 'no' | '' | undefined) || '';
    const isRegulated = (answers['isRegulatedSector'] as 'yes' | 'no' | 'unknown' | '' | undefined) || '';
    const derived = determineFrancePlan(isResident, legalForm, isRegulated);
    if (derived !== plan) {
      setPlan(derived);
      void persist({ plan: derived, country, legal_form: legalForm });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [country, legalForm, answers['isResidentOfCreationCountry'], answers['isRegulatedSector']]);

  const attemptNavigateTo = (target: number) => {
    if (target <= stepIndex) {
      setStepErrors({});
      setStepIndex(target);
      void persist({ current_step_index: target, answers, country, legal_form: legalForm });
      return;
    }
    for (let s = stepIndex; s < target; s++) {
      const kindAtS = resolveStepKind(steps[s] ?? '', country);
      const errs = getStepErrors(kindAtS, answers, legalForm, country, plan, paymentStatus, mandateStatus, t, workflow?.docs ?? [], uploadedDocs);
      if (Object.keys(errs).length > 0) {
        setStepErrors(errs);
        setStepIndex(s);
        void persist({ current_step_index: s, answers, country, legal_form: legalForm });
        return;
      }
    }
    setStepErrors({});
    setStepIndex(target);
    void persist({ current_step_index: target, answers, country, legal_form: legalForm });
  };

  function triggerUpload(idx: number) {
    setUploadError('');
    pendingUploadIndex.current = idx;
    fileInputRef.current?.click();
  }

  async function handleFileChange(ev: React.ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0];
    const idx = pendingUploadIndex.current;
    ev.target.value = '';
    if (!file || idx === null) return;
    // Real Guichet Unique constraint: PDF only, 10MB max — rejected before
    // ever touching the network/storage, with a clear reason shown inline.
    const validationError = validateUploadFile(file, t);
    if (validationError) {
      setUploadError(validationError);
      pendingUploadIndex.current = null;
      return;
    }
    const id = await ensureRequestId();
    if (!id) return;
    setUploadingIndex(idx);
    const result = await uploadIncorporationDoc(id, idx, file);
    if (result.ok) {
      const next = { ...uploadedDocs, [String(idx)]: result.meta };
      setUploadedDocs(next);
      // Same immediate-clear UX as text fields (setAnswer) — a successful
      // upload can resolve the "documents required" block right away
      // rather than waiting for the next Next-button attempt to recompute it.
      setStepErrors((errs) => {
        if (!('documents' in errs)) return errs;
        const rest = { ...errs };
        delete rest['documents'];
        return rest;
      });
      await supabase
        .from('company_incorporation_requests')
        .update({ uploaded_docs: next, updated_at: new Date().toISOString() })
        .eq('id', id);
    } else {
      setUploadError(result.message);
    }
    setUploadingIndex(null);
    pendingUploadIndex.current = null;
  }

  async function handlePay(phase: PaymentPhase = 'deposit') {
    const id = await ensureRequestId();
    if (!id) return;
    setCheckoutPending(true);
    setCheckoutError('');
    const result = await callCreateIncorporationCheckout(id, phase);
    if (!result.ok) {
      setCheckoutPending(false);
      setCheckoutError(result.message);
      return;
    }
    window.location.href = result.url;
  }

  async function downloadDoc(path: string) {
    const url = await getIncorporationDocSignedUrl(path);
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
  }

  // Builds the statuts and the rest of the pack from the answers already
  // in the dossier. Saving first, because the edge function reads the
  // stored row rather than anything posted from here — generating from a
  // row that is one edit behind would hand the client a document that
  // does not match what they just typed.
  async function handleGenerateDocuments() {
    const id = await ensureRequestId();
    if (!id) return;
    setGenerating(true);
    setGenerateError('');
    const saved = await persistAnswersNow();
    if (!saved) {
      setGenerating(false);
      setGenerateError(t('incorporation.errors.generateSaveFailed'));
      return;
    }
    // Filiation travels in the request body, not in `answers` — the edge
    // function reads it from there (see generate-incorporation-documents/
    // index.ts). Without this the attestation renders "______________"
    // where both parents' names belong.
    const result = await callGenerateIncorporationDocuments(id, {
      filiation: {
        fatherName: answers['directorFatherName'] || '',
        motherMaidenName: answers['directorMotherMaidenName'] || '',
      },
    });
    setGenerating(false);
    if (!result.ok) {
      setGenerateError(result.message);
      return;
    }
    setGeneratedPack(result.pack);
    if (result.pack.missing.length === 0) {
      toast.success(t('incorporation.notes.generateDone', { count: result.pack.documents.length }));
    }
  }

  // English informational translation of the (already French-signed)
  // Mandate — generated on demand, never stored, never a second signable
  // document. See mandate-translation edge function for why.
  async function downloadMandateEnglishTranslation() {
    if (!requestId) return;
    setEnglishDownloadPending(true);
    const result = await callDownloadMandateTranslationEnglish(requestId);
    setEnglishDownloadPending(false);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    const url = URL.createObjectURL(result.blob);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  async function handleStartSigning() {
    const id = await ensureRequestId();
    if (!id) return;
    setSignaturePending(true);
    const result = await callCreateSignwellRequest(id);
    setSignaturePending(false);
    if (!result.ok) {
      // Fix round 4 (kept for SignWell too): the edge function itself only
      // ever returns a clean, human-readable message (never raw provider
      // JSON) — shown as a toast rather than a persistent inline error,
      // per the same pattern used everywhere else a transient action fails.
      toast.error(result.message);
      return;
    }
    setMandateStatus('pending');
    setSignatureLink(result.signingUrl);
  }

  // Fix round 4: dev-only escape hatch so steps 10-13 can be tested
  // without a real Yousign signing session. import.meta.env.DEV is Vite's
  // own build-time flag — statically false (and dead-code-eliminated) in
  // any production build, unlike a runtime env var that could be
  // misconfigured — so this can never render for a real client.
  async function handleDevBypassSignature() {
    const id = await ensureRequestId();
    if (!id) return;
    setSignaturePending(true);
    const { error } = await supabase
      .from('company_incorporation_requests')
      .update({
        mandate_signature_status: 'signed',
        mandate_signed_via: 'dev_bypass',
        mandate_signed_doc_path: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);
    setSignaturePending(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setMandateStatus('signed');
    setMandateSignedPath(null);
    setSignatureLink(null);
    setSignatureConfirming(false);
  }

  // Once the client finishes signing in the embedded iframe, the actual
  // "signed" flip happens asynchronously via the signwell-webhook edge
  // function (it downloads + stores the signed PDF, then updates the row)
  // — so the completed callback here just starts polling this row until
  // that lands, rather than assuming completion is immediate. Same
  // polling contract as the old Yousign flow.
  useEffect(() => {
    if (!signatureLink) return;
    let cancelled = false;
    setSignwellSdkLoadError(false);
    loadSignWellSdk()
      .then(() => {
        if (cancelled || !window.SignWellEmbed) return;
        const widget = new window.SignWellEmbed({
          url: signatureLink,
          containerId: SIGNWELL_IFRAME_CONTAINER_ID,
          events: {
            completed: () => {
              if (cancelled) return;
              setSignatureConfirming(true);
            },
          },
        });
        widget.open();
        // The SDK's <iframe> ships with no width/height, so it falls back to
        // the HTML default replaced-element size (300x150) — style it to
        // fill the reserved container instead.
        const iframe = document.querySelector<HTMLIFrameElement>(`#${SIGNWELL_IFRAME_CONTAINER_ID} iframe`);
        if (iframe) {
          iframe.style.width = '100%';
          iframe.style.height = '650px';
          iframe.style.border = 'none';
        }
      })
      .catch(() => {
        if (cancelled) return;
        setSignwellSdkLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [signatureLink, signwellSdkRetryToken]);

  useEffect(() => {
    if (!signatureConfirming || !requestId) return;
    let cancelled = false;
    let attempts = 0;
    const interval = setInterval(async () => {
      attempts += 1;
      const { data } = await supabase
        .from('company_incorporation_requests')
        .select('mandate_signature_status, mandate_signed_doc_path')
        .eq('id', requestId)
        .maybeSingle();
      if (cancelled) return;
      if (data?.mandate_signature_status === 'signed') {
        setMandateStatus('signed');
        setMandateSignedPath(data.mandate_signed_doc_path);
        setSignatureConfirming(false);
        setSignatureLink(null);
        clearInterval(interval);
      } else if (attempts >= 30) {
        // ~90s without the webhook landing — stop polling, let the client
        // retry manually rather than spin forever.
        setSignatureConfirming(false);
        toast.error(t('incorporation.mandate.confirmTimeout'));
        clearInterval(interval);
      }
    }, 3000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [signatureConfirming, requestId, t]);

  function startNew() {
    setRequestId(null);
    setCountry('France');
    setLegalForm(null);
    setStepIndex(0);
    setAnswers({});
    setUploadedDocs({});
    setPlan(null);
    setPriceCents(null);
    setPaymentStatus('unpaid');
    setStatus('in_progress');
    setStepErrors({});
    setCheckoutError('');
    setDeletionRequestedAt(null);
  }

  // Unpaid case, no real work yet — matches document_requests' own
  // pending_payment exception exactly: direct delete, no admin approval
  // needed. RLS (incorp_client_delete_own_unpaid) enforces the same
  // "unpaid only" boundary server-side regardless of what this UI shows.
  async function handleDeleteUnpaid() {
    if (!requestId) return;
    setDeleting(true);
    setDeleteError('');
    const { error } = await supabase.from('company_incorporation_requests').delete().eq('id', requestId);
    setDeleting(false);
    if (error) {
      setDeleteError(error.message);
      return;
    }
    setConfirmDeleteOpen(false);
    startNew();
  }

  // Paid/in-progress case — no direct delete; request it and wait for
  // admin approval, same mechanism as documents past pending_payment.
  async function handleRequestDeletion() {
    if (!requestId) return;
    setDeleting(true);
    setDeleteError('');
    const result = await requestDeletion('incorporation', requestId);
    setDeleting(false);
    if (!result.ok) {
      setDeleteError(result.message);
      return;
    }
    setConfirmDeleteOpen(false);
    setDeletionRequestedAt(new Date().toISOString());
  }

  if (loading) return null;

  // Derived, never stored: the furthest stage the dossier has actually
  // reached. Paying the deposit is what sends it to the greffe, and
  // signing is what makes that possible — so those two facts are the
  // whole timeline. "registered" is only true once the Kbis comes back,
  // which nothing in the client app can assert, so that last stage stays
  // ahead of the client until the back office records it.
  // Computed before the paid-state early return below so both the
  // editable flow and the read-only confirmation can show the same
  // timeline from the same source.
  // The dossier's full price: the stored price_cents once something has
  // been paid, otherwise the tier's list price. Instalments are derived
  // from it in one place so the payment step and the balance screen can
  // never quote different halves.
  const totalCents: number | null =
    priceCents ??
    (country === 'Algérie'
      ? ALGERIA_PACK.priceCents
      : plan
        ? (FRANCE_PLANS[plan as keyof typeof FRANCE_PLANS]?.priceCents ?? null)
        : null);
  const instalments = splitPaymentCents(totalCents ?? 0);
  const formatEuros = (cents: number) => `${(cents / 100).toFixed(2)} €`;

  const trackingStage: number =
    paymentStatus !== 'unpaid' ? 2 : mandateStatus === 'signed' ? 1 : 0;

  // Once paid, RLS blocks any further client update to this row — show a
  // compact read-only confirmation instead of the editable multi-step UI
  // (which would silently fail to save anyway). File uploads must happen
  // during the Documents step, always earlier in every workflow than
  // Formule/Paiement (see AUDIT_12 §2.1), so this isn't a real gap.
  if (paymentStatus === 'deposit_paid' || paymentStatus === 'paid') {
    const priceLabel = priceCents !== null ? `${(priceCents / 100).toFixed(2)} €` : '—';
    return (
      <div className="clt-wizard-wrap">
        <div className="jw-wizard-card">
          <div className="jw-submitted">
            <div className="jw-submitted-icon" aria-hidden="true">✓</div>
            <h4 className="jw-h4">{t('incorporation.finalization.title')}</h4>
            <p className="jw-subcopy">{t('incorporation.finalization.statusPaid')}</p>
            <div className="jw-summary" style={{ marginTop: 18 }}>
              <div className="jw-summary-row">
                <span>{t('incorporation.payment.form')}</span>
                <div>{legalFormDisplayName(legalForm)}</div>
              </div>
              <div className="jw-summary-row">
                <span>{t('incorporation.payment.country')}</span>
                <div>{translateCountryName(country, t)}</div>
              </div>
              <div className="jw-summary-row">
                <span>{t('incorporation.payment.amount')}</span>
                <div>{priceLabel}</div>
              </div>
              <div className="jw-summary-row">
                <span>{t('incorporation.finalization.status')}</span>
                <div>
                  {paymentStatus === 'deposit_paid'
                    ? t('incorporation.finalization.statusDepositPaid')
                    : t(`incorporation.status.${status}`)}
                </div>
              </div>
            </div>

            {/* The closing instalment. It is only offered once the dossier
                is delivered — the edge function enforces the same rule, so
                this is the prompt, not the permission. Before delivery the
                client is told what is still owed rather than shown a
                button that would be refused. */}
            {paymentStatus === 'deposit_paid' && totalCents !== null && (
              <div className="jw-notice" style={{ marginTop: 18, textAlign: 'left' }}>
                {status === 'delivered' ? (
                  <>
                    <b>{t('incorporation.finalization.balanceDue', { amount: formatEuros(instalments.balanceCents) })}</b>
                    {checkoutError && <div className="jw-auth-error" style={{ marginTop: 10 }}>{checkoutError}</div>}
                    <div style={{ textAlign: 'right', marginTop: 12 }}>
                      <button
                        className="jw-btn jw-btn-primary"
                        onClick={() => void handlePay('balance')}
                        disabled={checkoutPending}
                      >
                        {checkoutPending
                          ? t('incorporation.payment.redirecting')
                          : t('incorporation.finalization.payBalance')}
                      </button>
                    </div>
                  </>
                ) : (
                  t('incorporation.finalization.balanceNotYetDue', { amount: formatEuros(instalments.balanceCents) })
                )}
              </div>
            )}
            {/* Same timeline the "Suivi du dossier" step shows. After
                payment the editable wizard is gone, so without this the
                client would have paid and then had nowhere to watch the
                dossier move. */}
            {country === 'France' && (
              <ol className="jw-tracking" style={{ marginTop: 18 }}>
                {TRACKING_STAGE_KEYS.map((key, i) => (
                  <li className={`jw-tracking__step${i <= trackingStage ? ' on' : ''}`} key={key}>
                    <b>{t(`incorporation.tracking.${key}`)}</b>
                    <span>{t(`incorporation.tracking.${key}Desc`)}</span>
                  </li>
                ))}
              </ol>
            )}

            {/* Deliverables stay reachable here permanently — this screen
                is what "Créer mon entreprise" always shows once paid, so
                it doubles as the case's long-term document home instead of
                the completed case becoming a dead end. */}
            {workflow && (
              <div style={{ marginTop: 24, textAlign: 'left' }}>
                <h4 className="jw-h4" style={{ fontSize: 15 }}>{t('incorporation.notes.documentsIntro')}</h4>
                <div className="clt-doc-checklist">
                  {workflow.docs.map((doc, idx) => {
                    const meta = uploadedDocs[String(idx)];
                    return (
                      <div className="clt-doc-checklist__row" key={idx}>
                        <div className="clt-doc-checklist__info">
                          <span className="clt-doc-checklist__name">{translateDocName(doc.name, t)}</span>
                          <span className="clt-doc-checklist__desc">{translateDocDescription(doc.description, t)}</span>
                        </div>
                        <div className="clt-doc-checklist__actions">
                          <span className={`clt-status clt-status--incorp-${meta?.path ? 'uploaded' : 'included'}`}>
                            {meta?.path ? t('incorporation.docStatus.uploaded') : (doc.status === 'required' ? t('incorporation.docStatus.required') : t('incorporation.docStatus.conditional'))}
                          </span>
                          {meta?.path && (
                            <button
                              type="button"
                              className="upload-btn upload-btn--download"
                              onClick={() => downloadDoc(meta.path)}
                            >
                              <Download size={13} className="upload-btn__icon" aria-hidden="true" />
                              <span>{t('incorporation.actions.download')}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {deletionRequestedAt ? (
              <p className="clt-status-desc" style={{ color: '#b45309', marginTop: 18 }}>
                {t('incorporation.deletion.pending')}
              </p>
            ) : (
              <button
                type="button"
                className="jw-btn jw-btn-outline jw-btn-sm"
                style={{ marginTop: 18, display: 'inline-flex', alignItems: 'center', gap: 6, color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.35)' }}
                onClick={() => setConfirmDeleteOpen(true)}
              >
                <Trash2 size={13} aria-hidden="true" />
                <span>{t('incorporation.deletion.requestDeletion')}</span>
              </button>
            )}

            <button className="jw-btn-text" style={{ marginTop: 18 }} onClick={startNew}>
              {t('incorporation.actions.startNew')}
            </button>
          </div>
        </div>

        {confirmDeleteOpen && (
          <div className="clt-modal-overlay" onClick={() => !deleting && setConfirmDeleteOpen(false)}>
            <div className="clt-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
              <div className="clt-modal__header">
                <h3 className="clt-modal__title" style={{ fontSize: 16 }}>{t('incorporation.deletion.requestConfirmTitle')}</h3>
                <button type="button" className="clt-modal__close" onClick={() => !deleting && setConfirmDeleteOpen(false)} aria-label={t('dashboard.documents.close')}>
                  ✕
                </button>
              </div>
              <p style={{ fontSize: 13.5, color: 'var(--jw-sub, #475569)', lineHeight: 1.55, margin: '14px 0 20px' }}>
                {t('incorporation.deletion.requestConfirmDesc')}
              </p>
              {deleteError && <div className="clt-status-desc" style={{ color: '#ef4444', marginBottom: 12 }}>{deleteError}</div>}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="jw-btn jw-btn-outline jw-btn-sm" onClick={() => setConfirmDeleteOpen(false)} disabled={deleting}>
                  {t('dashboard.documents.cancel')}
                </button>
                <button
                  type="button"
                  className="jw-btn jw-btn-primary jw-btn-sm"
                  onClick={() => void handleRequestDeletion()}
                  disabled={deleting}
                  style={{ background: '#ef4444', borderColor: '#ef4444', color: '#ffffff' }}
                >
                  {deleting ? (
                    <>
                      <Loader2 size={13} className="jw-btn-spinner" aria-hidden="true" />
                      <span>{t('dashboard.documents.requesting')}</span>
                    </>
                  ) : (
                    <span>{t('incorporation.deletion.requestDeletion')}</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // The SignWell signing block. France reaches it on its merged
  // "Génération" step and the other countries on their own "Mandat
  // JurisWoo" step, so it lives here rather than inside either branch —
  // one signing flow, rendered in two places.
  const mandateSigningUi = (
    <>
      {mandateStatus === 'signed' ? (
        <div className="jw-notice" style={{ marginTop: 15 }}>
          <p>{t('incorporation.mandate.signedConfirmation')}</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
            {mandateSignedPath && (
              <button
                type="button"
                className="upload-btn upload-btn--download"
                onClick={() => downloadDoc(mandateSignedPath)}
              >
                <Download size={13} className="upload-btn__icon" aria-hidden="true" />
                <span>{t('incorporation.mandate.downloadFrench')}</span>
              </button>
            )}
            <button
              type="button"
              className="upload-btn upload-btn--download"
              onClick={downloadMandateEnglishTranslation}
              disabled={englishDownloadPending}
            >
              <Download size={13} className="upload-btn__icon" aria-hidden="true" />
              <span>{englishDownloadPending ? '…' : t('incorporation.mandate.downloadEnglish')}</span>
            </button>
          </div>
          <p className="jw-subcopy" style={{ marginTop: 6 }}>{t('incorporation.mandate.englishTranslationNote')}</p>
        </div>
      ) : signatureConfirming ? (
        <div className="jw-notice" style={{ marginTop: 15 }}>{t('incorporation.mandate.confirming')}</div>
      ) : signatureLink ? (
        <div style={{ marginTop: 15 }}>
          {signwellSdkLoadError ? (
            <div style={{ minHeight: 650, width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, textAlign: 'center', padding: 24 }}>
              <p className="jw-subcopy" style={{ margin: 0, maxWidth: 420 }}>{t('incorporation.mandate.sdkLoadError')}</p>
              <button
                type="button"
                className="jw-btn jw-btn-primary jw-btn-sm"
                onClick={() => setSignwellSdkRetryToken(token => token + 1)}
              >
                {t('incorporation.mandate.retry')}
              </button>
            </div>
          ) : (
            <div id={SIGNWELL_IFRAME_CONTAINER_ID} style={{ minHeight: 650, width: '100%' }} />
          )}
        </div>
      ) : (
        <div style={{ marginTop: 15, maxWidth: 360 }}>
          <button
            type="button"
            className="jw-btn jw-btn-primary jw-btn-sm"
            onClick={handleStartSigning}
            disabled={signaturePending}
          >
            {signaturePending ? '…' : t('incorporation.mandate.startSigning')}
          </button>

          {/* Dev-only escape hatch — never renders in a production
              build (import.meta.env.DEV is statically false and
              dead-code-eliminated there). Visually distinct on
              purpose so it's never mistaken for a real action. */}
          {import.meta.env.DEV && (
            <button
              type="button"
              className="jw-btn jw-btn-sm"
              style={{
                marginTop: 10,
                display: 'block',
                background: '#7c2d12',
                color: '#fed7aa',
                border: '2px dashed #fb923c',
              }}
              onClick={handleDevBypassSignature}
              disabled={signaturePending}
            >
              ⚠ {t('incorporation.mandate.devBypass')}
            </button>
          )}
        </div>
      )}

      {stepErrors['mandate'] && <div className="jw-field-error" style={{ marginTop: 10 }}>{stepErrors['mandate']}</div>}
    </>
  );

  return (
    <div className="clt-wizard-wrap">
      <input ref={fileInputRef} type="file" accept={ALLOWED_UPLOAD_MIME_TYPE} style={{ display: 'none' }} onChange={handleFileChange} />

      <div className="jw-section-head" style={{ marginBottom: 0, display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <h2 className="jw-h2">{t('incorporation.title')}</h2>
          <p className="jw-h2-sub">{t('incorporation.subtitle')}</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', flexShrink: 0 }}>
          {/* The client's model puts these two beside the title. "Remplir
              avec un exemple" loads a complete sample dossier so he can
              walk the 13 steps without typing; "Recommencer" empties the
              answers but keeps the dossier (deleting it is the separate
              red button). Both overwrite what is already entered, so each
              asks first when the dossier is not blank — the model wipes
              silently, which is fine in a static prototype but not here,
              where the answers are a real client's. */}
          {country === 'France' && (
            <>
              <button
                type="button"
                className="jw-btn jw-btn-outline jw-btn-sm"
                onClick={handleFillExample}
              >
                {t('incorporation.actions.fillExample')}
              </button>
              <button
                type="button"
                className="jw-btn jw-btn-outline jw-btn-sm"
                onClick={handleRestart}
              >
                {t('incorporation.actions.restart')}
              </button>
            </>
          )}
          {requestId && (
            <button
              type="button"
              className="jw-btn jw-btn-outline jw-btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.35)' }}
              onClick={() => setConfirmDeleteOpen(true)}
            >
              <Trash2 size={13} aria-hidden="true" />
              <span>{t('incorporation.deletion.deleteCase')}</span>
            </button>
          )}
        </div>
      </div>

      {confirmDeleteOpen && (
        <div className="clt-modal-overlay" onClick={() => !deleting && setConfirmDeleteOpen(false)}>
          <div className="clt-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <div className="clt-modal__header">
              <h3 className="clt-modal__title" style={{ fontSize: 16 }}>{t('incorporation.deletion.deleteConfirmTitle')}</h3>
              <button type="button" className="clt-modal__close" onClick={() => !deleting && setConfirmDeleteOpen(false)} aria-label={t('dashboard.documents.close')}>
                ✕
              </button>
            </div>
            <p style={{ fontSize: 13.5, color: 'var(--jw-sub, #475569)', lineHeight: 1.55, margin: '14px 0 20px' }}>
              {t('incorporation.deletion.deleteConfirmDesc')}
            </p>
            {deleteError && <div className="clt-status-desc" style={{ color: '#ef4444', marginBottom: 12 }}>{deleteError}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="jw-btn jw-btn-outline jw-btn-sm" onClick={() => setConfirmDeleteOpen(false)} disabled={deleting}>
                {t('dashboard.documents.cancel')}
              </button>
              <button
                type="button"
                className="jw-btn jw-btn-primary jw-btn-sm"
                onClick={() => void handleDeleteUnpaid()}
                disabled={deleting}
                style={{ background: '#ef4444', borderColor: '#ef4444', color: '#ffffff' }}
              >
                {deleting ? (
                  <>
                    <Loader2 size={13} className="jw-btn-spinner" aria-hidden="true" />
                    <span>{t('dashboard.documents.deleting')}</span>
                  </>
                ) : (
                  <span>{t('dashboard.documents.deleteConfirmBtn')}</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {COUNTRY_CARDS.length > 1 && (
        <div className="jw-wizard-card" style={{ margin: '20px 0' }}>
          <h2 style={{ fontSize: 17, margin: '0 0 4px' }}>{t('incorporation.country.title')}</h2>
          <p className="jw-subcopy" style={{ margin: '0 0 15px' }}>{t('incorporation.country.subtitle')}</p>
          <div className="jw-juris-grid">
            {COUNTRY_CARDS.map((c) => (
              <button
                type="button"
                key={c.country}
                className={`jw-juris-card${country === c.country ? ' on' : ''}`}
                onClick={() => c.country !== country && handleCountryChange(c.country)}
              >
                <span className="jw-juris-card__flag" aria-hidden="true">{c.flag}</span>
                <span className="jw-juris-card__name">{translateCountryName(c.country, t)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="jw-wizard-layout">
        <aside className="jw-aside">
          <h3>{t('incorporation.title')}</h3>
          <div className="jw-step-pills">
            {steps.map((stepName, i) => (
              <button
                type="button"
                key={`${stepName}-${i}`}
                className={`jw-step-pill${i === stepIndex ? ' on' : ''}`}
                onClick={() => attemptNavigateTo(i)}
              >
                {i + 1}. {translateStepName(stepName, t)}
              </button>
            ))}
          </div>
        </aside>

        <div className="jw-wizard-card" style={{ transitionDelay: '0.1s' }}>
          <div className="jw-progress-continuous">
            <div className="jw-progress-continuous__head">
              <span>{t('incorporation.progress.step', { current: stepIndex + 1, total: steps.length })}</span>
              <b>{Math.round(((stepIndex + 1) / steps.length) * 100)}%</b>
            </div>
            <div className="jw-progress-continuous__track">
              <div
                className="jw-progress-continuous__fill"
                style={{ width: `${((stepIndex + 1) / steps.length) * 100}%` }}
              />
            </div>
          </div>

          {/* France only — standalone step, asked before legal form (see
              the 'residency' StepKind comment above). Regulated activity
              stays on the Legal Form step (see the comment there). Also
              carries the founder's own contact/residence block (mockup
              step 1) — kept on this step rather than a new one so it
              isn't scattered: email/phone plus, depending on the
              residency answer, either a foreign address + country of
              residence, or a French address + residence-status field. */}
          {currentKind === 'residency' && country === 'France' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{t('incorporation.residency.title')}</h4>
              <p className="jw-subcopy">{t('incorporation.residency.subtitle')}</p>
              <div className="jw-form-grid">
                {/* The client's model asks this as two cards, not a
                    dropdown, and pairs it with nationality — together they
                    decide which of the four "Pieces obligatoires"
                    categories the dossier falls into (see
                    residenceCategoryOf in requiredDocs.ts). */}
                <ChoiceCards
                  name="residence"
                  label={t('incorporation.fields.isResidentOfCreationCountry')}
                  value={answers['isResidentOfCreationCountry'] || ''}
                  onChange={(v) => setAnswer('isResidentOfCreationCountry', v)}
                  error={stepErrors['residency']}
                  options={[
                    {
                      value: 'yes',
                      title: t('incorporation.residency.inFrance'),
                      desc: t('incorporation.residency.inFranceDesc'),
                    },
                    {
                      value: 'no',
                      title: t('incorporation.residency.abroad'),
                      desc: t('incorporation.residency.abroadDesc'),
                    },
                  ]}
                />
                <ChoiceCards
                  name="nationality"
                  label={t('incorporation.fields.founderNationality')}
                  hint={t('incorporation.residency.nationalityHint')}
                  value={answers['founderNationality'] || ''}
                  onChange={(v) => setAnswer('founderNationality', v)}
                  error={stepErrors['founderNationality']}
                  options={[
                    { value: 'fr', title: t('incorporation.nationality.fr') },
                    { value: 'ue', title: t('incorporation.nationality.ue') },
                    { value: 'autre', title: t('incorporation.nationality.other') },
                  ]}
                />
              </div>

              {/* Address still depends on the residency answer — the model
                  collects it later, but the statuts need it, so it stays.
                  The founder's e-mail and phone are gone: the model does
                  not ask for them, the account already carries the e-mail,
                  and nothing downstream ever read either one. */}
              <div className="jw-form-grid" style={{ marginTop: 16 }}>
                {answers['isResidentOfCreationCountry'] === 'no' && (
                  <>
                    <Field label={t('incorporation.fields.founderResidenceCountry')} value={answers['founderResidenceCountry'] || ''} onChange={(v) => setAnswer('founderResidenceCountry', v)} />
                    <Field label={t('incorporation.fields.foreignAddress')} full value={answers['foreignAddress'] || ''} onChange={(v) => setAnswer('foreignAddress', v)} />
                  </>
                )}
                {answers['isResidentOfCreationCountry'] === 'yes' && (
                  <>
                    <Field label={t('incorporation.fields.frAddress')} full value={answers['frAddress'] || ''} onChange={(v) => setAnswer('frAddress', v)} />
                    <Field label={t('incorporation.fields.residenceStatus')} value={answers['residenceStatus'] || ''} onChange={(v) => setAnswer('residenceStatus', v)} />
                  </>
                )}
              </div>
            </div>
          )}

          {currentKind === 'legalForm' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{t('incorporation.legalForm.title')}</h4>
              <p className="jw-subcopy">{t('incorporation.legalForm.subtitle')}</p>
              {formFamiliesFor(country).map((family) => ({
                family,
                forms: visibleFormsFor(family.forms, country, answers['partnerCount'], legalForm),
              // A family the filter empties is not drawn at all. Without
              // this a heading and its description render above nothing,
              // which reads as a section that failed to load.
              })).filter(({ forms }) => forms.length > 0).map(({ family, forms }) => (
                <section className="jw-form-family" key={family.key}>
                  <div className="jw-form-family__head">
                    <h5 className="jw-form-family__title">{t(family.titleKey)}</h5>
                    {family.inConstruction && (
                      <span className="jw-form-family__badge">
                        {t('incorporation.family.inConstruction')}
                      </span>
                    )}
                  </div>
                  <p className="jw-subcopy">{t(family.descKey)}</p>
                  <div className="jw-doctype-grid">
                    {forms.map((form) => (
                      <button
                        type="button"
                        key={form}
                        disabled={family.inConstruction}
                        aria-disabled={family.inConstruction}
                        title={
                          family.inConstruction
                            ? t('incorporation.family.inConstructionHint')
                            : undefined
                        }
                        className={`jw-doctype-card${legalForm === form ? ' on' : ''}${
                          family.inConstruction ? ' jw-doctype-card--soon' : ''
                        }`}
                        onClick={() => {
                          if (family.inConstruction) return;
                          handleChooseForm(form);
                        }}
                      >
                        <span className="jw-doctype-card__name">{legalFormDisplayName(form)}</span>
                        <span className="jw-doctype-card__desc">
                          {translateLegalFormDescription(form, t)}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              ))}
              {/* A dossier started before SARL/EURL was closed keeps its
                  form and keeps working — it is only new picks that are
                  blocked — but the client should be told why their form
                  no longer appears selectable. */}
              {isFormInConstruction(country, legalForm) && (
                <div className="jw-note">{t('incorporation.family.existingCase')}</div>
              )}
              {stepErrors['legalForm'] && <div className="jw-field-error">{stepErrors['legalForm']}</div>}

              {/* Regulated-activity stays here (not on the standalone
                  Résidence step) — it reads most naturally next to the
                  legal form, since it's what drives the "Autorisation,
                  diplôme ou titre professionnel" conditional document for
                  this specific form, whereas residency is a broader,
                  form-independent question asked earlier on its own. */}
              {country === 'France' && (
                <div className="jw-form-grid" style={{ marginTop: 16 }}>
                  <CommonOptionSelect
                    label={t('incorporation.fields.isRegulatedSector')}
                    value={answers['isRegulatedSector'] || ''}
                    onChange={(v) => setAnswer('isRegulatedSector', v)}
                    options={YES_NO_UNKNOWN_OPTION_KEYS}
                    t={t}
                  />
                </div>
              )}

              {country === 'Turquie' && (
                <div className="jw-notice" style={{ marginTop: 16 }}>
                  <span className="jw-badge">{t('incorporation.legalForm.aideJuriswooBadge')}</span>{' '}
                  {t('incorporation.legalForm.aideJuriswooText')}
                </div>
              )}

              {country === 'Algérie' && legalForm && translateAlgeriaLaw(legalForm, t) && (
                <div className="jw-notice" style={{ marginTop: 16 }}>{translateAlgeriaLaw(legalForm, t)}</div>
              )}

              {country === 'Algérie' && legalForm && (
                <div style={{ marginTop: 16 }}>
                  <label className="jw-label">{t('incorporation.conditions.title')}</label>
                  <ul style={{ margin: '8px 0 0', paddingLeft: 20, lineHeight: 1.6 }}>
                    {translateAlgeriaConditions(legalForm, t).map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}

              {country === 'France' && legalForm && (
                <div style={{ marginTop: 16 }}>
                  <label className="jw-label">{t('incorporation.questions.title')}</label>
                  <ul style={{ margin: '8px 0 0', paddingLeft: 20, lineHeight: 1.6 }}>
                    {translateFranceQuestions(legalForm, t).map((q) => (
                      <li key={q}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}
              {legalForm && workflow && (
                <div style={{ marginTop: 16 }}>
                  <label className="jw-label">{t(country === 'Algérie' ? 'incorporation.sourceSteps.algeriaTitle' : 'incorporation.sourceSteps.franceTitle')}</label>
                  <ol style={{ margin: '8px 0 0', paddingLeft: 20, lineHeight: 1.6 }}>
                    {workflow.steps.map((step) => <li key={step}>{translateIncorporationText(step, t)}</li>)}
                  </ol>
                </div>
              )}
            </div>
          )}

          {currentKind === 'project' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <div className="jw-form-grid">
                {country === 'Turquie' ? (
                  // Turkey's own field order/fullness/placeholders, per the
                  // client-confirmed source file — France/Algeria keep their
                  // existing branch below untouched.
                  <>
                    <Field label={t('incorporation.fields.projectName')} placeholder={t('incorporation.placeholders.projectName')} value={answers['project'] || ''} onChange={(v) => setAnswer('project', v)} error={stepErrors['project']} />
                    <Field label={t('incorporation.fields.website')} placeholder={t('incorporation.placeholders.website')} value={answers['website'] || ''} onChange={(v) => setAnswer('website', v)} />
                    <Field label={t('incorporation.fields.mainActivity')} placeholder={t('incorporation.placeholders.mainActivityTurkey')} value={answers['activity'] || ''} onChange={(v) => setAnswer('activity', v)} error={stepErrors['activity']} />
                    <Field label={t('incorporation.fields.wilayaVille')} placeholder={t('incorporation.placeholders.wilayaVille')} value={answers['city'] || ''} onChange={(v) => setAnswer('city', v)} />
                    <Field label={t('incorporation.fields.activityDescription')} full placeholder={t('incorporation.placeholders.activityDescriptionTurkey')} value={answers['activityDesc'] || ''} onChange={(v) => setAnswer('activityDesc', v)} />
                  </>
                ) : (
                  <>
                    <Field label={t('incorporation.fields.projectName')} full value={answers['project'] || ''} onChange={(v) => setAnswer('project', v)} error={stepErrors['project']} />
                    <Field label={t('incorporation.fields.mainActivity')} full value={answers['activity'] || ''} onChange={(v) => setAnswer('activity', v)} error={stepErrors['activity']} />
                    <Field label={t('incorporation.fields.activityDescription')} full value={answers['activityDesc'] || ''} onChange={(v) => setAnswer('activityDesc', v)} />
                    <Field label={country === 'France' ? t('incorporation.fields.city') : t('incorporation.fields.wilaya')} value={answers['city'] || ''} onChange={(v) => setAnswer('city', v)} />
                    <Field label={t('incorporation.fields.website')} value={answers['website'] || ''} onChange={(v) => setAnswer('website', v)} />
                  </>
                )}
              </div>
              {country === 'Turquie' && (
                <div className="jw-notice">{t('incorporation.notes.turkeyNonFranceProject', { country: translateCountryName(country, t) })}</div>
              )}
            </div>
          )}

          {currentKind === 'turkeyCompanyName' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <div className="jw-form-grid">
                <Field label={t('incorporation.fields.companyNameTurkey')} full placeholder={t('incorporation.placeholders.companyNameTurkey')} value={answers['company'] || ''} onChange={(v) => setAnswer('company', v)} error={stepErrors['company']} />
                <Field label={t('incorporation.fields.companyNameAlt')} full placeholder={t('incorporation.placeholders.companyNameAlt')} value={answers['companyNameAlt'] || ''} onChange={(v) => setAnswer('companyNameAlt', v)} />
              </div>
            </div>
          )}

          {currentKind === 'companyName' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <div className="jw-form-grid">
                <Field label={t('incorporation.fields.companyName')} full value={answers['company'] || ''} onChange={(v) => setAnswer('company', v)} error={stepErrors['company']} />
                <Field label={t('incorporation.fields.tradeName')} value={answers['trade'] || ''} onChange={(v) => setAnswer('trade', v)} />
                {/* France collects the activity here now — it used to be
                    asked on "Projet", a step the simplified flow drops,
                    and it belongs next to the corporate purpose it feeds
                    anyway. */}
                {country === 'France' && (
                  <Field label={t('incorporation.fields.mainActivity')} full value={answers['activity'] || ''} onChange={(v) => setAnswer('activity', v)} />
                )}
                <Field label={t('incorporation.fields.purpose')} full value={answers['purpose'] || ''} onChange={(v) => setAnswer('purpose', v)} error={stepErrors['purpose']} />
                {/* The seat moved to France's own "Siège social" step.
                    The other countries still ask for it here. */}
                {country !== 'France' && (
                  <>
                    <Field label={t('incorporation.fields.address')} full value={answers['address'] || ''} onChange={(v) => setAnswer('address', v)} error={stepErrors['address']} />
                    <Field label={t('incorporation.fields.wilaya')} value={answers['zip'] || ''} onChange={(v) => setAnswer('zip', v)} />
                    <Field label={t('incorporation.fields.city')} value={answers['headCity'] || ''} onChange={(v) => setAnswer('headCity', v)} />
                  </>
                )}
                {/* Article "Dénomination" prints the sigle when there is
                    one; article "Durée" prints the number of years. */}
                {country === 'France' && (
                  <Field label={t('incorporation.fields.acronym')} value={answers['acronym'] || ''} onChange={(v) => setAnswer('acronym', v)} />
                )}
                {country === 'France' && (
                  <Field label={t('incorporation.fields.durationYears')} type="number" placeholder="99" value={answers['durationYears'] || ''} onChange={(v) => setAnswer('durationYears', v)} />
                )}
              </div>
            </div>
          )}

          {currentKind === 'seatLocal' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <div className="jw-form-grid">
                {/* France asks what KIND of seat first, because the
                    answer decides which proof the client has to upload
                    later: an attestation d'hébergement and the host's own
                    ID, a domiciliation contract, or a lease. */}
                {country === 'France' && (
                  <>
                    {/* The model asks the seat as three cards. It was a
                        free-text box, which meant the answer that decides
                        which proof the client must upload later was
                        whatever they happened to type. */}
                    <ChoiceCards
                      name="seatType"
                      label={t('incorporation.fields.domiciliationMode')}
                      value={answers['domiciliation'] || ''}
                      onChange={(v) => setAnswer('domiciliation', v)}
                      options={[
                        {
                          value: 'domicile',
                          title: t('incorporation.seat.domicile'),
                          desc: t('incorporation.seat.domicileDesc'),
                        },
                        {
                          value: 'domiciliation',
                          title: t('incorporation.seat.domiciliation'),
                          desc: t('incorporation.seat.domiciliationDesc'),
                        },
                        {
                          value: 'local',
                          title: t('incorporation.seat.local'),
                          desc: t('incorporation.seat.localDesc'),
                        },
                      ]}
                    />
                    {/* Only the director's-home option needs a host. */}
                    {answers['domiciliation'] === 'domicile' && (
                      <Field label={t('incorporation.fields.hostName')} value={answers['hostName'] || ''} onChange={(v) => setAnswer('hostName', v)} />
                    )}
                  </>
                )}
                <Field label={t('incorporation.fields.address')} full placeholder={country === 'Turquie' ? t('incorporation.placeholders.seatAddress') : ''} value={answers['address'] || ''} onChange={(v) => setAnswer('address', v)} error={stepErrors['address']} />
                {country === 'France' ? (
                  <>
                    <Field label={t('incorporation.fields.postalCode')} value={answers['zip'] || ''} onChange={(v) => setAnswer('zip', v)} />
                    <Field label={t('incorporation.fields.city')} value={answers['headCity'] || ''} onChange={(v) => setAnswer('headCity', v)} />
                  </>
                ) : country === 'Turquie' ? (
                  // Source order for Turkey is Ville then Province/İl —
                  // Algeria's own branch below (Wilaya then Ville) is
                  // untouched.
                  <>
                    <Field label={t('incorporation.fields.city')} placeholder={t('incorporation.placeholders.cityGeneric')} value={answers['headCity'] || ''} onChange={(v) => setAnswer('headCity', v)} />
                    <Field label={t('incorporation.fields.turkeyProvince')} placeholder={t('incorporation.placeholders.selectGeneric')} value={answers['zip'] || ''} onChange={(v) => setAnswer('zip', v)} />
                  </>
                ) : (
                  <>
                    <Field label={t('incorporation.fields.wilaya')} value={answers['zip'] || ''} onChange={(v) => setAnswer('zip', v)} />
                    <Field label={t('incorporation.fields.city')} value={answers['headCity'] || ''} onChange={(v) => setAnswer('headCity', v)} />
                  </>
                )}
                <Field label={country === 'Turquie' ? t('incorporation.fields.addressSolution') : t('incorporation.fields.localType')} placeholder={country === 'Turquie' ? t('incorporation.placeholders.addressSolution') : ''} value={answers['localType'] || ''} onChange={(v) => setAnswer('localType', v)} />
              </div>
              <div className="jw-notice">{country === 'Turquie' ? t('incorporation.notes.turkeySeatAddress') : t('incorporation.notes.seatLocal')}</div>
            </div>
          )}

          {currentKind === 'directors' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <div className="jw-form-grid">
                <MandatePersonFields answers={answers} setAnswer={setAnswer} errors={stepErrors} t={t} />
                <Field label={t('incorporation.fields.ownership')} value={answers['ownership'] || ''} onChange={(v) => setAnswer('ownership', v)} />
                {/* Filiation. The attestation de filiation / declaration de
                    non-condamnation (art. A.123-51 C. com.) names both
                    parents, and the generator has always had fields for
                    them — nothing ever filled them, so every attestation
                    came out with "______________" on both lines and could
                    not be filed. Collected here, next to the director they
                    belong to, and passed to the generator on Generation. */}
                {country === 'France' && (
                  <>
                    <Field
                      label={t('incorporation.fields.directorFatherName')}
                      hint={t('incorporation.fields.filiationHint')}
                      value={answers['directorFatherName'] || ''}
                      onChange={(v) => setAnswer('directorFatherName', v)}
                      error={stepErrors['directorFatherName']}
                    />
                    <Field
                      label={t('incorporation.fields.directorMotherMaidenName')}
                      value={answers['directorMotherMaidenName'] || ''}
                      onChange={(v) => setAnswer('directorMotherMaidenName', v)}
                      error={stepErrors['directorMotherMaidenName']}
                    />
                  </>
                )}
              </div>
            </div>
          )}

          {currentKind === 'turkeyPartnersOfficers' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <div className="jw-form-grid">
                <Field label={t('incorporation.fields.associateCount')} type="number" placeholder={t('incorporation.placeholders.associateCount')} value={answers['associateCount'] || ''} onChange={(v) => setAnswer('associateCount', v)} />
                <Field label={t('incorporation.fields.directorRoleLabel')} placeholder={t('incorporation.placeholders.fullName')} value={answers['director'] || ''} onChange={(v) => setAnswer('director', v)} error={stepErrors['director']} />
                <Field label={t('incorporation.fields.mainNationality')} placeholder={t('incorporation.placeholders.nationalityGeneric')} value={answers['nationality'] || ''} onChange={(v) => setAnswer('nationality', v)} />
                <Field label={t('incorporation.fields.investorResidenceCountry')} placeholder={t('incorporation.placeholders.countryGeneric')} value={answers['directorResidenceCountry'] || ''} onChange={(v) => setAnswer('directorResidenceCountry', v)} />
              </div>
            </div>
          )}

          {currentKind === 'capital' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <div className="jw-form-grid">
                <Field label={t('incorporation.fields.capital')} full type="number" value={answers['capital'] || ''} onChange={(v) => setAnswer('capital', v)} error={stepErrors['capital']} />
                <Field label={t('incorporation.fields.cashContribution')} type="number" value={answers['cash'] || ''} onChange={(v) => setAnswer('cash', v)} />
                <Field label={t('incorporation.fields.inKindContribution')} type="number" value={answers['nature'] || ''} onChange={(v) => setAnswer('nature', v)} />
                <Field label={t('incorporation.fields.ownership')} value={answers['ownership'] || ''} onChange={(v) => setAnswer('ownership', v)} />
                <Field label={t('incorporation.fields.capitalMode')} value={answers['capitalMode'] || ''} onChange={(v) => setAnswer('capitalMode', v)} />
                <div className="jw-field">
                  <label className="jw-label">{t('incorporation.fields.capitalDepositStatus')}</label>
                  <select className="jw-select" value={answers['capitalDepositStatus'] || ''} onChange={(e) => setAnswer('capitalDepositStatus', e.target.value)}>
                    <option value="">{t('wizard.select')}</option>
                    {CAPITAL_DEPOSIT_STATUS_KEYS.map((key) => (
                      <option key={key} value={key}>{translateCapitalDepositStatus(key, t)}</option>
                    ))}
                  </select>
                </div>
                {/* Both of these are printed verbatim in the statuts and in
                    the liste des souscripteurs, so they are asked rather
                    than assumed. */}
                {country === 'France' && (
                  <div className="jw-field">
                    <label className="jw-label">{t('incorporation.fields.paidUpPercent')}</label>
                    <select className="jw-select" value={answers['paidUpPercent'] || ''} onChange={(e) => setAnswer('paidUpPercent', e.target.value)}>
                      <option value="">{t('wizard.select')}</option>
                      {PAID_UP_OPTIONS.map((pct) => (
                        <option key={pct} value={pct}>{`${pct} %`}</option>
                      ))}
                    </select>
                    {stepErrors['paidUpPercent'] && <div className="jw-field-error">{stepErrors['paidUpPercent']}</div>}
                  </div>
                )}
                {country === 'France' && (
                  <Field label={t('incorporation.fields.depositaryBank')} value={answers['depositaryBank'] || ''} onChange={(v) => setAnswer('depositaryBank', v)} error={stepErrors['depositaryBank']} />
                )}
                {country === 'France' && (
                  <AssociatesField
                    answers={answers}
                    setAnswer={setAnswer}
                    t={t}
                    singleAssociate={legalForm === 'SASU' || legalForm === 'EURL'}
                  />
                )}
              </div>
              {/* Contribution type isn't its own field — this codebase
                  collects cash/in-kind as two amounts rather than a
                  separate "type" selector, so an in-kind contribution is
                  read directly off the in-kind amount being positive. */}
              {Number(answers['nature'] || 0) > 0 && (
                <div className="jw-notice" style={{ marginTop: 15 }}>{t('incorporation.notes.inKindContributionWarning')}</div>
              )}
            </div>
          )}

          {currentKind === 'beneficialOwners' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <p className="jw-subcopy">{t('incorporation.notes.beneficialOwners')}</p>
              <div className="jw-form-grid">
                <Field label={t('incorporation.fields.uboName')} full value={answers['uboName'] || ''} onChange={(v) => setAnswer('uboName', v)} error={stepErrors['uboName']} />
                <Field label={t('incorporation.fields.uboPercent')} value={answers['uboPercent'] || ''} onChange={(v) => setAnswer('uboPercent', v)} />
                <Field label={t('incorporation.fields.uboControl')} value={answers['uboControl'] || ''} onChange={(v) => setAnswer('uboControl', v)} />
                <Field label={t('incorporation.fields.otherUbo')} full value={answers['otherUbo'] || ''} onChange={(v) => setAnswer('otherUbo', v)} />
              </div>
            </div>
          )}

          {currentKind === 'taxActivity' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <div className="jw-form-grid">
                {/* France sees the model's two cards; the option KEYS are
                    unchanged ('is' / 'ir_option'), so stored answers and
                    the generated statuts read exactly as before. Other
                    countries keep the full select, 'tbd' included. */}
                {country === 'France' ? (
                  <ChoiceCards
                    name="taxRegime"
                    label={t('incorporation.fields.taxRegime')}
                    value={answers['taxRegime'] || ''}
                    onChange={(v) => setAnswer('taxRegime', v)}
                    options={[
                      {
                        value: 'is',
                        title: translateTaxRegime('is', t),
                        desc: t('incorporation.tax.isDesc'),
                      },
                      {
                        value: 'ir_option',
                        title: translateTaxRegime('ir_option', t),
                        desc: t('incorporation.tax.irDesc'),
                      },
                    ]}
                  />
                ) : (
                  <div className="jw-field">
                    <label className="jw-label">{t('incorporation.fields.taxRegime')}</label>
                    <select className="jw-select" value={answers['taxRegime'] || ''} onChange={(e) => setAnswer('taxRegime', e.target.value)}>
                      <option value="">{t('wizard.select')}</option>
                      {TAX_REGIME_KEYS.map((key) => (
                        <option key={key} value={key}>{translateTaxRegime(key, t)}</option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="jw-field">
                  <label className="jw-label">{t('incorporation.fields.vatRegime')}</label>
                  <select className="jw-select" value={answers['vatRegime'] || ''} onChange={(e) => setAnswer('vatRegime', e.target.value)}>
                    <option value="">{t('wizard.select')}</option>
                    {VAT_REGIME_KEYS.map((key) => (
                      <option key={key} value={key}>{translateVatRegime(key, t)}</option>
                    ))}
                  </select>
                </div>
                {/* Article "Exercice social" needs both: the recurring
                    closing date and the end of the first, shorter year. */}
                {country === 'France' && (
                  <div className="jw-field">
                    <label className="jw-label">{t('incorporation.fields.yearEnd')}</label>
                    <select className="jw-select" value={answers['yearEnd'] || ''} onChange={(e) => setAnswer('yearEnd', e.target.value)}>
                      <option value="">{t('wizard.select')}</option>
                      {YEAR_END_OPTIONS.map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                    {stepErrors['yearEnd'] && <div className="jw-field-error">{stepErrors['yearEnd']}</div>}
                  </div>
                )}
                {country === 'France' && (
                  <Field label={t('incorporation.fields.firstYearEnd')} type="date" value={answers['firstYearEnd'] || ''} onChange={(v) => setAnswer('firstYearEnd', v)} error={stepErrors['firstYearEnd']} />
                )}
                <Field label={t('incorporation.fields.taxMainActivity')} full value={answers['taxMainActivity'] || ''} onChange={(v) => setAnswer('taxMainActivity', v)} />
                <Field label={t('incorporation.fields.forecastRevenue')} type="number" value={answers['forecastRevenue'] || ''} onChange={(v) => setAnswer('forecastRevenue', v)} />
              </div>
              <div className="jw-notice">{t('incorporation.notes.taxActivity')}</div>
            </div>
          )}

          {currentKind === 'turkeyCapital' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <div className="jw-form-grid">
                <Field label={t('incorporation.fields.capitalAmountTurkey')} full type="number" placeholder={t('incorporation.placeholders.capitalAmountTurkey')} value={answers['capital'] || ''} onChange={(v) => setAnswer('capital', v)} error={stepErrors['capital']} />
                <Field label={t('incorporation.fields.currency')} placeholder={t('incorporation.placeholders.currencyOptions')} value={answers['currency'] || ''} onChange={(v) => setAnswer('currency', v)} />
                <Field label={t('incorporation.fields.ownership')} full placeholder={t('incorporation.placeholders.ownershipSplit')} value={answers['ownership'] || ''} onChange={(v) => setAnswer('ownership', v)} />
              </div>
            </div>
          )}

          {/* France's new first fork: how many of you are there? The
              answer alone decides unipersonnel vs pluripersonnel, so the
              legal-form step after it can show two cards instead of four.
              Stored as its own answer rather than derived from the form,
              because it is asked before the form is chosen. */}
          {currentKind === 'partnerCount' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{t('incorporation.partnerCount.title')}</h4>
              <p className="jw-subcopy">{t('incorporation.partnerCount.subtitle')}</p>
              <div className="jw-doctype-grid">
                {PARTNER_COUNT_KEYS.map((key) => (
                  <button
                    type="button"
                    key={key}
                    className={`jw-doctype-card${answers['partnerCount'] === key ? ' on' : ''}`}
                    onClick={() => setAnswer('partnerCount', key)}
                  >
                    <span className="jw-doctype-card__name">{t(`incorporation.partnerCount.${key}`)}</span>
                    <span className="jw-doctype-card__desc">{t(`incorporation.partnerCount.${key}Desc`)}</span>
                  </button>
                ))}
              </div>
              {stepErrors['partnerCount'] && <div className="jw-field-error">{stepErrors['partnerCount']}</div>}
            </div>
          )}

          {/* France's merged generate-and-sign step. What used to be
              Statuts, Annonce légale and Mandat JurisWoo — three screens
              that each described one piece of the same paperwork — is one
              screen: here are the acts we drafted, read them, sign them. */}
          {currentKind === 'generation' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <p className="jw-subcopy">{t('incorporation.generation.subtitle')}</p>
              <div className="jw-notice">{t('incorporation.notes.statutes')}</div>
              <div className="jw-notice">{t('incorporation.notes.announcement')}</div>

              {/* Documents JurisWoo writes for the client. Separate from
                  the checklist below, which is what the client uploads:
                  these are produced from the answers already given, and
                  regenerating after an edit replaces the stored copy. */}
              {canGenerateDocuments(country, legalForm) && (
                <section className="jw-generated">
                  <div className="jw-generated__head">
                    <div>
                      <h5 className="jw-generated__title">{t('incorporation.generated.title')}</h5>
                      <p className="jw-subcopy">{t('incorporation.generated.subtitle')}</p>
                    </div>
                    <button
                      type="button"
                      className="jw-btn jw-btn-primary jw-btn-sm"
                      onClick={() => void handleGenerateDocuments()}
                      disabled={generating}
                    >
                      {generating ? (
                        <>
                          <Loader2 size={13} className="jw-btn-spinner" aria-hidden="true" />
                          <span>{t('incorporation.generated.working')}</span>
                        </>
                      ) : (
                        <span>
                          {generatedPack
                            ? t('incorporation.generated.regenerate')
                            : t('incorporation.generated.generate')}
                        </span>
                      )}
                    </button>
                  </div>

                  {generateError && <div className="jw-field-error">{generateError}</div>}

                  {/* Missing answers are listed rather than summarised:
                      "incomplete" is not actionable, "no depositary bank"
                      is. The documents are still produced, with a rule
                      where the value belongs, so the client can see the
                      shape of what they will sign. */}
                  {generatedPack && generatedPack.missing.length > 0 && (
                    <div className="jw-notice jw-notice--warn">
                      <strong>{t('incorporation.generated.missingTitle')}</strong>
                      <ul className="jw-generated__missing">
                        {generatedPack.missing.map((field, i) => (
                          <li key={`${field.key}-${i}`}>{field.label}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {generatedPack && (
                    <div className="clt-doc-checklist">
                      {generatedPack.documents.map((doc) => (
                        <div className="clt-doc-checklist__row" key={doc.id}>
                          <div className="clt-doc-checklist__info">
                            <span className="clt-doc-checklist__name">{doc.label}</span>
                            <span className="clt-doc-checklist__desc">
                              {t('incorporation.generated.pages', { count: doc.pageCount })}
                              {doc.published ? ` · ${t('incorporation.generated.published')}` : ''}
                            </span>
                          </div>
                          <div className="clt-doc-checklist__actions">
                            {doc.signedByClient && (
                              <span className="clt-status clt-status--incorp-client">
                                {t('incorporation.generated.toSign')}
                              </span>
                            )}
                            {doc.path && (
                              <button
                                type="button"
                                className="upload-btn upload-btn--upload"
                                onClick={() => void downloadDoc(doc.path as string)}
                              >
                                <Download size={13} className="upload-btn__icon" aria-hidden="true" />
                                <span>{t('incorporation.generated.download')}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              <section className="jw-generated" style={{ marginTop: 16 }}>
                <div className="jw-generated__head">
                  <div>
                    <h5 className="jw-generated__title">{t('incorporation.generation.signTitle')}</h5>
                    <p className="jw-subcopy">{t('incorporation.notes.mandate')}</p>
                  </div>
                </div>
                {mandateSigningUi}
              </section>
            </div>
          )}

          {/* France's merged Dépôt + Finalisation. One timeline the
              client reads, instead of two screens that each described
              part of the same wait. */}
          {currentKind === 'tracking' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <p className="jw-subcopy">{t('incorporation.tracking.subtitle')}</p>
              <div className="jw-notice">
                <b>{t('incorporation.payment.company')}:</b> {answers['company'] || '—'}<br />
                <b>{t('incorporation.payment.form')}:</b> {legalFormDisplayName(legalForm)}<br />
                <b>{t('incorporation.payment.country')}:</b> {translateCountryName(country, t)}
              </div>
              <ol className="jw-tracking">
                {TRACKING_STAGE_KEYS.map((key, i) => (
                  <li className={`jw-tracking__step${i <= trackingStage ? ' on' : ''}`} key={key}>
                    <b>{t(`incorporation.tracking.${key}`)}</b>
                    <span>{t(`incorporation.tracking.${key}Desc`)}</span>
                  </li>
                ))}
              </ol>
              <div className="jw-notice">{t('incorporation.notes.registryOffice')}</div>
            </div>
          )}

          {currentKind === 'statutes' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <div className="jw-notice">{t('incorporation.notes.statutes')}</div>
            </div>
          )}

          {currentKind === 'announcement' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <div className="jw-notice">{t('incorporation.notes.announcement')}</div>
            </div>
          )}

          {currentKind === 'documents' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <p className="jw-subcopy">{t('incorporation.notes.documentsIntro')}</p>
              {country === 'France' && (
                <div className="jw-notice">{translateGuichetUniqueDisclaimer(t)}</div>
              )}
              {/* The model's "liste adaptee resident / non-resident": say
                  which of the four categories this dossier falls into, and
                  what that means for the client. This is what the
                  nationality answer on step 1 is FOR — without it the
                  checklist gives no hint that a non-EU founder is asked
                  for different pieces. The upload list below is unchanged
                  and still keyed on the legal form's workflow. */}
              {country === 'France' && (() => {
                const cat = residenceCategoryOf(
                  answers['isResidentOfCreationCountry'],
                  answers['founderNationality'],
                );
                return (
                  <div className="clt-pieces-cat" style={{ marginTop: 12 }}>
                    <span className="clt-pieces-cat__label">{t(`dashboard.pieces.cat.${cat}`)}</span>
                    <p className="clt-pieces-cat__note">{t(`dashboard.pieces.catNote.${cat}`)}</p>
                  </div>
                );
              })()}

              <p className="jw-subcopy" style={{ marginTop: 8 }}>{t('incorporation.notes.uploadConstraints')}</p>
              {uploadError && <div className="jw-field-error">{uploadError}</div>}
              {stepErrors['documents'] && <div className="jw-field-error">{stepErrors['documents']}</div>}
              <div className="clt-doc-checklist">
                {(workflow?.docs ?? []).map((doc, idx) => {
                  const uploaded = uploadedDocs[String(idx)];
                  return (
                    <div className="clt-doc-checklist__row" key={idx}>
                      <div className="clt-doc-checklist__info">
                        <span className="clt-doc-checklist__name">{translateDocName(doc.name, t)}</span>
                        <span className="clt-doc-checklist__desc">{translateDocDescription(doc.description, t)}</span>
                        {doc.name === 'Déclaration des bénéficiaires effectifs' && (answers['uboName'] || '').trim() && (
                          <span className="clt-doc-checklist__desc">
                            {t('incorporation.notes.beneficialOwnersDocSummary', {
                              name: answers['uboName'],
                              percent: (answers['uboPercent'] || '').trim() || '—',
                            })}
                          </span>
                        )}
                      </div>
                      <div className="clt-doc-checklist__actions">
                        {doc.status && (
                          <span className={`clt-status clt-status--incorp-${doc.status === 'required' ? 'client' : 'included'}`}>
                            {doc.status === 'required' ? t('incorporation.docStatus.required') : t('incorporation.docStatus.conditional')}
                          </span>
                        )}
                        {uploaded && (
                          <span className="clt-status clt-status--incorp-uploaded">{t('incorporation.docStatus.uploaded')}</span>
                        )}
                        <button
                          type="button"
                          className="upload-btn upload-btn--upload"
                          onClick={() => triggerUpload(idx)}
                          disabled={uploadingIndex === idx}
                        >
                          {uploadingIndex === idx ? (
                            <>
                              <Loader2 size={13} className="jw-btn-spinner" aria-hidden="true" />
                              <span>Uploading…</span>
                            </>
                          ) : uploaded ? (
                            <>
                              <RefreshCw size={13} className="upload-btn__icon" aria-hidden="true" />
                              <span>{t('incorporation.replace')}</span>
                            </>
                          ) : (
                            <>
                              <Upload size={13} className="upload-btn__icon" aria-hidden="true" />
                              <span>{t('incorporation.upload')}</span>
                            </>
                          )}
                        </button>
                        {country === 'Algérie' && doc.sourceKey !== undefined && (
                          <a
                            className="upload-btn upload-btn--download"
                            href={sourceForDoc(doc.sourceKey)}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {t('incorporation.actions.source')}
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="jw-notice" style={{ marginTop: 15 }}>{t('incorporation.notes.documentsFooter')}</div>

              {country === 'Turquie' && (
                <div className="jw-notice" style={{ marginTop: 15 }}>{t('incorporation.notes.turkeyDocuments')}</div>
              )}

              {country === 'Algérie' && (
                <div style={{ marginTop: 20 }}>
                  <label className="jw-label">{t('incorporation.sources.title')}</label>
                  <ul style={{ margin: '8px 0 0', paddingLeft: 20, lineHeight: 1.8 }}>
                    {ALGERIA_OFFICIAL_SOURCES.map((src) => (
                      <li key={src.url}>
                        <a href={src.url} target="_blank" rel="noreferrer">
                          {t(src.labelKey, { defaultValue: src.fallbackLabel })}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {currentKind === 'domiciliation' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <div className="jw-form-grid">
                <Field label={t('incorporation.fields.address')} full value={answers['address'] || ''} onChange={(v) => setAnswer('address', v)} error={stepErrors['address']} />
                <Field label={t('incorporation.fields.postalCode')} value={answers['zip'] || ''} onChange={(v) => setAnswer('zip', v)} />
                <Field label={t('incorporation.fields.city')} value={answers['headCity'] || ''} onChange={(v) => setAnswer('headCity', v)} />
                <Field label={t('incorporation.fields.domiciliationMode')} value={answers['domiciliation'] || ''} onChange={(v) => setAnswer('domiciliation', v)} />
              </div>
            </div>
          )}

          {currentKind === 'identityActivity' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <div className="jw-form-grid">
                <Field label={t('incorporation.fields.mainActivity')} full value={answers['activity'] || ''} onChange={(v) => setAnswer('activity', v)} error={stepErrors['activity']} />
                <Field label={t('incorporation.fields.activityDescription')} full value={answers['activityDesc'] || ''} onChange={(v) => setAnswer('activityDesc', v)} />
                <Field label={t('incorporation.fields.qualification')} value={answers['qualification'] || ''} onChange={(v) => setAnswer('qualification', v)} />
                <MandatePersonFields answers={answers} setAnswer={setAnswer} errors={stepErrors} t={t} />
              </div>
            </div>
          )}

          {currentKind === 'residenceNationality' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <div className="jw-form-grid">
                <Field label={t('incorporation.fields.investorNationality')} placeholder={t('incorporation.placeholders.exFrenchNationality')} value={answers['investorNationality'] || ''} onChange={(v) => setAnswer('investorNationality', v)} />
                <Field label={t('incorporation.fields.investorResidenceCountry')} placeholder={t('incorporation.placeholders.exFranceCountry')} value={answers['investorResidenceCountry'] || ''} onChange={(v) => setAnswer('investorResidenceCountry', v)} />
                <CommonOptionSelect
                  label={t('incorporation.fields.isResidentOfCreationCountry')}
                  value={answers['isResidentOfCreationCountry'] || ''}
                  onChange={(v) => setAnswer('isResidentOfCreationCountry', v)}
                  options={YES_NO_OPTION_KEYS}
                  t={t}
                />
                <Field label={t('incorporation.fields.passportRef')} placeholder={t('incorporation.placeholders.documentReference')} value={answers['passportRef'] || ''} onChange={(v) => setAnswer('passportRef', v)} />
              </div>
              <div className="jw-notice">{t('incorporation.notes.foreignDocuments')}</div>
            </div>
          )}

          {currentKind === 'businessActivity' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <div className="jw-form-grid">
                <Field label={t('incorporation.fields.mainActivity')} full placeholder={t('incorporation.placeholders.describeActivity')} value={answers['activity'] || ''} onChange={(v) => setAnswer('activity', v)} />
                <Field label={t('incorporation.fields.sector')} placeholder={t('incorporation.placeholders.sectorOptions')} value={answers['sector'] || ''} onChange={(v) => setAnswer('sector', v)} />
                <Field label={t('incorporation.fields.activitySecondary')} full placeholder={t('incorporation.placeholders.optional')} value={answers['activitySecondary'] || ''} onChange={(v) => setAnswer('activitySecondary', v)} />
              </div>
              <div className="jw-notice">{t('incorporation.notes.activityAuthorization')}</div>
            </div>
          )}

          {currentKind === 'foreignInvestment' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <div className="jw-form-grid">
                <Field label={t('incorporation.fields.fundOrigin')} placeholder={t('incorporation.placeholders.fundOrigin')} value={answers['fundOrigin'] || ''} onChange={(v) => setAnswer('fundOrigin', v)} />
                <Field label={t('incorporation.fields.investmentAmount')} type="number" placeholder={t('incorporation.placeholders.amountGeneric')} value={answers['investmentAmount'] || ''} onChange={(v) => setAnswer('investmentAmount', v)} />
                <CommonOptionSelect
                  label={t('incorporation.fields.isNonResidentInvestor')}
                  value={answers['isNonResidentInvestor'] || ''}
                  onChange={(v) => setAnswer('isNonResidentInvestor', v)}
                  options={YES_NO_OPTION_KEYS}
                  t={t}
                />
                <CommonOptionSelect
                  label={t('incorporation.fields.isRegulatedSector')}
                  value={answers['isRegulatedSector'] || ''}
                  onChange={(v) => setAnswer('isRegulatedSector', v)}
                  options={YES_NO_UNKNOWN_OPTION_KEYS}
                  t={t}
                />
              </div>
              <div className="jw-notice">{t('incorporation.notes.regulatedSectorReview')}</div>
            </div>
          )}

          {currentKind === 'localRepresentative' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <div className="jw-form-grid">
                <CommonOptionSelect
                  label={t('incorporation.fields.wantsLocalRepresentative')}
                  value={answers['wantsLocalRepresentative'] || ''}
                  onChange={(v) => setAnswer('wantsLocalRepresentative', v)}
                  options={YES_NO_TBD_OPTION_KEYS}
                  t={t}
                />
              </div>
              <div className="jw-notice">{t('incorporation.notes.localRepresentative')}</div>
            </div>
          )}

          {currentKind === 'turkeyGenericStep' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <div className="jw-form-grid">
                <Field label={t('incorporation.fields.additionalInfo')} full placeholder={t('incorporation.placeholders.fillRequestedInfo')} value={answers[`${genericStepKeyPrefix}Info`] || ''} onChange={(v) => setAnswer(`${genericStepKeyPrefix}Info`, v)} />
                <Field label={t('incorporation.fields.documentReferenceField')} full placeholder={t('incorporation.placeholders.optional')} value={answers[`${genericStepKeyPrefix}DocRef`] || ''} onChange={(v) => setAnswer(`${genericStepKeyPrefix}DocRef`, v)} />
              </div>
              <div className="jw-notice">{t('incorporation.notes.turkeyGenericStep')}</div>
            </div>
          )}

          {currentKind === 'turkeyReview' && (() => {
            // Real review/checklist screen for "Vérification du dossier"
            // (Turkey only) — no free-text inputs; it only summarizes data
            // already collected on earlier steps and in Documents des
            // associés' uploads. "Required" here mirrors the same three
            // fields getStepErrors already enforces on their own steps
            // (company/capital/director), so this doesn't invent new rules.
            const docs = workflow?.docs ?? [];
            const missingDocs = docs.filter((doc, idx) => doc.status === 'required' && !uploadedDocs[String(idx)]);
            const missingFields: string[] = [];
            if (!(answers['company'] || '').trim()) missingFields.push(t('incorporation.fields.companyNameTurkey'));
            if (!(answers['capital'] || '').trim()) missingFields.push(t('incorporation.fields.capitalAmountTurkey'));
            if (!(answers['director'] || '').trim()) missingFields.push(t('incorporation.fields.directorRoleLabel'));
            const isComplete = missingFields.length === 0 && missingDocs.length === 0;
            return (
              <div className="jw-pane">
                <h4 className="jw-h4">{stepTitle}</h4>

                <div className={`jw-completeness ${isComplete ? 'jw-completeness--ok' : 'jw-completeness--missing'}`}>
                  {isComplete ? (
                    <span>{t('incorporation.review.complete')}</span>
                  ) : (
                    <>
                      <span>{t('incorporation.review.incomplete')}</span>
                      <ul>
                        {missingFields.map((label) => (
                          <li key={label}>{label}</li>
                        ))}
                        {missingDocs.map((doc, idx) => (
                          <li key={`doc-${idx}`}>{translateDocName(doc.name, t)}</li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>

                <label className="jw-label" style={{ marginTop: 20 }}>{t('incorporation.review.infoTitle')}</label>
                <div className="jw-summary">
                  <div className="jw-summary-row">
                    <span>{t('incorporation.payment.form')}</span>
                    <div>{legalFormDisplayName(legalForm)}</div>
                  </div>
                  <div className="jw-summary-row">
                    <span>{t('incorporation.fields.companyNameTurkey')}</span>
                    <div>{answers['company'] || t('incorporation.payment.toBeCompleted')}</div>
                  </div>
                  <div className="jw-summary-row">
                    <span>{t('incorporation.fields.capitalAmountTurkey')}</span>
                    <div>{[answers['capital'], answers['currency']].filter(Boolean).join(' ') || t('incorporation.payment.toBeCompleted')}</div>
                  </div>
                  <div className="jw-summary-row">
                    <span>{t('incorporation.fields.associateCount')}</span>
                    <div>{answers['associateCount'] || t('incorporation.payment.toBeCompleted')}</div>
                  </div>
                  <div className="jw-summary-row">
                    <span>{t('incorporation.fields.directorRoleLabel')}</span>
                    <div>{answers['director'] || t('incorporation.payment.toBeCompleted')}</div>
                  </div>
                  <div className="jw-summary-row">
                    <span>{t('incorporation.fields.address')}</span>
                    <div>{answers['address'] || t('incorporation.payment.toBeCompleted')}</div>
                  </div>
                  <div className="jw-summary-row">
                    <span>{t('incorporation.fields.mainActivity')}</span>
                    <div>{answers['activity'] || t('incorporation.payment.toBeCompleted')}</div>
                  </div>
                </div>

                <label className="jw-label" style={{ marginTop: 20 }}>{t('incorporation.review.documentsTitle')}</label>
                <div className="clt-doc-checklist">
                  {docs.map((doc, idx) => {
                    const uploaded = uploadedDocs[String(idx)];
                    return (
                      <div className="clt-doc-checklist__row" key={idx}>
                        <div className="clt-doc-checklist__info">
                          <span className="clt-doc-checklist__name">{translateDocName(doc.name, t)}</span>
                          <span className="clt-doc-checklist__desc">{translateDocDescription(doc.description, t)}</span>
                        </div>
                        <div className="clt-doc-checklist__actions">
                          {uploaded ? (
                            <span className="clt-status clt-status--incorp-uploaded">{t('incorporation.docStatus.uploaded')}</span>
                          ) : (
                            <span className={`clt-status clt-status--incorp-${doc.status === 'required' ? 'client' : 'included'}`}>
                              {doc.status === 'required' ? t('incorporation.docStatus.required') : t('incorporation.docStatus.conditional')}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {currentKind === 'turkeyFinalization' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <div className="jw-notice">{t('incorporation.notes.turkeyFinalization')}</div>
            </div>
          )}

          {currentKind === 'registryOffice' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <div className="jw-notice">{t('incorporation.notes.registryOffice')}</div>
            </div>
          )}

          {currentKind === 'fiscalFormalities' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              {legalForm && translateAlgeriaFiscal(legalForm, t) && (
                <div className="jw-notice">{translateAlgeriaFiscal(legalForm, t)}</div>
              )}
              <p className="jw-subcopy" style={{ marginTop: 10 }}>
                {t('incorporation.sources.dgiLabel')}{': '}
                <a href={ALGERIA_OFFICIAL_SOURCES[4]?.url} target="_blank" rel="noreferrer">{t('incorporation.sources.dgiIBS')}</a>
                {' · '}
                <a href={ALGERIA_OFFICIAL_SOURCES[5]?.url} target="_blank" rel="noreferrer">{t('incorporation.sources.dgiTVA')}</a>
                {' · '}
                <a href={ALGERIA_OFFICIAL_SOURCES[6]?.url} target="_blank" rel="noreferrer">{t('incorporation.sources.dgiTLS')}</a>
              </p>
            </div>
          )}

          {currentKind === 'microEligibility' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <div className="jw-notice">{translateMicroEligibilityNote(t)}</div>
            </div>
          )}

          {currentKind === 'mandate' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <div className="jw-notice">{t('incorporation.notes.mandate')}</div>

              {mandateSigningUi}
            </div>
          )}

          {currentKind === 'formule' && country === 'France' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{t('incorporation.formule.offerTitle')}</h4>
              <p className="jw-subcopy">{t('incorporation.formule.offerSubtitle')}</p>
              {!plan && <div className="jw-notice" style={{ marginBottom: 14 }}>{t('incorporation.formule.awaitingAnswers')}</div>}
              <div className="jwp-plans-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14 }}>
                {/* All 3 tiers are always shown, for transparency (client's
                    mockup) — only the one matching residency/legal
                    form/regulated-activity (== `plan`, from
                    determineFrancePlan) is highlighted and is what
                    checkout actually charges. The other two are inert
                    displays, not alternative choices: no onClick, no
                    hover affordance. The Resident card's price/label is
                    picked by legal form alone (franceResidentTierKey) so
                    it reads correctly even before residency is answered. */}
                {[FRANCE_TIER_DISPLAY.find((tr) => tr.plan === franceResidentTierKey(legalForm))!, FRANCE_TIER_DISPLAY.find((tr) => tr.plan === '1290')!, FRANCE_TIER_DISPLAY.find((tr) => tr.plan === '1690')!].map((tier) => {
                  const opt = FRANCE_PLANS[tier.plan];
                  const isApplicable = tier.plan === plan;
                  return (
                    <div
                      key={tier.plan}
                      className={`jwp-plan${isApplicable ? ' on' : ''}`}
                      aria-disabled={!isApplicable}
                      style={{
                        position: 'relative',
                        border: isApplicable ? '2px solid var(--jw-primary)' : '1px solid var(--jw-border)',
                        borderRadius: 'var(--jw-radius-md)',
                        padding: 18,
                        background: 'var(--jw-white)',
                        opacity: isApplicable || !plan ? 1 : 0.5,
                        // Inline styles beat the shared .jwp-plan:hover rule
                        // (elevated shadow), so the inactive two cards stay
                        // visually flat/inert on hover instead of looking
                        // like clickable alternatives.
                        boxShadow: isApplicable ? undefined : 'none',
                        cursor: isApplicable ? undefined : 'default',
                      }}
                    >
                      {isApplicable && (
                        <span
                          className="jw-badge"
                          style={{ position: 'absolute', top: -11, left: 14, background: 'var(--jw-primary)', color: 'var(--jw-white)' }}
                        >
                          {t('incorporation.formule.yourOfferBadge')}
                        </span>
                      )}
                      <h3 style={{ margin: 0, fontSize: 15, color: 'var(--jw-primary)' }}>{t(`incorporation.formule.${tier.nameKey}`)}</h3>
                      <div style={{ fontSize: 22, fontWeight: 800, margin: '8px 0 4px' }}>
                        {(opt.priceCents / 100).toFixed(0)} € <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--jw-muted)' }}>HT</span>
                      </div>
                      <p style={{ fontSize: 12, color: 'var(--jw-muted)' }}>{t(`incorporation.formule.${tier.descKey}`)}</p>
                    </div>
                  );
                })}
              </div>
              {stepErrors['plan'] && <div className="jw-field-error">{stepErrors['plan']}</div>}
            </div>
          )}

          {currentKind === 'formule' && country === 'Algérie' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{t('incorporation.formule.algeriaPackTitle')}</h4>
              <p className="jw-subcopy">{t('incorporation.formule.subtitle')}</p>
              <div className="jw-doctype-card on" style={{ maxWidth: 320 }}>
                <span className="jw-doctype-card__name">{t('incorporation.formule.algeriaPackTitle')}</span>
                <span className="jw-doctype-card__desc">{t('incorporation.formule.algeriaPackDesc')}</span>
                <span className="jw-doctype-card__price">{(ALGERIA_PACK.priceCents / 100).toFixed(0)} €</span>
              </div>
            </div>
          )}

          {currentKind === 'formule' && country === 'Turquie' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{t('incorporation.formule.title')}</h4>
              <div className="jw-notice">{t('incorporation.payment.turkeyPricingPending')}</div>
            </div>
          )}

          {currentKind === 'payment' && country === 'Turquie' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{t('incorporation.payment.title')}</h4>
              <div className="jw-notice">
                <b>{t('incorporation.payment.form')}:</b> {legalFormDisplayName(legalForm)}<br />
                <b>{t('incorporation.payment.company')}:</b> {answers['company'] || answers['project'] || t('incorporation.payment.toBeCompleted')}<br />
                <b>{t('incorporation.payment.amount')}:</b> {t('incorporation.payment.turkeyPricingPending')}
              </div>
            </div>
          )}

          {currentKind === 'payment' && country !== 'Turquie' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{t('incorporation.payment.title')}</h4>
              <p className="jw-subcopy">{t('incorporation.payment.subtitle')}</p>
              <div className="jw-notice">
                <b>{t('incorporation.payment.form')}:</b> {legalFormDisplayName(legalForm)}<br />
                <b>{t('incorporation.payment.amount')}:</b>{' '}
                {country === 'Algérie'
                  ? `${(ALGERIA_PACK.priceCents / 100).toFixed(0)} €`
                  : plan
                    ? `${(FRANCE_PLANS[plan as keyof typeof FRANCE_PLANS]?.priceCents ?? 0) / 100} € HT`
                    : t('incorporation.payment.toBeCompleted')}
                <br />
                <b>{t('incorporation.payment.company')}:</b> {answers['company'] || answers['project'] || t('incorporation.payment.toBeCompleted')}
              </div>
              {/* Client, 2026-12-11: half to open the dossier, half on
                  delivery. Both figures are shown before the button, so
                  what is being charged now and what is still owed are
                  never a surprise at the Stripe page. */}
              {totalCents !== null && (
                <p className="jw-subcopy" style={{ marginTop: 12 }}>
                  {t('incorporation.payment.instalments', {
                    deposit: formatEuros(instalments.depositCents),
                    balance: formatEuros(instalments.balanceCents),
                  })}
                </p>
              )}
              {checkoutError && <div className="jw-auth-error" style={{ marginTop: 12 }}>{checkoutError}</div>}
              <div style={{ textAlign: 'right', marginTop: 15 }}>
                <button className="jw-btn jw-btn-primary" onClick={() => void handlePay('deposit')} disabled={checkoutPending}>
                  {checkoutPending
                    ? t('incorporation.payment.redirecting')
                    : totalCents !== null
                      ? t('incorporation.payment.payDeposit', { amount: formatEuros(instalments.depositCents) })
                      : t('incorporation.payment.payNow')}
                </button>
              </div>
            </div>
          )}

          {currentKind === 'finalization' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{t('incorporation.finalization.title')}</h4>
              <p className="jw-subcopy">{t('incorporation.finalization.subtitle')}</p>
              <div className="jw-notice">
                <b>{t('incorporation.payment.company')}:</b> {answers['company'] || answers['project'] || '—'}<br />
                <b>{t('incorporation.payment.form')}:</b> {legalFormDisplayName(legalForm)}<br />
                <b>{t('incorporation.payment.country')}:</b> {translateCountryName(country, t)}<br />
                <b>{t('incorporation.finalization.status')}:</b> {t('incorporation.finalization.statusPending')}
              </div>
            </div>
          )}

          {currentKind === 'generic' && (
            <div className="jw-pane">
              <h4 className="jw-h4">{stepTitle}</h4>
              <div className="jw-form-grid">
                <Field label={t('incorporation.fields.mainActivity')} full value={answers['stepInfo'] || ''} onChange={(v) => setAnswer('stepInfo', v)} />
              </div>
            </div>
          )}

          {(currentKind !== 'payment' || country === 'Turquie') && (
            <div className="jw-actions">
              <span className="jw-note" />
              <div className="jw-actions-group">
                <button
                  className={`jw-btn jw-btn-outline${stepIndex === 0 ? ' jw-hidden-keep' : ''}`}
                  onClick={() => attemptNavigateTo(Math.max(0, stepIndex - 1))}
                >
                  {t('wizard.actions.previous')}
                </button>
                {stepIndex < lastStep && (
                  <button className="jw-btn jw-btn-primary" onClick={() => attemptNavigateTo(stepIndex + 1)}>
                    {t('wizard.actions.next')}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
