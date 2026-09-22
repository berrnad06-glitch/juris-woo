import { createFileRoute } from '@tanstack/react-router';
import { Search, X, Eye, Download, Languages } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { supabase } from '../../../lib/supabaseClient';
import { legalFormDisplayName } from '../../../shared/lib/companyIncorporation';
import { getIncorporationDocSignedUrl } from '../../../shared/lib/incorporationUpload';
import { getPartnerMandateDocSignedUrl } from '../../../shared/lib/partnerMandate';
import { callDownloadPartnerMandateTranslationEnglish } from '../../../shared/lib/partnerMandateTranslation';
import { EmptyState } from '../../../shared/components/EmptyState';
import { PaginationControls } from '../../../shared/components/PaginationControls';
import { TableSkeleton } from '../../../shared/components/TableSkeleton';
import { DocumentPreviewModal } from '../../../shared/components/DocumentPreviewModal';

export const Route = createFileRoute('/admin/mandates/')({
  component: AdminMandates,
});

const PAGE_SIZE = 20;
// Read-only visibility page — both mandate types come from different
// tables (company_incorporation_requests for the Client Mandate,
// partner_mandates for the Admin<->Partner Mandate) with no shared key to
// UNION at the database level, so they're fetched separately, merged
// client-side, then paginated client-side. A bounded fetch per source
// (most recent 300) keeps this simple without needing real server-side
// pagination across two sources — mandate volume is nowhere near that yet.
const FETCH_LIMIT = 300;

type MandateType = 'client' | 'partner';
type MandateStatus = 'pending' | 'signed';

interface MandateRow {
  key: string;
  // Raw row id (company_incorporation_requests.id for 'client',
  // partner_mandates.id for 'partner') — needed separately from `key`
  // (which is prefixed) to call get-partner-mandate-translation.
  id: string;
  type: MandateType;
  caseLabel: string;
  personName: string;
  personEmail: string;
  status: MandateStatus;
  generatedAt: string | null;
  signedAt: string | null;
  docPath: string | null;
  bucket: 'incorporation-documents' | 'partner-mandate-documents';
  // Only the Admin<->Partner Mandate has a per-generation language choice
  // (added after the fact — see the partner_mandate_language migration);
  // the Client Mandate follows the client's platform language instead, so
  // this stays null for those rows rather than guessing one.
  language: 'fr' | 'en' | null;
}

interface IncorpMandateSourceRow {
  id: string;
  country: string;
  legal_form: string | null;
  answers: Record<string, string> | null;
  mandate_signature_status: 'unsigned' | 'pending' | 'signed';
  mandate_signed_doc_path: string | null;
  mandate_signer_name: string | null;
  mandate_signed_at: string | null;
  updated_at: string | null;
  profiles: { name: string; email: string } | null;
}

interface PartnerMandateSourceRow {
  id: string;
  mission_type: 'document_review' | 'company_incorporation';
  document_id: string | null;
  incorporation_id: string | null;
  status: 'unsigned' | 'admin_pending' | 'partner_pending' | 'signed';
  lawyer_signer_name: string | null;
  lawyer_signer_email: string | null;
  lawyer_signed_at: string | null;
  signed_doc_path: string | null;
  language: 'fr' | 'en';
  created_at: string;
}

function toMandateStatus(raw: string): MandateStatus {
  return raw === 'signed' ? 'signed' : 'pending';
}

// Admin panel — read-only page listing every generated Mandate of either
// kind. No mandate generation/signing logic lives here; it only reads
// what create-signwell-request / create-partner-mandate-request /
// signwell-webhook already wrote.
function AdminMandates() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<MandateRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<MandateType | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<MandateStatus | 'all'>('all');
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [page, setPage] = useState(1);
  const [preview, setPreview] = useState<{ fileName: string; previewUrl: string; downloadUrl: string } | null>(null);
  const [translationPendingKey, setTranslationPendingKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);

      // Client Mandate — only rows where a SignWell document was actually
      // created for it (mandate_signature_status moved past 'unsigned');
      // an incorporation case that never reached the Mandate step yet has
      // nothing "generated" to list here.
      const clientMandatesPromise = supabase
        .from('company_incorporation_requests')
        .select(
          'id, country, legal_form, answers, mandate_signature_status, mandate_signed_doc_path, mandate_signer_name, mandate_signed_at, updated_at, profiles!client_id(name, email)',
        )
        .neq('mandate_signature_status', 'unsigned')
        .order('updated_at', { ascending: false })
        .limit(FETCH_LIMIT);

      // Partner Mandate — every row is already "generated" the moment it
      // exists (create-partner-mandate-request only inserts one once the
      // SignWell document is created).
      const partnerMandatesPromise = supabase
        .from('partner_mandates')
        .select(
          'id, mission_type, document_id, incorporation_id, status, lawyer_signer_name, lawyer_signer_email, lawyer_signed_at, signed_doc_path, language, created_at',
        )
        .order('created_at', { ascending: false })
        .limit(FETCH_LIMIT);

      const [{ data: clientData }, { data: partnerData }] = await Promise.all([
        clientMandatesPromise,
        partnerMandatesPromise,
      ]);
      if (cancelled) return;

      const clientRows = (clientData ?? []) as unknown as IncorpMandateSourceRow[];
      const partnerRows = (partnerData ?? []) as unknown as PartnerMandateSourceRow[];

      // Partner Mandate rows only carry the mission's id — the actual
      // case/document details live on document_requests or
      // company_incorporation_requests depending on mission_type, so
      // batch-fetch whichever ids are actually referenced.
      const docIds = [...new Set(partnerRows.filter(r => r.mission_type === 'document_review' && r.document_id).map(r => r.document_id as string))];
      const incorpIds = [...new Set(partnerRows.filter(r => r.mission_type === 'company_incorporation' && r.incorporation_id).map(r => r.incorporation_id as string))];

      const [{ data: docsData }, { data: incorpsData }] = await Promise.all([
        docIds.length
          ? supabase.from('document_requests').select('id, document_type, profiles!client_id(name, email)').in('id', docIds)
          : Promise.resolve({ data: [] as { id: string; document_type: string; profiles: { name: string; email: string } | null }[] }),
        incorpIds.length
          ? supabase.from('company_incorporation_requests').select('id, country, legal_form, answers').in('id', incorpIds)
          : Promise.resolve({ data: [] as { id: string; country: string; legal_form: string | null; answers: Record<string, string> | null }[] }),
      ]);
      if (cancelled) return;

      const docsById = new Map((docsData ?? []).map(d => [d.id, d]));
      const incorpsById = new Map((incorpsData ?? []).map(i => [i.id, i]));

      const mappedClient: MandateRow[] = clientRows.map(row => ({
        key: `client-${row.id}`,
        id: row.id,
        type: 'client',
        caseLabel: row.answers?.['company']?.trim() || `${legalFormDisplayName(row.legal_form)} · ${row.country}`,
        personName: row.profiles?.name ?? '—',
        personEmail: row.profiles?.email ?? '',
        status: toMandateStatus(row.mandate_signature_status),
        // No dedicated "mandate requested at" timestamp exists on this
        // table (only signed_at is tracked precisely) — updated_at is the
        // closest available proxy and can reflect later unrelated edits
        // to the same case row, so it's an approximation, not exact.
        generatedAt: row.updated_at,
        signedAt: row.mandate_signed_at,
        docPath: row.mandate_signed_doc_path,
        bucket: 'incorporation-documents',
        language: null,
      }));

      const mappedPartner: MandateRow[] = partnerRows.map(row => {
        let caseLabel = t('admin.mandatesPage.unknownCase');
        if (row.mission_type === 'document_review' && row.document_id) {
          const doc = docsById.get(row.document_id);
          caseLabel = doc ? `${t('admin.mandatesPage.missionDocumentReview')} — ${doc.document_type}` : caseLabel;
        } else if (row.mission_type === 'company_incorporation' && row.incorporation_id) {
          const incorp = incorpsById.get(row.incorporation_id);
          caseLabel = incorp
            ? `${t('admin.mandatesPage.missionIncorporation')} — ${incorp.answers?.['company']?.trim() || legalFormDisplayName(incorp.legal_form)}`
            : caseLabel;
        }
        return {
          key: `partner-${row.id}`,
          id: row.id,
          type: 'partner',
          caseLabel,
          personName: row.lawyer_signer_name ?? '—',
          personEmail: row.lawyer_signer_email ?? '',
          status: toMandateStatus(row.status),
          generatedAt: row.created_at,
          signedAt: row.lawyer_signed_at,
          docPath: row.signed_doc_path,
          bucket: 'partner-mandate-documents',
          language: row.language,
        };
      });

      setRows([...mappedClient, ...mappedPartner]);
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [t]);

  useEffect(() => {
    setPage(1);
  }, [search, typeFilter, statusFilter, sort]);

  const filteredRows = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return rows
      .filter(row => {
        const matchesSearch = !term || [row.caseLabel, row.personName, row.personEmail].some(value => value.toLocaleLowerCase().includes(term));
        const matchesType = typeFilter === 'all' || row.type === typeFilter;
        const matchesStatus = statusFilter === 'all' || row.status === statusFilter;
        return matchesSearch && matchesType && matchesStatus;
      })
      .sort((a, b) => {
        const dateA = new Date(a.generatedAt ?? 0).getTime();
        const dateB = new Date(b.generatedAt ?? 0).getTime();
        return sort === 'newest' ? dateB - dateA : dateA - dateB;
      });
  }, [rows, search, typeFilter, statusFilter, sort]);

  const pageRows = filteredRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function fileNameFromPath(path: string): string {
    const parts = path.split('/');
    return parts[parts.length - 1] ?? path;
  }

  async function signedUrlFor(row: MandateRow, download: boolean): Promise<string | null> {
    return row.bucket === 'incorporation-documents'
      ? getIncorporationDocSignedUrl(row.docPath!, download)
      : getPartnerMandateDocSignedUrl(row.docPath!, download);
  }

  async function viewDoc(row: MandateRow) {
    if (!row.docPath) return;
    const [previewUrl, downloadUrl] = await Promise.all([signedUrlFor(row, false), signedUrlFor(row, true)]);
    if (!previewUrl || !downloadUrl) return;
    setPreview({ fileName: fileNameFromPath(row.docPath), previewUrl, downloadUrl });
  }

  async function downloadDoc(row: MandateRow) {
    if (!row.docPath) return;
    const url = await signedUrlFor(row, true);
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = fileNameFromPath(row.docPath);
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  // English informational translation of the signed Admin<->Partner
  // Mandate — same pattern as the Client Mandate's
  // downloadMandateEnglishTranslation (CompanyIncorporationWizard.tsx) and
  // the lawyer-side equivalent (PartnerMandateLawyerCard.tsx). Only
  // offered for 'partner' rows that are fully signed; the French original
  // at row.docPath is untouched.
  async function downloadEnglishTranslation(row: MandateRow) {
    setTranslationPendingKey(row.key);
    const result = await callDownloadPartnerMandateTranslationEnglish(row.id);
    setTranslationPendingKey(null);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    const url = URL.createObjectURL(result.blob);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  function formatDate(value: string | null): string {
    return value ? new Date(value).toLocaleDateString() : t('admin.mandatesPage.notAvailable');
  }

  return (
    <div className="adm-clients">
      <div className="adm-clients-toolbar">
        <div className="adm-queue-search adm-clients-search">
          <Search size={16} aria-hidden="true" />
          <input
            className="adm-input"
            type="search"
            placeholder={t('admin.mandatesPage.searchPlaceholder')}
            aria-label={t('admin.mandatesPage.searchLabel')}
            value={search}
            onChange={event => setSearch(event.target.value)}
          />
          {search && (
            <button
              type="button"
              className="adm-queue-search__clear"
              aria-label={t('admin.mandatesPage.clearSearch')}
              onClick={() => setSearch('')}
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>

        <select
          className="adm-select"
          value={typeFilter}
          aria-label={t('admin.mandatesPage.typeFilter')}
          onChange={event => setTypeFilter(event.target.value as MandateType | 'all')}
        >
          <option value="all">{t('admin.mandatesPage.allTypes')}</option>
          <option value="client">{t('admin.mandatesPage.typeClient')}</option>
          <option value="partner">{t('admin.mandatesPage.typePartner')}</option>
        </select>

        <select
          className="adm-select"
          value={statusFilter}
          aria-label={t('admin.mandatesPage.statusFilter')}
          onChange={event => setStatusFilter(event.target.value as MandateStatus | 'all')}
        >
          <option value="all">{t('admin.mandatesPage.allStatuses')}</option>
          <option value="pending">{t('admin.mandatesPage.statusPending')}</option>
          <option value="signed">{t('admin.mandatesPage.statusSigned')}</option>
        </select>

        <select
          className="adm-select"
          value={sort}
          aria-label={t('admin.mandatesPage.sortLabel')}
          onChange={event => setSort(event.target.value as 'newest' | 'oldest')}
        >
          <option value="newest">{t('admin.mandatesPage.sortNewest')}</option>
          <option value="oldest">{t('admin.mandatesPage.sortOldest')}</option>
        </select>
      </div>

      {!loading && filteredRows.length === 0 ? (
        <EmptyState icon="✍" title={t('admin.mandatesPage.emptyTitle')} body={t('admin.mandatesPage.emptyBody')} />
      ) : (
        <div className="adm-table-wrap adm-table-wrap--panel adm-clients-table-wrap">
          <table className="adm-table adm-table--cards adm-clients-table">
            <thead>
              <tr>
                <th>{t('admin.mandatesPage.table.type')}</th>
                <th>{t('admin.mandatesPage.table.case')}</th>
                <th>{t('admin.mandatesPage.table.language')}</th>
                <th>{t('admin.mandatesPage.table.person')}</th>
                <th>{t('admin.mandatesPage.table.status')}</th>
                <th>{t('admin.mandatesPage.table.generatedAt')}</th>
                <th>{t('admin.mandatesPage.table.signedAt')}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loading && rows.length === 0 && (
                <TableSkeleton columns={['badge', 'stacked', 'text-short', 'stacked', 'badge', 'text', 'text', 'buttons']} />
              )}
              {pageRows.map(row => (
                <tr key={row.key} className={`adm-client-row adm-client-row--${row.status === 'signed' ? 'active' : 'deactivated'}`}>
                  <td data-label={t('admin.mandatesPage.table.type')}>
                    <span className="adm-data-chip adm-data-chip--neutral">
                      {row.type === 'client' ? t('admin.mandatesPage.typeClient') : t('admin.mandatesPage.typePartner')}
                    </span>
                  </td>
                  <td data-label={t('admin.mandatesPage.table.case')}>{row.caseLabel}</td>
                  <td data-label={t('admin.mandatesPage.table.language')}>
                    {row.language ? row.language.toUpperCase() : t('admin.mandatesPage.notAvailable')}
                  </td>
                  <td data-label={t('admin.mandatesPage.table.person')}>
                    <div className="adm-client-cell">
                      <span className="adm-client-name">{row.personName}</span>
                      {row.personEmail && <span className="adm-client-email">{row.personEmail}</span>}
                    </div>
                  </td>
                  <td data-label={t('admin.mandatesPage.table.status')}>
                    <span className={`adm-badge adm-badge--${row.status === 'signed' ? 'approved' : 'pending-review'}`}>
                      {row.status === 'signed' ? t('admin.mandatesPage.statusSigned') : t('admin.mandatesPage.statusPending')}
                    </span>
                  </td>
                  <td data-label={t('admin.mandatesPage.table.generatedAt')}>{formatDate(row.generatedAt)}</td>
                  <td data-label={t('admin.mandatesPage.table.signedAt')}>{formatDate(row.signedAt)}</td>
                  <td className="adm-table__actions-cell">
                    <div className="adm-row-actions">
                      <button
                        className="adm-btn adm-btn--sm adm-btn--soft"
                        disabled={!row.docPath}
                        onClick={() => void viewDoc(row)}
                      >
                        <Eye size={13} aria-hidden="true" />
                        <span>{t('admin.mandatesPage.view')}</span>
                      </button>
                      <button
                        className="adm-btn adm-btn--sm adm-btn--ghost"
                        disabled={!row.docPath}
                        onClick={() => void downloadDoc(row)}
                      >
                        <Download size={13} aria-hidden="true" />
                        <span>{t('admin.mandatesPage.download')}</span>
                      </button>
                      {row.type === 'partner' && row.status === 'signed' && (
                        <button
                          className="adm-btn adm-btn--sm adm-btn--ghost"
                          disabled={translationPendingKey === row.key}
                          onClick={() => void downloadEnglishTranslation(row)}
                        >
                          <Languages size={13} aria-hidden="true" />
                          <span>{translationPendingKey === row.key ? '…' : 'EN'}</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <PaginationControls page={page} pageSize={PAGE_SIZE} total={filteredRows.length} onPageChange={setPage} />
        </div>
      )}

      {preview && (
        <DocumentPreviewModal
          fileName={preview.fileName}
          previewUrl={preview.previewUrl}
          downloadUrl={preview.downloadUrl}
          downloadLabel={t('admin.mandatesPage.download')}
          unsupportedMessage={t('admin.mandatesPage.documentPreview.unsupported')}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  );
}
