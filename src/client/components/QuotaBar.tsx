interface Props {
  used: number;
  total: number;
}

// Single shared quota-bar component — reused by the Dashboard overview,
// Billing page, and Account page's subscription card so they all render
// the exact same visual (and threshold logic) for "used vs. total" docs.
export function QuotaBar({ used, total }: Props) {
  const pct = total > 0 ? Math.min((used / total) * 100, 100) : 0;
  const isHigh = pct >= 80;
  return (
    <div className="clt-quota-bar-track">
      <div
        className={`clt-quota-bar-fill${isHigh ? ' high' : ''}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
