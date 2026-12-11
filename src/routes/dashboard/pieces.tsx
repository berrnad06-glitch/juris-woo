import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldCheck, ArrowRight, FileCheck2, Sparkles, Upload, Clock, HelpCircle } from 'lucide-react';
import {
  RESIDENCE_CATEGORIES,
  requiredDocsFor,
  type DocSource,
  type ResidenceCategory,
} from '../../shared/lib/requiredDocs';

export const Route = createFileRoute('/dashboard/pieces')({
  component: RequiredDocsPage,
});

// The client's model groups this page by residence situation, not by legal
// form: "ce qu'il faut fournir selon votre résidence et votre nationalité".
const ICONS: Record<DocSource, typeof FileCheck2> = {
  generated: Sparkles,
  byJurisWoo: Sparkles,
  toProvide: Upload,
  uploadOrJurisWoo: Upload,
  dependsOnOffice: HelpCircle,
  later: Clock,
  optional: HelpCircle,
};

// Which pieces the client has to go and find. The rest are produced or
// obtained for them, so they read as reassurance rather than homework.
const CLIENT_SUPPLIED: DocSource[] = ['toProvide', 'uploadOrJurisWoo', 'dependsOnOffice', 'later'];

function RequiredDocsPage() {
  const { t } = useTranslation();
  const [category, setCategory] = useState<ResidenceCategory>('res');

  const docs = requiredDocsFor(category);

  return (
    <div className="clt-dashboard">
      <section className="clt-section">
        <div className="clt-section-header">
          <h2 className="clt-section-title">
            <ShieldCheck size={16} className="clt-section-title-icon" aria-hidden="true" />
            <span>{t('dashboard.pieces.title')}</span>
          </h2>
        </div>
        <p className="clt-pieces-intro">{t('dashboard.pieces.intro')}</p>

        <div className="clt-pieces-tabs" role="tablist" aria-label={t('dashboard.pieces.pickCategory')}>
          {RESIDENCE_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              role="tab"
              aria-selected={c === category}
              className={`clt-pieces-tab${c === category ? ' is-active' : ''}`}
              onClick={() => setCategory(c)}
            >
              {t(`dashboard.pieces.catShort.${c}`)}
            </button>
          ))}
        </div>

        <div className="clt-pieces-cat">
          <span className="clt-pieces-cat__label">{t(`dashboard.pieces.cat.${category}`)}</span>
          <p className="clt-pieces-cat__note">{t(`dashboard.pieces.catNote.${category}`)}</p>
        </div>

        <ul className="clt-pieces-list">
          {docs.map((d) => {
            const Icon = ICONS[d.source];
            const mine = CLIENT_SUPPLIED.includes(d.source);
            return (
              <li key={`${category}-${d.name}`} className="clt-pieces-item">
                <span className="clt-pieces-item__icon" aria-hidden="true">
                  <Icon size={16} />
                </span>
                <div className="clt-pieces-item__body">
                  <span className="clt-pieces-item__name">{d.name}</span>
                  <span className="clt-pieces-item__desc">{d.description}</span>
                </div>
                <span className={`clt-pieces-badge${mine ? '' : ' is-auto'}`}>
                  {t(`dashboard.pieces.source.${d.source}`)}
                </span>
              </li>
            );
          })}
        </ul>

        <p className="clt-pieces-note">{t('dashboard.pieces.note')}</p>

        <Link to="/dashboard/company" className="jw-btn jw-btn-primary jw-btn-sm" style={{ marginTop: 6 }}>
          <span>{t('dashboard.pieces.startCta')}</span>
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </section>
    </div>
  );
}
