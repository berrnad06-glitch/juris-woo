import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Loader2,
  Search,
  X,
  Check,
  SlidersHorizontal,
  Sparkles,
  CheckCheck,
  RotateCcw,
  Info,
} from 'lucide-react';
import {
  MONITORING_TOPICS,
  TOPIC_CATEGORIES,
  TOPIC_METADATA_MAP,
  saveTrackedTopics,
  type MonitoringTopic,
  type TopicCategoryId,
} from '../../shared/lib/monitoring';
import { MonitoringTopicIcon } from './MonitoringTopicIcon';

interface Props {
  clientId: string;
  trackedTopics: MonitoringTopic[];
  onSaved: (topics: MonitoringTopic[]) => void;
  onClose: () => void;
}

interface CategoryCount {
  total: number;
  selected: number;
}

type CategoryCounts = Record<TopicCategoryId, CategoryCount> & {
  all: CategoryCount;
};

export function MonitoringPreferencesModal({ clientId, trackedTopics, onSaved, onClose }: Props) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<MonitoringTopic[]>(trackedTopics);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<'all' | TopicCategoryId>('all');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Handle escape key to close modal
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  function toggle(topic: MonitoringTopic) {
    setSelected(prev => (prev.includes(topic) ? prev.filter(t => t !== topic) : [...prev, topic]));
  }

  function handleSelectAllVisible(topicsToSelect: MonitoringTopic[]) {
    setSelected(prev => {
      const set = new Set(prev);
      for (const t of topicsToSelect) {
        set.add(t);
      }
      return Array.from(set);
    });
  }

  function handleDeselectAllVisible(topicsToDeselect: MonitoringTopic[]) {
    setSelected(prev => prev.filter(t => !topicsToDeselect.includes(t)));
  }

  // Filter topics based on active category & search query
  const filteredTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return MONITORING_TOPICS.filter(topic => {
      const meta = TOPIC_METADATA_MAP[topic];
      if (activeCategory !== 'all' && meta.category !== activeCategory) {
        return false;
      }
      if (!q) return true;

      const title = t(`dashboard.monitoring.topics.${topic}`).toLowerCase();
      const desc = t(`dashboard.monitoring.topicDescriptions.${topic}`, {
        defaultValue: meta.defaultDesc,
      }).toLowerCase();
      return title.includes(q) || desc.includes(q);
    });
  }, [searchQuery, activeCategory, t]);

  // Counts per category
  const categoryCounts = useMemo<CategoryCounts>(() => {
    const counts: CategoryCounts = {
      all: { total: MONITORING_TOPICS.length, selected: selected.length },
      corporate_tax: { total: 0, selected: 0 },
      tech_privacy: { total: 0, selected: 0 },
      regulation_esg: { total: 0, selected: 0 },
      trade_disputes: { total: 0, selected: 0 },
    };
    for (const cat of TOPIC_CATEGORIES) {
      const inCat = MONITORING_TOPICS.filter(topic => TOPIC_METADATA_MAP[topic].category === cat.id);
      const selectedInCat = inCat.filter(topic => selected.includes(topic));
      counts[cat.id] = { total: inCat.length, selected: selectedInCat.length };
    }
    return counts;
  }, [selected]);

  const allVisibleSelected =
    filteredTopics.length > 0 && filteredTopics.every(t => selected.includes(t));

  async function handleSave() {
    setError('');
    setSaving(true);
    const result = await saveTrackedTopics(clientId, selected);
    setSaving(false);
    if (!result.ok) {
      setError(t('dashboard.monitoring.preferencesError'));
      return;
    }
    onSaved(selected);
    onClose();
  }

  return (
    <div className="clt-modal-overlay" onClick={onClose}>
      <div
        className="clt-modal clt-pref-modal"
        onClick={e => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pref-modal-title"
      >
        {/* Modal Header */}
        <div className="clt-pref-modal__header">
          <div className="clt-pref-modal__title-group">
            <div className="clt-pref-modal__icon-badge">
              <SlidersHorizontal size={20} aria-hidden="true" />
            </div>
            <div>
              <div className="clt-pref-modal__title-row">
                <h3 id="pref-modal-title" className="clt-pref-modal__title">
                  {t('dashboard.monitoring.preferencesModalTitle')}
                </h3>
                <span className="clt-pref-modal__counter-pill">
                  {t('dashboard.monitoring.preferencesSelectedCount', {
                    count: selected.length,
                    total: MONITORING_TOPICS.length,
                  })}
                </span>
              </div>
              <p className="clt-pref-modal__sub">{t('dashboard.monitoring.preferencesModalSub')}</p>
            </div>
          </div>
          <button
            type="button"
            className="clt-modal__close"
            onClick={onClose}
            aria-label={t('dashboard.monitoring.preferencesClose')}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {/* Search and Bulk Action Bar */}
        <div className="clt-pref-modal__toolbar">
          <div className="clt-pref-search">
            <Search size={16} className="clt-pref-search__icon" aria-hidden="true" />
            <input
              type="text"
              className="clt-pref-search__input"
              placeholder={t('dashboard.monitoring.preferencesSearchPlaceholder')}
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              aria-label={t('dashboard.monitoring.preferencesSearchPlaceholder')}
            />
            {searchQuery && (
              <button
                type="button"
                className="clt-pref-search__clear"
                onClick={() => setSearchQuery('')}
                aria-label={t('dashboard.monitoring.preferencesResetSearch')}
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="clt-pref-bulk-actions">
            <button
              type="button"
              className={`clt-pref-bulk-btn ${allVisibleSelected ? 'clt-pref-bulk-btn--active' : ''}`}
              onClick={() =>
                allVisibleSelected
                  ? handleDeselectAllVisible(filteredTopics)
                  : handleSelectAllVisible(filteredTopics)
              }
              title={
                allVisibleSelected
                  ? t('dashboard.monitoring.preferencesClearAll')
                  : t('dashboard.monitoring.preferencesSelectAll')
              }
            >
              {allVisibleSelected ? (
                <>
                  <RotateCcw size={13} aria-hidden="true" />
                  <span>{t('dashboard.monitoring.preferencesClearAll')}</span>
                </>
              ) : (
                <>
                  <CheckCheck size={14} aria-hidden="true" />
                  <span>{t('dashboard.monitoring.preferencesSelectAll')}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="clt-pref-category-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === 'all'}
            className={`clt-pref-category-tab ${activeCategory === 'all' ? 'clt-pref-category-tab--active' : ''}`}
            onClick={() => setActiveCategory('all')}
          >
            <span>{t('dashboard.monitoring.preferencesFilterAll')}</span>
            <span className="clt-pref-category-tab__badge">
              {categoryCounts.all.selected}/{categoryCounts.all.total}
            </span>
          </button>
          {TOPIC_CATEGORIES.map(cat => {
            const counts = categoryCounts[cat.id] ?? { total: 0, selected: 0 };
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`clt-pref-category-tab ${isActive ? 'clt-pref-category-tab--active' : ''}`}
                onClick={() => setActiveCategory(cat.id)}
              >
                <span>{t(cat.labelKey)}</span>
                <span className="clt-pref-category-tab__badge">
                  {counts.selected}/{counts.total}
                </span>
              </button>
            );
          })}
        </div>

        {/* Topic Grid */}
        <div className="clt-pref-grid-container">
          {filteredTopics.length === 0 ? (
            <div className="clt-pref-empty">
              <Sparkles size={24} className="clt-pref-empty__icon" aria-hidden="true" />
              <p className="clt-pref-empty__title">
                {t('dashboard.monitoring.preferencesNoSearchResults')}
              </p>
              <button
                type="button"
                className="jw-btn jw-btn-outline jw-btn-sm"
                onClick={() => {
                  setSearchQuery('');
                  setActiveCategory('all');
                }}
              >
                {t('dashboard.monitoring.preferencesResetSearch')}
              </button>
            </div>
          ) : (
            <div className="clt-pref-grid">
              {filteredTopics.map(topic => {
                const meta = TOPIC_METADATA_MAP[topic];
                const isChecked = selected.includes(topic);
                const title = t(`dashboard.monitoring.topics.${topic}`);
                const description = t(`dashboard.monitoring.topicDescriptions.${topic}`, {
                  defaultValue: meta.defaultDesc,
                });

                return (
                  <div
                    key={topic}
                    role="checkbox"
                    tabIndex={0}
                    aria-checked={isChecked}
                    className={`clt-pref-card clt-pref-card--${meta.category} ${isChecked ? 'clt-pref-card--selected' : ''}`}
                    onClick={() => toggle(topic)}
                    onKeyDown={e => {
                      if (e.key === ' ' || e.key === 'Enter') {
                        e.preventDefault();
                        toggle(topic);
                      }
                    }}
                  >
                    <div className="clt-pref-card__icon-wrap">
                      <MonitoringTopicIcon topic={topic} size={18} />
                    </div>

                    <div className="clt-pref-card__content">
                      <div className="clt-pref-card__title-row">
                        <span className="clt-pref-card__title">{title}</span>
                      </div>
                      <p className="clt-pref-card__desc">{description}</p>
                    </div>

                    <div
                      className={`clt-pref-card__checkbox ${isChecked ? 'clt-pref-card__checkbox--checked' : ''}`}
                      aria-hidden="true"
                    >
                      {isChecked && <Check size={13} strokeWidth={3} />}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Tip banner */}
        <div className="clt-pref-tip">
          <Info size={15} className="clt-pref-tip__icon" aria-hidden="true" />
          <span>{t('dashboard.monitoring.preferencesTip')}</span>
        </div>

        {error && <div className="jw-auth-error">{error}</div>}

        {/* Modal Footer */}
        <div className="clt-pref-modal__footer">
          <div className="clt-pref-modal__footer-status">
            <span className="clt-pref-modal__status-dot" />
            <span>
              {t('dashboard.monitoring.preferencesActiveCount', {
                count: selected.length,
                total: MONITORING_TOPICS.length,
              })}
            </span>
          </div>

          <div className="clt-pref-modal__footer-actions">
            <button
              type="button"
              className="jw-btn jw-btn-outline jw-btn-sm"
              onClick={onClose}
              disabled={saving}
            >
              {t('dashboard.monitoring.preferencesCancel')}
            </button>
            <button
              type="button"
              className="jw-btn jw-btn-primary jw-btn-sm"
              disabled={saving}
              onClick={() => void handleSave()}
            >
              {saving ? (
                <>
                  <Loader2 size={15} className="jw-btn-spinner" aria-hidden="true" />
                  <span>{t('dashboard.monitoring.preferencesSave')}...</span>
                </>
              ) : (
                <>
                  <Check size={15} aria-hidden="true" />
                  <span>{t('dashboard.monitoring.preferencesSave')}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
