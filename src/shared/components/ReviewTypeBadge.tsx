import { useTranslation } from 'react-i18next';
import type { ReviewType } from '../types/document';

interface Props {
  reviewType: ReviewType;
}

// 'included' is the default and renders nothing — only the two exceptions
// to normal lawyer-review routing need a visual flag for Admin.
export function ReviewTypeBadge({ reviewType }: Props) {
  const { t } = useTranslation();
  if (reviewType === 'none') {
    return <span className="adm-badge-review-type adm-badge-review-type--none">{t('admin.reviewType.none')}</span>;
  }
  if (reviewType === 'extra_requested') {
    return (
      <span className="adm-badge-review-type adm-badge-review-type--extra-requested">
        {t('admin.reviewType.extraRequested')}
      </span>
    );
  }
  return null;
}
