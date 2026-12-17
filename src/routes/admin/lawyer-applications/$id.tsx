import { createFileRoute, Link, useParams } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, Download } from 'lucide-react';
import { supabase } from '../../../lib/supabaseClient';
import { countryName } from '../../../constants/worldCountries';
import {
  fetchApplicationDocuments,
  getLawyerCredentialSignedUrl,
  type LawyerApplication,
  type LawyerApplicationDocument,
} from '../../../shared/lib/lawyerApplication';
import { callAdminLawyerAccount, fetchApplicantEmail } from '../../../shared/lib/adminLawyerAccount';
import { ConfirmModal } from '../../../shared/components/ConfirmModal';
import { DocumentPreviewModal } from '../../../shared/components/DocumentPreviewModal';

export const Route = createFileRoute('/admin/lawyer-applications/$id')({
  component: AdminLawyerApplicationDetail,
});

const DOCUMENT_TYPES = ['bar_certificate', 'id_document', 'qualifications'] as const;

function fileNameFromPath(path: string): string {
  const parts = path.split('/');
  return parts[parts.length - 1] ?? path;
}

// Mirrors admin/incorporation/$id.tsx's list+detail+document-viewer shape.
// Unlike that page, approve/reject go through the admin-lawyer-account
// edge function (not a direct client-side update) — reading/updating
// lawyer_applications is already admin-RLS-open, but resolving the
// applicant's real email (needed to create the `lawyers` row) requires the
// service role, since auth.users isn't exposed via the client API at all.
function AdminLawyerApplicationDetail() {
  const { t, i18n } = useTranslation();
  const { id } = useParams({ from: '/admin/lawyer-applications/$id' });
  const [application, setApplication] = useState<LawyerApplication | null>(null);
  const [documents, setDocuments] = useState<LawyerApplicationDocument[]>([]);
  const [applicantEmail, setApplicantEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState('');
  const [approving, setApproving] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [confirmReject, setConfirmReject] = useState(false);
  const [preview, setPreview] = useState<{ fileName: string; previewUrl: string; downloadUrl: string } | null>(null);

  async function refetch() {
    const { data } = await supabase
      .from('lawyer_applications')
      .select('*')
      .eq('id', id)
      .maybeSingle<LawyerApplication>();
    setApplication(data ?? null);
    if (data) {
      setDocuments(await fetchApplicationDocuments(data.id));
      const emailResult = await fetchApplicantEmail(data.auth_user_id);
      setApplicantEmail(emailResult.ok ? emailResult.email : null);
    }
    setLoading(false);
  }

  useEffect(() => {
    void refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function viewDoc(path: string) {
    const [previewUrl, downloadUrl] = await Promise.all([
      getLawyerCredentialSignedUrl(path),
      getLawyerCredentialSignedUrl(path, true),
    ]);
    if (!previewUrl || !downloadUrl) return;
    setPreview({ fileName: fileNameFromPath(path), previewUrl, downloadUrl });
  }

  async function downloadDoc(path: string) {
    const url = await getLawyerCredentialSignedUrl(path, true);
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = fileNameFromPath(path);
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function handleApprove() {
    if (!application) return;
    setActionError('');
    setApproving(true);
    const result = await callAdminLawyerAccount('approve_application', { applicationId: application.id });
    setApproving(false);
    if (!result.ok) {
      setActionError(result.message);
      return;
    }
    await refetch();
  }

  async function handleReject() {
    if (!application) return;
    setActionError('');
    setRejecting(true);
    const result = await callAdminLawyerAccount('reject_application', { applicationId: application.id });
    setRejecting(false);
    setConfirmReject(false);
    if (!result.ok) {
      setActionError(result.message);
      return;
    }
    await refetch();
  }

  if (loading) return null;
  if (!application) {
    return (
      <div className="adm-not-found">
        <p>{t('admin.lawyerApplications.notFound')}</p>
        <Link to="/admin/lawyer-applications" className="adm-link">{t('admin.lawyerApplications.back')}</Link>
      </div>
    );
  }

  return (
    <div className="adm-clients">
      <Link to="/admin/lawyer-applications" className="adm-btn adm-btn--sm adm-btn--ghost" style={{ marginBottom: 16 }}>
        {t('admin.lawyerApplications.back')}
      </Link>

      <section className="adm-section">
        <div className="adm-section-header">
          <h2>{application.full_name}</h2>
          <span className={`adm-badge adm-badge--${application.status === 'approved' ? 'approved' : application.status === 'rejected' ? 'rejected' : 'pending-review'}`}>
            {t(`admin.lawyerApplications.status.${application.status}`)}
          </span>
        </div>
        <div className="jw-summary">
          <div className="jw-summary-row">
            <span>{t('admin.lawyerApplications.table.applicant')}</span>
            <div>{application.full_name} ({applicantEmail ?? '—'})</div>
          </div>
          <div className="jw-summary-row">
            <span>{t('admin.lawyerApplications.table.barNumber')}</span>
            <div>{application.bar_registration_number ?? '—'}</div>
          </div>
          <div className="jw-summary-row">
            <span>{t('lawyer.application.fields.barName')}</span>
            <div>{application.bar_name ?? '—'}</div>
          </div>
          <div className="jw-summary-row">
            <span>{t('lawyer.application.fields.barCountry')}</span>
            <div>{application.bar_country ? countryName(application.bar_country, i18n.language) : '—'}</div>
          </div>
          <div className="jw-summary-row">
            <span>{t('lawyer.application.fields.barAdmissionDate')}</span>
            <div>{application.bar_admission_date ? new Date(application.bar_admission_date).toLocaleDateString() : '—'}</div>
          </div>
          <div className="jw-summary-row">
            <span>{t('admin.lawyerApplications.table.specializations')}</span>
            <div>{application.specializations ?? '—'}</div>
          </div>
          <div className="jw-summary-row">
            <span>{t('admin.lawyerApplications.table.jurisdictions')}</span>
            <div>{application.jurisdictions.length > 0 ? application.jurisdictions.join(', ') : '—'}</div>
          </div>
          <div className="jw-summary-row">
            <span>{t('admin.incorporation.submitted')}</span>
            <div>{new Date(application.created_at).toLocaleDateString()}</div>
          </div>
          {application.reviewed_at && (
            <div className="jw-summary-row">
              <span>{t('admin.lawyerApplications.reviewedAt')}</span>
              <div>{new Date(application.reviewed_at).toLocaleDateString()}</div>
            </div>
          )}
        </div>
      </section>

      <section className="adm-section" style={{ marginTop: 20 }}>
        <div className="adm-section-header">
          <h2>{t('admin.lawyerApplications.documentsTitle')}</h2>
        </div>
        {documents.length === 0 ? (
          <p className="adm-muted">{t('admin.lawyerApplications.noDocuments')}</p>
        ) : (
          <div className="clt-doc-checklist">
            {DOCUMENT_TYPES.map(docType => {
              const doc = documents.find(d => d.document_type === docType);
              return (
                <div className="clt-doc-checklist__row" key={docType}>
                  <div className="clt-doc-checklist__info">
                    <span className="clt-doc-checklist__name">{t(`lawyer.application.docTypes.${docType}`)}</span>
                  </div>
                  <div className="clt-doc-checklist__actions">
                    {doc ? (
                      <>
                        <button type="button" className="upload-btn upload-btn--view" onClick={() => void viewDoc(doc.file_path)}>
                          <Eye size={13} className="upload-btn__icon" aria-hidden="true" />
                          <span>{t('lawyer.incorporation.view')}</span>
                        </button>
                        <button type="button" className="upload-btn upload-btn--download" onClick={() => void downloadDoc(doc.file_path)}>
                          <Download size={13} className="upload-btn__icon" aria-hidden="true" />
                          <span>{t('incorporation.actions.download')}</span>
                        </button>
                      </>
                    ) : (
                      <span className="adm-muted">{t('admin.lawyerApplications.notUploaded')}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {application.status === 'pending' && (
        <section className="adm-section" style={{ marginTop: 20 }}>
          {actionError && <div className="jw-auth-error" style={{ marginBottom: 12 }}>{actionError}</div>}
          <div className="adm-modal__actions" style={{ justifyContent: 'flex-start' }}>
            <button
              type="button"
              className="adm-btn adm-btn--primary"
              disabled={approving || rejecting}
              onClick={() => void handleApprove()}
            >
              {approving ? t('common.saving') : t('admin.lawyerApplications.approve')}
            </button>
            <button
              type="button"
              className="adm-btn adm-btn--danger"
              disabled={approving || rejecting}
              onClick={() => setConfirmReject(true)}
            >
              {t('admin.lawyerApplications.reject')}
            </button>
          </div>
        </section>
      )}

      {confirmReject && (
        <ConfirmModal
          title={t('admin.lawyerApplications.rejectConfirmTitle')}
          body={t('admin.lawyerApplications.rejectConfirmBody')}
          confirmLabel={t('admin.lawyerApplications.reject')}
          danger
          onConfirm={() => void handleReject()}
          onCancel={() => setConfirmReject(false)}
        />
      )}

      {preview && (
        <DocumentPreviewModal
          fileName={preview.fileName}
          previewUrl={preview.previewUrl}
          downloadUrl={preview.downloadUrl}
          downloadLabel={t('incorporation.actions.download')}
          unsupportedMessage={t('admin.lawyerApplications.documentPreview.unsupported')}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  );
}
