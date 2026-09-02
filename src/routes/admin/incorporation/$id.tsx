import { createFileRoute, Link, useParams } from '@tanstack/react-router';
import { useRef, useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, Download, Upload, RefreshCw, Loader2 } from 'lucide-react';
import { supabase } from '../../../lib/supabaseClient';
import {
  getWorkflow,
  docCategory,
  translateDocName,
  translateDocStatusText,
  type IncorporationCountry,
} from '../../../shared/lib/companyIncorporation';
import {
  uploadIncorporationDoc,
  getIncorporationDocSignedUrl,
  type UploadedDocMeta,
} from '../../../shared/lib/incorporationUpload';

export const Route = createFileRoute('/admin/incorporation/$id')({
  component: AdminIncorporationCase,
});

interface Row {
  id: string;
  country: IncorporationCountry;
  legal_form: string | null;
  plan: string | null;
  price_cents: number | null;
  answers: Record<string, string>;
  uploaded_docs: Record<string, UploadedDocMeta>;
  status: 'in_progress' | 'submitted' | 'in_review' | 'delivered';
  payment_status: 'unpaid' | 'paid';
  profiles: { name: string; email: string } | null;
}

// Fix round 5: staff/admin could only flip a "done" flag on JurisWoo-
// provided docs (Statuts, Attestation de parution, etc.), never actually
// attach the finished file — see project_phase3_services_hub_incorporation
// memory. This reuses the exact same bucket/path/uploaded_docs pattern the
// client wizard already uses (uploadIncorporationDoc), just triggered from
// here instead. Any authenticated admin can open any case — the client
// confirmed no per-case assignment lock is needed for this service, and
// `incorp_docs_admin_all` / `incorp_admin_update_all` already grant admin
// full access regardless of `assigned_staff_id`.
function AdminIncorporationCase() {
  const { t } = useTranslation();
  const { id } = useParams({ from: '/admin/incorporation/$id' });
  const [row, setRow] = useState<Row | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploadingIndex, setUploadingIndex] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState('');
  const pendingUploadIndex = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function refetch() {
    const { data } = await supabase
      .from('company_incorporation_requests')
      .select('id, country, legal_form, plan, price_cents, answers, uploaded_docs, status, payment_status, profiles!client_id(name, email)')
      .eq('id', id)
      .maybeSingle();
    if (data) setRow(data as unknown as Row);
    setLoading(false);
  }

  useEffect(() => {
    void refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  function triggerUpload(idx: number) {
    setUploadError('');
    pendingUploadIndex.current = idx;
    fileInputRef.current?.click();
  }

  async function handleFileChange(ev: React.ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0];
    const idx = pendingUploadIndex.current;
    ev.target.value = '';
    if (!file || idx === null || !row) return;
    setUploadingIndex(idx);
    const result = await uploadIncorporationDoc(row.id, idx, file, 'staff');
    if (result.ok) {
      const next = { ...row.uploaded_docs, [String(idx)]: result.meta };
      setRow({ ...row, uploaded_docs: next });
      await supabase
        .from('company_incorporation_requests')
        .update({ uploaded_docs: next, updated_at: new Date().toISOString() })
        .eq('id', row.id);
    } else {
      setUploadError(result.message);
    }
    setUploadingIndex(null);
    pendingUploadIndex.current = null;
  }

  async function viewDoc(path: string) {
    const url = await getIncorporationDocSignedUrl(path);
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
  }

  if (loading) return null;
  if (!row) {
    return (
      <div className="adm-not-found">
        <p>{t('lawyer.incorporation.notFound')}</p>
        <Link to="/admin/incorporation" className="adm-link">{t('admin.incorporation.back')}</Link>
      </div>
    );
  }

  const workflow = getWorkflow(row.country, row.legal_form);

  return (
    <div className="adm-clients">
      <input ref={fileInputRef} type="file" style={{ display: 'none' }} onChange={handleFileChange} />

      <Link to="/admin/incorporation" className="adm-btn adm-btn--sm adm-btn--ghost" style={{ marginBottom: 16 }}>
        {t('admin.incorporation.back')}
      </Link>

      <section className="adm-section">
        <div className="adm-section-header">
          <h2>{row.legal_form ?? '—'} · {row.country}</h2>
        </div>
        <div className="jw-summary">
          <div className="jw-summary-row">
            <span>{t('lawyer.table.client')}</span>
            <div>{row.profiles?.name ?? '—'} ({row.profiles?.email ?? '—'})</div>
          </div>
          <div className="jw-summary-row">
            <span>{t('admin.incorporation.payment')}</span>
            <div>
              {row.payment_status === 'paid'
                ? `${t('admin.incorporation.paid')}${row.price_cents !== null ? ` · ${(row.price_cents / 100).toFixed(2)} €` : ''}`
                : t('admin.incorporation.unpaid')}
            </div>
          </div>
          <div className="jw-summary-row">
            <span>{t('lawyer.table.status')}</span>
            <div>{t(`incorporation.status.${row.status}`)}</div>
          </div>
          {Object.entries(row.answers || {}).map(([key, value]) => (
            value ? (
              <div className="jw-summary-row" key={key}>
                <span>{key}</span>
                <div>{value}</div>
              </div>
            ) : null
          ))}
        </div>
      </section>

      <section className="adm-section" style={{ marginTop: 20 }}>
        <div className="adm-section-header">
          <h2>{t('incorporation.notes.documentsIntro')}</h2>
        </div>
        {uploadError && <div className="jw-auth-error" style={{ marginBottom: 12 }}>{uploadError}</div>}
        <div className="clt-doc-checklist">
          {(workflow?.docs ?? []).map((doc, idx) => {
            const cat = docCategory(doc);
            const meta = row.uploaded_docs[String(idx)];
            const isClientDoc = cat.key === 'client';
            return (
              <div className="clt-doc-checklist__row" key={idx}>
                <div className="clt-doc-checklist__info">
                  <span className="clt-doc-checklist__name">{translateDocName(doc[0], t)}</span>
                  <span className="clt-doc-checklist__desc">{translateDocStatusText(doc[2], t)}</span>
                </div>
                <div className="clt-doc-checklist__actions">
                  <span className={`clt-status clt-status--incorp-${meta?.path ? 'uploaded' : cat.key}`}>
                    {meta?.path ? t('incorporation.docStatus.uploaded') : t(cat.labelKey)}
                  </span>
                  {isClientDoc && meta?.path && (
                    <button
                      type="button"
                      className="upload-btn upload-btn--view"
                      onClick={() => viewDoc(meta.path)}
                    >
                      <Eye size={13} className="upload-btn__icon" aria-hidden="true" />
                      <span>{t('lawyer.incorporation.view')}</span>
                    </button>
                  )}
                  {!isClientDoc && (
                    <>
                      {meta?.path && (
                        <button
                          type="button"
                          className="upload-btn upload-btn--download"
                          onClick={() => viewDoc(meta.path)}
                        >
                          <Download size={13} className="upload-btn__icon" aria-hidden="true" />
                          <span>{t('incorporation.actions.download')}</span>
                        </button>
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
                        ) : meta?.path ? (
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
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
