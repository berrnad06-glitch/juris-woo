import { COUNTRY_TAGS_LONG } from "../constants/wizardOptions";

export function InternationalSection() {
  return (
    <section className="jw-section" id="international">
      <div className="jw-container">
        <div className="jw-gradient-box fade-up">
          <h2 className="jw-h2">Built for cross-border operations</h2>
          <p>
            JurisWoo can become a real operational layer between self-service document generation
            and a network of local experts. In my view, that is what can differentiate you in a
            lasting way.
          </p>
          <div className="jw-tags" style={{ marginTop: 18 }}>
            {COUNTRY_TAGS_LONG.map((c) => (
              <span className="jw-tag jw-tag-strong" key={c}>
                {c}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
