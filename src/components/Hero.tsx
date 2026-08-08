import { COUNTRY_TAGS_SHORT } from "../constants/wizardOptions";
import { scrollToId } from "../hooks/useFadeUp";

const HERO_CLAUSES: Array<[string, boolean]> = [
  ["Confidentiality", true],
  ["Termination", true],
  ["Arbitration", false],
  ["GDPR", true],
  ["Exclusivity", false],
];

export function Hero() {
  return (
    <section className="jw-hero" id="top">
      <div className="jw-blob jw-blob-r" aria-hidden="true" />
      <div className="jw-blob jw-blob-l" aria-hidden="true" />
      <div className="jw-container">
        <div className="jw-hero-grid">
          <div className="fade-up">
            <span className="jw-badge">Modern legaltech • Deep blue + soft green</span>
            <h1 className="jw-h1">Generate your legal documents in just a few steps</h1>
            <p className="jw-sub">
              JurisWoo helps SMEs create contracts and everyday legal documents through a guided
              flow tailored to their business, jurisdictions, and working languages, with optional
              review by a local expert.
            </p>
            <div className="jw-cta-row">
              <button className="jw-btn jw-btn-primary" onClick={() => scrollToId("wizard")}>
                Create a document
              </button>
              <button className="jw-btn jw-btn-outline" onClick={() => scrollToId("documents")}>
                Explore templates
              </button>
            </div>
            <div className="jw-tags">
              {COUNTRY_TAGS_SHORT.map((c) => (
                <span className="jw-tag" key={c}>
                  {c}
                </span>
              ))}
            </div>
          </div>

          <div className="jw-hero-card fade-up" style={{ transitionDelay: "0.1s" }}>
            <div className="jw-hero-card-top">
              <strong>AI document assistant</strong>
              <span className="jw-chip">Step 2 of 4</span>
            </div>
            <div className="jw-hero-card-body">
              <div className="jw-progress">
                <i className="on" />
                <i className="on" />
                <i />
                <i />
              </div>
              <div className="jw-card-title">Partnership agreement</div>
              <p className="jw-card-subtitle">
                Fill in the essential information before generation.
              </p>

              <div className="jw-form-grid">
                <div className="jw-field">
                  <label className="jw-label">Main jurisdiction</label>
                  <select className="jw-select" defaultValue="France">
                    <option>France</option>
                    <option>Morocco</option>
                    <option>Spain</option>
                  </select>
                </div>
                <div className="jw-field">
                  <label className="jw-label">Document language</label>
                  <select className="jw-select" defaultValue="French + English">
                    <option>French + English</option>
                    <option>French</option>
                    <option>English</option>
                  </select>
                </div>
                <div className="jw-field">
                  <label className="jw-label">Party A</label>
                  <input className="jw-input" defaultValue="Alpha SAS" />
                </div>
                <div className="jw-field">
                  <label className="jw-label">Party B</label>
                  <input className="jw-input" defaultValue="Beta Trading LLC" />
                </div>
                <div className="jw-field full">
                  <label className="jw-label">Clauses to include</label>
                  <div className="jw-pills">
                    {HERO_CLAUSES.map(([label, active]) => (
                      <span className={`jw-pill${active ? " on" : ""}`} key={label}>
                        {label}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="jw-field full">
                  <label className="jw-label">Business context</label>
                  <textarea
                    className="jw-textarea"
                    defaultValue="B2B partnership with revenue sharing between France and Morocco."
                  />
                </div>
              </div>

              <div className="jw-hero-card-footer">
                <span className="jw-note">Outputs: DOCX • PDF • risk summary</span>
                <button
                  className="jw-btn jw-btn-primary jw-btn-sm"
                  onClick={() => scrollToId("wizard")}
                >
                  Generate
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
