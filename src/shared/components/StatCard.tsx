interface Props {
  label: string;
  value: number | string;
  icon?: string;
  variant?: 'pending' | 'review' | 'escalated' | 'delivered' | 'accent';
}

export function StatCard({ label, value, icon, variant }: Props) {
  const cls = variant ? `adm-stat adm-stat--${variant}` : 'adm-stat';
  return (
    <div className={cls}>
      {icon && <span className="adm-stat__icon">{icon}</span>}
      <span className="adm-stat__value">{value}</span>
      <span className="adm-stat__label">{label}</span>
    </div>
  );
}
