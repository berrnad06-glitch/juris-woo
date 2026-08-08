import { DOC_CARDS } from "../constants/wizardOptions";
import { scrollToId } from "../hooks/useFadeUp";

export function DocumentsSection() {
  return (
    <section className="jw-section" id="documents">
      <div className="jw-container">
        <div className="jw-section-head fade-up">
          <h2 className="jw-h2">The most useful documents for SMEs</h2>
          <p className="jw-h2-sub">
            Start from a template that already matches how small and mid-sized businesses actually
            trade, hire, and partner across borders.
          </p>
        </div>
        <div className="jw-grid-4">
          {DOC_CARDS.map((card, i) => (
            <article
              className="jw-doc-card fade-up"
              key={card.title}
              style={{ transitionDelay: `${i * 50}ms` }}
            >
              <b>{card.title}</b>
              <p>{card.desc}</p>
              <a
                className="jw-link-accent"
                href="#wizard"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToId("wizard");
                }}
              >
                Use this template
              </a>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
