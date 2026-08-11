import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useClientAuth } from '../../client/context/ClientAuthContext';

export const Route = createFileRoute('/dashboard/billing')({
  component: BillingPage,
});

type PlanKey = 'essential' | 'business' | 'premium' | 'enterprise';
const PLAN_KEYS: PlanKey[] = ['essential', 'business', 'premium', 'enterprise'];
type LocalePlan = { badge: string; name: string; price: string; period: string; desc: string; g1: string[]; g1x: string[]; g2: string[]; cta: string };

const PLAN_NAMES: Record<PlanKey, string> = {
  essential: 'Essential',
  business: 'Business',
  premium: 'Premium',
  enterprise: 'Enterprise',
};

const ADDONS = [
  { label: 'Additional standard document', price: '€19', icon: '📄' },
  { label: 'Additional premium document', price: '€49', icon: '⭐' },
  { label: '5-standard document pack', price: '€79', icon: '📦' },
  { label: '3-premium document pack', price: '€129', icon: '💎' },
  { label: 'Expert review', price: '€90', icon: '⚖' },
  { label: 'Express processing', price: '€39', icon: '⚡' },
  { label: 'Additional jurisdiction', price: '€25', icon: '🌍' },
  { label: 'Bilingual output', price: '€15', icon: '🌐' },
];

const MOCK_INVOICES = [
  { id: 'INV-2026-008', date: '2026-08-01', amount: '€149.00', status: 'Paid', plan: 'Business' },
  { id: 'INV-2026-007', date: '2026-07-01', amount: '€149.00', status: 'Paid', plan: 'Business' },
  { id: 'INV-2026-006', date: '2026-06-01', amount: '€149.00', status: 'Paid', plan: 'Business' },
];

function QuotaBar({ used, total }: { used: number; total: number }) {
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

function PlanFeature({ text, no }: { text: string; no?: boolean }) {
  return (
    <li className={`clt-plan-feat-item${no ? ' no' : ''}`}>
      <span className="clt-plan-feat-tick" aria-hidden="true">{no ? '✕' : '✓'}</span>
      <span>{text}</span>
    </li>
  );
}

function BillingPage() {
  const { t } = useTranslation();
  const { user } = useClientAuth();

  if (!user) return null;

  const opts = { returnObjects: true } as const;
  const plans = PLAN_KEYS.map(k => ({
    key: k,
    name: PLAN_NAMES[k],
    locale: t(`pricing.plans.${k}`, opts) as unknown as LocalePlan,
  }));

  const currentPlanIdx = plans.findIndex(p => p.name === user.plan);
  const currentPlanEntry = plans[currentPlanIdx < 0 ? 1 : currentPlanIdx]!;
  const currentLocale = currentPlanEntry.locale;
  const renewalDate = 'September 1, 2026';

  return (
    <div className="clt-billing">

      {/* Current plan */}
      <section className="clt-billing-section">
        <h2 className="clt-section-title">{t('dashboard.billing.currentPlan')}</h2>
        <div className="clt-plan-current">
          <div className="clt-plan-current__left">
            <div className="clt-plan-current__badge">{currentLocale.badge}</div>
            <div className="clt-plan-current__name">{currentPlanEntry.name}</div>
            <div className="clt-plan-current__price">
              <span className="clt-plan-current__amount">
                {currentPlanEntry.key === 'enterprise' ? currentLocale.price : `€${currentLocale.price}`}
              </span>
              {currentLocale.period && <span className="clt-plan-current__period">{currentLocale.period}</span>}
            </div>
            <p className="clt-plan-current__desc">{currentLocale.desc}</p>
            <p className="clt-plan-current__renew">
              Renews on <strong>{renewalDate}</strong>
            </p>
          </div>
          <div className="clt-plan-current__right">
            <p className="clt-plan-current__group-label">{t('pricing.groups.monitoring')}</p>
            <ul className="clt-plan-current__flist">
              {currentLocale.g1.map(f => <PlanFeature key={f} text={f} />)}
              {currentLocale.g1x.map(f => <PlanFeature key={f} text={f} no />)}
            </ul>
            <p className="clt-plan-current__group-label" style={{ marginTop: 12 }}>{t('pricing.groups.ai')}</p>
            <ul className="clt-plan-current__flist">
              {currentLocale.g2.map(f => <PlanFeature key={f} text={f} />)}
            </ul>
          </div>
          <div className="clt-plan-current__actions">
            <button className="jw-btn jw-btn-outline jw-btn-sm">Cancel plan</button>
          </div>
        </div>
      </section>

      {/* Usage this cycle */}
      <section className="clt-billing-section">
        <h2 className="clt-section-title">{t('dashboard.billing.usageThisCycle')}</h2>
        <p className="clt-billing-section__sub">Billing period: August 2026</p>
        <div className="clt-quota-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <div className="clt-quota-card">
            <div className="clt-quota-card__header">
              <span className="clt-quota-card__label">{t('dashboard.quota.standard')}</span>
              <span className="clt-quota-card__count">
                {user.docs_used_standard} {t('dashboard.quota.of')} {user.docs_quota_standard}
              </span>
            </div>
            <QuotaBar used={user.docs_used_standard} total={user.docs_quota_standard} />
            <span className="clt-quota-card__sub">
              {user.docs_quota_standard - user.docs_used_standard} remaining this cycle
            </span>
          </div>
          <div className="clt-quota-card">
            <div className="clt-quota-card__header">
              <span className="clt-quota-card__label">{t('dashboard.quota.premium')}</span>
              <span className="clt-quota-card__count">
                {user.docs_used_premium} {t('dashboard.quota.of')} {user.docs_quota_premium}
              </span>
            </div>
            <QuotaBar used={user.docs_used_premium} total={user.docs_quota_premium} />
            <span className="clt-quota-card__sub">
              {user.docs_quota_premium - user.docs_used_premium} remaining this cycle
            </span>
          </div>
        </div>
      </section>

      {/* Upgrade plan */}
      <section className="clt-billing-section">
        <h2 className="clt-section-title">{t('dashboard.billing.changePlan')}</h2>
        <p className="clt-billing-section__sub">
          Compare plans and upgrade or downgrade at any time. Changes take effect at the next billing cycle.
        </p>
        <div className="clt-plans-grid">
          {plans.map((plan, idx) => {
            const isCurrent = plan.name === user.plan;
            const lp = plan.locale;
            const isEnterprise = plan.key === 'enterprise';
            return (
              <div
                key={plan.key}
                className={`clt-plan-card${isCurrent ? ' clt-plan-card--current' : ''}${plan.key === 'premium' ? ' clt-plan-card--featured' : ''}`}
              >
                {isCurrent && <span className="clt-plan-card__current-tag">Current plan</span>}
                {!isCurrent && plan.key === 'premium' && <span className="clt-plan-card__badge-tag">{t('pricing.recommended')}</span>}
                <div className="clt-plan-card__badge">{lp.badge}</div>
                <h3 className="clt-plan-card__name">{plan.name}</h3>
                <div className="clt-plan-card__price">
                  <strong>{isEnterprise ? lp.price : `€${lp.price}`}</strong>
                  {lp.period && <span>{lp.period}</span>}
                </div>
                <p className="clt-plan-card__desc">{lp.desc}</p>

                <div className="clt-plan-card__sep" />
                <p className="clt-plan-card__group">{t('pricing.groups.monitoring')}</p>
                <ul className="clt-plan-card__flist">
                  {lp.g1.map(f => <PlanFeature key={f} text={f} />)}
                  {lp.g1x.map(f => <PlanFeature key={f} text={f} no />)}
                </ul>

                <div className="clt-plan-card__sep" />
                <p className="clt-plan-card__group">{t('pricing.groups.ai')}</p>
                <ul className="clt-plan-card__flist">
                  {lp.g2.map(f => <PlanFeature key={f} text={f} />)}
                </ul>

                <div className="clt-plan-card__cta">
                  {isEnterprise ? (
                    <a href="mailto:global@juriswoo.com" className="jw-btn jw-btn-outline jw-btn-sm clt-plan-card__cta-btn">
                      Contact us
                    </a>
                  ) : isCurrent ? (
                    <button className="jw-btn jw-btn-outline jw-btn-sm clt-plan-card__cta-btn" disabled>
                      Current plan
                    </button>
                  ) : (
                    <button className={`jw-btn jw-btn-sm clt-plan-card__cta-btn${plan.key === 'premium' ? ' jw-btn-primary' : ' jw-btn-outline'}`}>
                      {idx > (currentPlanIdx < 0 ? 1 : currentPlanIdx) ? 'Upgrade' : 'Downgrade'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Add-ons */}
      <section className="clt-billing-section">
        <h2 className="clt-section-title">{t('dashboard.billing.addons')}</h2>
        <p className="clt-billing-section__sub">
          Purchase extras without changing your plan. Add-ons are billed immediately.
        </p>
        <div className="clt-addons-grid">
          {ADDONS.map(addon => (
            <div key={addon.label} className="clt-addon-card">
              <span className="clt-addon-card__icon">{addon.icon}</span>
              <div className="clt-addon-card__body">
                <span className="clt-addon-card__label">{addon.label}</span>
                <span className="clt-addon-card__price">{addon.price}</span>
              </div>
              <button className="jw-btn jw-btn-outline jw-btn-sm">Add</button>
            </div>
          ))}
        </div>
      </section>

      {/* Invoice history */}
      <section className="clt-billing-section">
        <h2 className="clt-section-title">{t('dashboard.billing.invoices')}</h2>
        <div className="clt-table-wrap">
          <table className="clt-table">
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Date</th>
                <th>Plan</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {MOCK_INVOICES.map(inv => (
                <tr key={inv.id}>
                  <td><code style={{ fontSize: 12 }}>{inv.id}</code></td>
                  <td>{new Date(inv.date).toLocaleDateString()}</td>
                  <td>{inv.plan}</td>
                  <td><strong>{inv.amount}</strong></td>
                  <td><span className="clt-status clt-status--delivered">{inv.status}</span></td>
                  <td>
                    <button className="jw-btn jw-btn-outline jw-btn-sm" style={{ fontSize: 12 }}>
                      Download
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

    </div>
  );
}
