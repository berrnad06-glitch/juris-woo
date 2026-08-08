const PANELS = [
  {
    icon: "AI",
    title: "Smart questionnaire",
    body: "Fields adapt based on the document type, language, B2B/B2C relationship, and target jurisdiction.",
  },
  {
    icon: "🌍",
    title: "Cross-border logic",
    body: "A single experience for multiple markets, multiple languages, and multiple everyday legal needs.",
  },
  {
    icon: "✓",
    title: "Expert escalation",
    body: "When a case goes beyond self-service, the client can request human review or local adaptation.",
  },
];

export function WhySection() {
  return (
    <section className="jw-section" id="why">
      <div className="jw-container">
        <div className="jw-section-head fade-up">
          <h2 className="jw-h2">Why JurisWoo</h2>
          <p className="jw-h2-sub">
            Guided drafting, cross-border awareness, and a human safety net when the stakes rise.
          </p>
        </div>
        <div className="jw-grid-3">
          {PANELS.map((p, i) => (
            <article
              className="jw-panel fade-up"
              key={p.title}
              style={{ transitionDelay: `${i * 50}ms` }}
            >
              <div className="jw-panel-icon">{p.icon}</div>
              <h3>{p.title}</h3>
              <p>{p.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
