// Shape-matched loading placeholder for the list-view tables (admin
// clients/lawyers/queue, client documents, lawyer cases/completed).
// `columns` describes each table's real column layout so the skeleton
// reads as "this table, loading" rather than a generic shimmering box —
// pass the same cell kinds the real rows render, in the same order.
export type SkeletonCellKind = 'stacked' | 'text' | 'text-short' | 'badge' | 'button' | 'buttons';

function SkeletonCell({ kind }: { kind: SkeletonCellKind }) {
  switch (kind) {
    case 'stacked':
      return (
        <div className="jw-skel-stack">
          <div className="jw-skel-bar" style={{ width: '65%' }} />
          <div className="jw-skel-bar jw-skel-bar--sub" style={{ width: '85%' }} />
        </div>
      );
    case 'text':
      return <div className="jw-skel-bar" style={{ width: '70%' }} />;
    case 'text-short':
      return <div className="jw-skel-bar" style={{ width: '40%' }} />;
    case 'badge':
      return <div className="jw-skel-pill" style={{ width: '84px' }} />;
    case 'button':
      return <div className="jw-skel-btn" style={{ width: '76px' }} />;
    case 'buttons':
      return (
        <div className="jw-skel-row-actions">
          <div className="jw-skel-btn" style={{ width: '56px' }} />
          <div className="jw-skel-btn" style={{ width: '56px' }} />
        </div>
      );
  }
}

export function TableSkeleton({ columns, rows = 6 }: { columns: SkeletonCellKind[]; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, i) => (
        <tr key={i} className="jw-skel-tr" aria-hidden="true">
          {columns.map((kind, j) => (
            <td key={j}>
              <SkeletonCell kind={kind} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
