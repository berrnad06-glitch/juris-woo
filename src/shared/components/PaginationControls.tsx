import { useTranslation } from 'react-i18next';

// One shared pagination pattern across every list view (admin
// clients/lawyers/queue, client documents, lawyer cases/completed).
// `variant` just borrows each surface's existing button classes so
// the controls read as native rather than a bolted-on new style.
export function PaginationControls({
  page,
  pageSize,
  total,
  onPageChange,
  variant = 'admin',
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  variant?: 'admin' | 'client';
}) {
  const { t } = useTranslation();
  if (total === 0) return null;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const btnClass = variant === 'admin' ? 'adm-btn adm-btn--sm adm-btn--ghost' : 'jw-btn jw-btn-outline jw-btn-sm';

  return (
    <div className="jw-pagination">
      <span className="jw-pagination__summary">
        {t('common.pagination.summary', { from, to, total })}
      </span>
      <div className="jw-pagination__controls">
        <button type="button" className={btnClass} disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          {t('common.pagination.previous')}
        </button>
        <span className="jw-pagination__page">
          {t('common.pagination.pageOf', { page, total: totalPages })}
        </span>
        <button
          type="button"
          className={btnClass}
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          {t('common.pagination.next')}
        </button>
      </div>
    </div>
  );
}
