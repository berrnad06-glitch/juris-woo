import { useTranslation } from 'react-i18next';
import type { DocStatus, ReviewType } from '../../shared/types/document';

interface Props {
  status: DocStatus;
  reviewType: ReviewType;
}

type NodeState = 'done' | 'current' | 'upcoming';

// Client-facing, fixed-stage timeline — distinct from
// shared/components/StatusHistoryTimeline.tsx, which is an internal
// admin/lawyer audit-trail dump of every status_history entry. This renders
// the prototype's 3-4 node stepper instead, driven by the document's current
// status + review_type rather than the raw history array.
const PAST_GENERATION: DocStatus[] = [
  'submitted', 'pending_review', 'in_review', 'escalated', 'generated', 'approved', 'rejected', 'delivered',
];
const IN_REVIEW_STAGE: DocStatus[] = ['submitted', 'pending_review', 'in_review', 'escalated'];

export function ClientStatusTimeline({ status, reviewType }: Props) {
  const { t } = useTranslation();

  const generationState: NodeState = PAST_GENERATION.includes(status) ? 'done' : 'current';

  const nodes: { key: string; title: string; subtitle: string; state: NodeState }[] = [
    {
      key: 'questionnaire',
      title: t('clientTimeline.questionnaire.title'),
      subtitle: t('clientTimeline.questionnaire.subtitle'),
      state: 'done',
    },
    {
      key: 'generation',
      title: t('clientTimeline.generation.title'),
      subtitle: t('clientTimeline.generation.subtitle'),
      state: generationState,
    },
  ];

  if (reviewType === 'none') {
    nodes.push({
      key: 'validation',
      title: t('clientTimeline.validation.title'),
      subtitle: t('clientTimeline.validation.subtitle'),
      state: status === 'delivered' ? 'done' : status === 'generated' || status === 'submitted' ? 'current' : 'upcoming',
    });
  } else {
    nodes.push({
      key: 'verification',
      title:
        reviewType === 'extra_requested'
          ? t('clientTimeline.verification.titleExtra')
          : t('clientTimeline.verification.title'),
      subtitle:
        reviewType === 'extra_requested'
          ? t('clientTimeline.verification.subtitleExtra')
          : t('clientTimeline.verification.subtitle'),
      state:
        status === 'approved' || status === 'rejected' || status === 'delivered'
          ? 'done'
          : IN_REVIEW_STAGE.includes(status)
            ? 'current'
            : 'upcoming',
    });
    nodes.push({
      key: 'validation',
      title: t('clientTimeline.validation.title'),
      subtitle: t('clientTimeline.validation.subtitle'),
      state: status === 'delivered' ? 'done' : status === 'approved' ? 'current' : 'upcoming',
    });
  }

  return (
    <div className="jw-timeline">
      {nodes.map((node) => (
        <div className={`jw-timeline-node ${node.state}`} key={node.key}>
          <span className="jw-timeline-dot" aria-hidden="true" />
          <div>
            <b>{node.title}</b>
            <span>{node.subtitle}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
