import { useTranslation } from 'react-i18next';
import type { DocStatus } from '../types/document';

interface Props {
  status: DocStatus;
}

export function StatusBadge({ status }: Props) {
  const { t } = useTranslation();
  return <span className={`adm-badge adm-badge--${status.replace('_', '-')}`}>{t(`dashboard.status.${status}`)}</span>;
}
