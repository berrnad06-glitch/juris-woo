import { createFileRoute, Link, useParams } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, Check, RotateCcw } from 'lucide-react';
import { supabase } from '../../../lib/supabaseClient';
import {
  getWorkflow,
  translateDocName,
  translateDocDescription,
  type IncorporationCountry,
} from '../../../shared/lib/companyIncorporation';
import { getIncorporationDocSignedUrl, type UploadedDocMeta } from '../../../shared/lib/incorporationUpload';
import { PartnerMandateLawyerCard } from '../../../shared/components/PartnerMandateLawyerCard';
import { incorporationPaymentLabelKey } from '../../../shared/lib/adminItemDelete';

export const Route = createFileRoute('/lawyer/incorporation-cases/$id')({
  component: IncorporationCaseDetail,
});

interface DocMetaWithStaff extends Partial<UploadedDocMeta> {
  staffDone?: boolean;
  staffDoneAt?: string;
}

interface Row {
  id: string;
  country: IncorporationCountry;
  legal_form: string | null;
  answers: Record<string, string>;
  uploaded_docs: Record<string, DocMetaWithStaff>;
  status: 'in_progress' | 'submitted' | 'in_review' | 'delivered';
  payment_status: 'unpaid' | 'deposit_paid' | 'paid';
}

const STATUS_ORDER: Row['status'][] = ['in_progress', 'submitted', 'in_review', 'delivered'];

// B6: staff can mark checklist items done and advance the case's status.
// "Mark done" for JurisWoo-provided documents (created/obtained/included)
// reuses the same `uploaded_docs` jsonb column the client's uploads live
// in (keyed by doc index) rather than adding a new column — the schema
// describes it as flexible per-doc metadata, and a staff-completion flag
// fits that description without a migration.
function IncorporationCaseDetail() {
  const { t } = useTranslation();
  const { id } = useParams({ from: '/lawyer/incorporation-cases/$id' });
  const [row, setRow] = useState<Row | null>(null);
  const [loading, setLoading] = useState(true);
  const [docUrls, setDocUrls] = useState<Record<string, string>>({});

  async function refetch() {
    const { data } = await supabase
      .from('company_incorporation_requests')
      .select('id, country, legal_form, answers, uploaded_docs, status, payment_status')
      .eq('id', id)
      .maybeSingle();
    if (data) setRow(data as Row);
    setLoading(false);
  }

  useEffect(() => {
    void refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function toggleStaffDone(idx: number) {
    if (!row) return;
    const current = row.uploaded_docs[String(idx)] ?? {};
    const next = {
      ...row.uploaded_docs,
      [String(idx)]: { ...current, staffDone: !current.staffDone, staffDoneAt: new Date().toISOString() },
    };
    setRow({ ...row, uploaded_docs: next });
    await supabase
      .from('company_incorporation_requests')
      .update({ uploaded_docs: next, updated_at: new Date().toISOString() })
      .eq('id', row.id);
  }

  async function viewDoc(path: string, idx: number) {
    const url = await getIncorporationDocSignedUrl(path);
    if (url) {
      setDocUrls((u) => ({ ...u, [idx]: url }));
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  async function advanceStatus() {
    if (!row) return;
    const idx = STATUS_ORDER.indexOf(row.status);
    const next = STATUS_ORDER[Math.min(idx + 1, STATUS_ORDER.length - 1)] ?? row.status;
    setRow({ ...row, status: next });
    await supabase
      .from('company_incorporation_requests')
      .update({ status: next, updated_at: new Date().toISOString() })
      .eq('id', row.id);
  }

  if (loading) return null;
  if (!row) return <EmptyRow />;

  const workflow = getWorkflow(row.country, row.legal_form);
  const isLast = row.status === 'delivered';

  return (
    <div className="adm-clients">
      <Link to="/lawyer/incorporation-cases" className="adm-btn adm-btn--sm adm-btn--ghost" style={{ marginBottom: 16 }}>
        ← {t('lawyer.incorporation.title')}
      </Link>

      <section className="adm-section">
        <div className="adm-section-header">
          <h2>{row.legal_form ?? '—'} · {row.country}</h2>
        </div>
        <div className="jw-summary">
          <div className="jw-summary-row">
            <span>{t('admin.incorporation.payment')}</span>
            <div>{t(incorporationPaymentLabelKey(row.payment_status))}</div>
          </div>
          <div className="jw-summary-row">
            <span>{t('lawyer.table.status')}</span>
            <div>{t(`incorporation.status.${row.status}`)}</div>
          </div>
          {Object.entries(row.answers || {}).filter(([key]) => key !== 'mk' && key !== 'mk_admin').map(([key, value]) => (
            value ? (
              <div className="jw-summary-row" key={key}>
                <span>{key}</span>
                <div>{value}</div>
              </div>
            ) : null
          ))}
        </div>

        <button className="jw-btn jw-btn-primary jw-btn-sm" style={{ marginTop: 16 }} onClick={advanceStatus} disabled={isLast}>
          {isLast ? t('incorporation.status.delivered') : t('lawyer.incorporation.advanceStatus')}
        </button>
      </section>

      <PartnerMandateLawyerCard missionType="company_incorporation" missionId={id} />

      <section className="adm-section" style={{ marginTop: 20 }}>
        <div className="adm-section-header">
          <h2>{t('incorporation.notes.documentsIntro')}</h2>
        </div>
        <div className="clt-doc-checklist">
          {(workflow?.docs ?? []).map((doc, idx) => {
            const meta = row.uploaded_docs[String(idx)];
            return (
              <div className="clt-doc-checklist__row" key={idx}>
                <div className="clt-doc-checklist__info">
                  <span className="clt-doc-checklist__name">{translateDocName(doc.name, t)}</span>
                  <span className="clt-doc-checklist__desc">{translateDocDescription(doc.description, t)}</span>
                </div>
                <div className="clt-doc-checklist__actions">
                  <span
                    className={`clt-status clt-status--incorp-${
                      meta?.path ? 'uploaded' : meta?.staffDone ? 'uploaded' : 'included'
                    }`}
                  >
                    {meta?.path
                      ? t('incorporation.docStatus.uploaded')
                      : meta?.staffDone
                        ? t('lawyer.incorporation.done')
                        : (doc.status === 'required' ? t('incorporation.docStatus.required') : t('incorporation.docStatus.conditional'))}
                  </span>
                  {meta?.path && (
                    <button
                      type="button"
                      className="upload-btn upload-btn--view"
                      onClick={() => viewDoc(meta.path!, idx)}
                    >
                      <Eye size={13} className="upload-btn__icon" aria-hidden="true" />
                      <span>{t('lawyer.incorporation.view')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className={`upload-btn ${meta?.staffDone ? 'upload-btn--undo' : 'upload-btn--done'}`}
                    onClick={() => toggleStaffDone(idx)}
                  >
                    {meta?.staffDone ? (
                      <>
                        <RotateCcw size={13} className="upload-btn__icon" aria-hidden="true" />
                        <span>{t('lawyer.incorporation.undo')}</span>
                      </>
                    ) : (
                      <>
                        <Check size={13} className="upload-btn__icon" aria-hidden="true" />
                        <span>{t('lawyer.incorporation.markDone')}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function EmptyRow() {
  const { t } = useTranslation();
  return <div className="adm-clients">{t('lawyer.incorporation.notFound')}</div>;
}
