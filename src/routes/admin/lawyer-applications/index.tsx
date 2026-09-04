import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../../lib/supabaseClient';
import { EmptyState } from '../../../shared/components/EmptyState';
import { PaginationControls } from '../../../shared/components/PaginationControls';
import { TableSkeleton } from '../../../shared/components/TableSkeleton';
import type { LawyerApplication } from '../../../shared/lib/lawyerApplication';

export const Route = createFileRoute('/admin/lawyer-applications/')({
  component: AdminLawyerApplications,
});

const PAGE_SIZE = 20;
const STATUS_OPTIONS: LawyerApplication['status'][] = ['pending', 'approved', 'rejected'];

function initials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .map(part => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

// Mirrors admin/incorporation/index.tsx's list pattern (search + status
// filter + sort, client-side over one unpaginated fetch — the expected
// volume of lawyer applications is small, same reasoning that page uses).
function AdminLawyerApplications() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [rows, setRows] = useState<LawyerApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<LawyerApplication['status'] | 'all'>('pending');
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [page, setPage] = useState(1);

  async function refetch() {
    setLoading(true);
    const { data, error } = await supabase
      .from('lawyer_applications')
      .select('*')
      .order('created_at', { ascending: false });
    if (!error && data) setRows(data as LawyerApplication[]);
    setLoading(false);
  }

  useEffect(() => {
    void refetch();
  }, []);

  const filteredRows = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return rows
      .filter(row => {
        const matchesSearch = !term || [row.full_name, row.bar_registration_number ?? '', row.specializations ?? '']
          .some(value => value.toLocaleLowerCase().includes(term));
        const matchesStatus = statusFilter === 'all' || row.status === statusFilter;
        return matchesSearch && matchesStatus;
      })
      .sort((a, b) => {
        const delta = new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        return sort === 'newest' ? delta : -delta;
      });
  }, [rows, search, sort, statusFilter]);

  useEffect(() => {
    setPage(1);
  }, [search, sort, statusFilter]);

  const pageRows = filteredRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function openApplication(id: string) {
    void navigate({ to: '/admin/lawyer-applications/$id', params: { id } });
  }

  return (
    <div className="adm-queue">
      <div className="adm-incorp-toolbar">
        <div className="adm-queue-search adm-incorp-search">
          <Search size={16} aria-hidden="true" />
          <input
            className="adm-input"
            type="search"
            value={search}
            placeholder={t('admin.lawyerApplications.searchPlaceholder')}
            aria-label={t('admin.lawyerApplications.searchPlaceholder')}
            onChange={event => setSearch(event.target.value)}
          />
          {search && (
            <button
              type="button"
              className="adm-queue-search__clear"
              aria-label={t('admin.incorporation.clearSearch')}
              onClick={() => setSearch('')}
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>

        <select
          className="adm-select"
          value={statusFilter}
          aria-label={t('admin.lawyerApplications.statusFilter')}
          onChange={event => setStatusFilter(event.target.value as LawyerApplication['status'] | 'all')}
        >
          <option value="all">{t('admin.incorporation.allStatuses')}</option>
          {STATUS_OPTIONS.map(status => (
            <option key={status} value={status}>{t(`admin.lawyerApplications.status.${status}`)}</option>
          ))}
        </select>

        <select
          className="adm-select"
          value={sort}
          aria-label={t('admin.incorporation.sortLabel')}
          onChange={event => setSort(event.target.value as 'newest' | 'oldest')}
        >
          <option value="newest">{t('admin.incorporation.sortNewest')}</option>
          <option value="oldest">{t('admin.incorporation.sortOldest')}</option>
        </select>
      </div>

      {!loading && rows.length === 0 ? (
        <EmptyState icon="⚖" title={t('admin.lawyerApplications.emptyTitle')} />
      ) : !loading && filteredRows.length === 0 ? (
        <EmptyState
          icon="🔎"
          title={t('admin.incorporation.noResultsTitle')}
          body={t('admin.incorporation.noResultsBody')}
        />
      ) : (
        <div className="adm-table-wrap adm-table-wrap--panel">
          <table className="adm-table adm-table--cards">
            <thead>
              <tr>
                <th>{t('admin.lawyerApplications.table.applicant')}</th>
                <th>{t('admin.lawyerApplications.table.barNumber')}</th>
                <th>{t('admin.lawyerApplications.table.specializations')}</th>
                <th>{t('lawyer.table.status')}</th>
                <th>{t('admin.incorporation.submitted')}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loading && rows.length === 0 && (
                <TableSkeleton columns={['stacked', 'text', 'text', 'badge', 'text', 'button']} />
              )}
              {pageRows.map(row => (
                <tr
                  key={row.id}
                  tabIndex={0}
                  onClick={() => openApplication(row.id)}
                  onKeyDown={event => {
                    if (event.key === 'Enter') openApplication(row.id);
                  }}
                >
                  <td data-label={t('admin.lawyerApplications.table.applicant')}>
                    <div className="adm-review-client">
                      <span className="adm-review-client__avatar" aria-hidden="true">{initials(row.full_name)}</span>
                      <span className="adm-client-name">{row.full_name}</span>
                    </div>
                  </td>
                  <td data-label={t('admin.lawyerApplications.table.barNumber')}>{row.bar_registration_number ?? '—'}</td>
                  <td data-label={t('admin.lawyerApplications.table.specializations')}>{row.specializations ?? '—'}</td>
                  <td data-label={t('lawyer.table.status')}>
                    <span className={`adm-badge adm-badge--${row.status === 'approved' ? 'approved' : row.status === 'rejected' ? 'rejected' : 'pending-review'}`}>
                      {t(`admin.lawyerApplications.status.${row.status}`)}
                    </span>
                  </td>
                  <td className="adm-review-date" data-label={t('admin.incorporation.submitted')}>
                    {new Date(row.created_at).toLocaleDateString()}
                  </td>
                  <td className="adm-table__actions-cell">
                    <Link
                      to="/admin/lawyer-applications/$id"
                      params={{ id: row.id }}
                      className="adm-btn adm-btn--sm adm-btn--soft"
                      onClick={event => event.stopPropagation()}
                    >
                      {t('admin.lawyerApplications.review')}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <PaginationControls page={page} pageSize={PAGE_SIZE} total={filteredRows.length} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}
