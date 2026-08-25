import type { DocStatus } from '../types/document';

const labels: Record<DocStatus, string> = {
  received: 'Received',
  generating: 'Generating',
  generated: 'Generated',
  submitted: 'Submitted',
  pending_review: 'Pending review',
  in_review: 'In review',
  approved: 'Approved',
  rejected: 'Rejected',
  escalated: 'Escalated',
  delivered: 'Delivered',
};

interface Props {
  status: DocStatus;
}

export function StatusBadge({ status }: Props) {
  return <span className={`adm-badge adm-badge--${status.replace('_', '-')}`}>{labels[status]}</span>;
}
