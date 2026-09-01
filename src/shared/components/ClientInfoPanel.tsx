import { useTranslation } from 'react-i18next';
import type { DocumentClient } from '../types/document';

interface Props {
  client: DocumentClient;
  // Lawyers must never see billing/quota/plan data, even for their own
  // assigned document — name + email + document fields only.
  showBilling: boolean;
}

export function ClientInfoPanel({ client, showBilling }: Props) {
  const { t } = useTranslation();
  return (
    <div className="adm-meta-block">
      <label>{t('lawyer.table.client')}</label>
      <strong>{client.name}</strong>
      <span className="adm-muted">{client.email}</span>
      {showBilling && <span className="adm-badge-plan">{client.plan ?? t('admin.clientInfo.noPlan')}</span>}
    </div>
  );
}
