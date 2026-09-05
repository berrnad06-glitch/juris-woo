interface Props {
  icon?: string | undefined;
  title: string;
  body?: string | undefined;
}

export function EmptyState({ icon = '📭', title, body }: Props) {
  return (
    <div className="adm-empty">
      <span className="adm-empty__icon">{icon}</span>
      <p className="adm-empty__title">{title}</p>
      {body && <p className="adm-empty__body">{body}</p>}
    </div>
  );
}
