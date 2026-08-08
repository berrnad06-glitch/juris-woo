const STEPS = [
  { title: "Choose", body: "Select the document type that matches your business need." },
  {
    title: "Fill in",
    body: "Complete the key information based on your activity and jurisdiction.",
  },
  { title: "Review", body: "Check the sensitive points, proposed clauses, and any alerts." },
  { title: "Generate", body: "Download your document and request expert review if needed." },
];

export function HowItWorksSection() {
  return (
    <section className="jw-section" id="how-it-works">
      <div className="jw-container">
        <div className="jw-section-head fade-up">
          <h2 className="jw-h2">A simple 4-step flow</h2>
          <p className="jw-h2-sub">
            The right user feeling here is clarity: choose, fill in, review, generate.
          </p>
        </div>
        <div className="jw-grid-4">
          {STEPS.map((s, i) => (
            <article
              className="jw-step-card fade-up"
              key={s.title}
              style={{ transitionDelay: `${i * 50}ms` }}
            >
              <div className="jw-step-num">{i + 1}</div>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
