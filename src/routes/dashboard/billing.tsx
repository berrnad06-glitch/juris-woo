import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { Download, ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useClientAuth } from '../../shared/context/AuthContext';
import { QuotaBar } from '../../client/components/QuotaBar';
import { EnterpriseInquiryModal } from '../../client/components/EnterpriseInquiryModal';
import { callCreateBillingPortalSession, callCreateCheckoutSession, type SelfServePlan } from '../../shared/lib/billing';
import { fetchPlans, formatAmount, type PlanRow } from '../../shared/lib/plans';
import { callListInvoices, formatInvoiceAmount, formatInvoiceDate, invoiceStatusClass, type Invoice } from '../../shared/lib/invoices';
import { PLAN_KEYS, PLAN_NAMES, type LocalePlan, type PlanKey } from '../../shared/lib/planConstants';

export const Route = createFileRoute('/dashboard/billing')({
  component: BillingRouteGate,
});

// Billing cleanup phase: subscriptions/plans are no longer required to
// generate documents (R2 made generation pay-per-document), so this page
// is gated off rather than deleted outright — same "comment out, don't
// delete" spirit as other retired-but-not-dropped pieces in this project
// (e.g. the unused document_requests columns from R3). The full
// `BillingPage` implementation below is left completely intact so it can
// be restored by simply removing this redirect if plans/subscriptions
// come back later.
function BillingRouteGate() {
  const navigate = useNavigate();
  useEffect(() => {
    void navigate({ to: '/dashboard', replace: true });
  }, [navigate]);
  return null;
}

// TanStack Router's search-param validation isn't set up for this route,
// and this is just a one-time redirect banner — reading the raw query
// string directly is simpler than adding a validateSearch schema for one
// throwaway flag.
function checkoutResultFromUrl(): 'success' | 'cancelled' | null {
  if (typeof window === 'undefined') return null;
  const v = new URLSearchParams(window.location.search).get('checkout');
  return v === 'success' || v === 'cancelled' ? v : null;
}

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

function PlanFeature({ text, no, ai }: { text: string; no?: boolean; ai?: boolean }) {
  return (
    <li className={`clt-plan-feat-item${no ? ' no' : ai ? ' ai' : ''}`}>
      <span className="clt-plan-feat-tick" aria-hidden="true">{no ? '✕' : '✓'}</span>
      <span>{text}</span>
    </li>
  );
}

function BillingPage() {
  const { t } = useTranslation();
  const { user } = useClientAuth();
  const [checkoutResult] = useState(checkoutResultFromUrl);
  const [pendingPlan, setPendingPlan] = useState<SelfServePlan | null>(null);
  const [portalPending, setPortalPending] = useState(false);
  const [actionError, setActionError] = useState('');
  const [enterpriseModalOpen, setEnterpriseModalOpen] = useState(false);
  // Real prices come from the plans table (Phase 10) — editorial copy
  // (badge, desc, feature bullets) stays static/localized.
  const [planRows, setPlanRows] = useState<PlanRow[] | null>(null);
  useEffect(() => {
    void fetchPlans().then(setPlanRows);
  }, []);

  // Real invoices, read live from Stripe — no local table (Audit 7 /
  // this phase). null = still loading; [] = loaded, genuinely none yet.
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [invoicesError, setInvoicesError] = useState('');
  useEffect(() => {
    void callListInvoices().then(result => {
      if (!result.ok) {
        setInvoicesError(result.message);
        setInvoices([]);
        return;
      }
      setInvoices(result.invoices);
    });
  }, []);

  if (!user) return null;

  const priceFor = (key: PlanKey): string | null => {
    const row = planRows?.find(r => r.id === key);
    return row ? formatAmount(row) : null;
  };

  const opts = { returnObjects: true } as const;
  const plans = PLAN_KEYS.map(k => ({
    key: k,
    name: PLAN_NAMES[k],
    locale: t(`pricing.plans.${k}`, opts) as unknown as LocalePlan,
  }));

  const currentPlanIdx = user.plan ? plans.findIndex(p => p.key === user.plan) : -1;
  // No fallback plan index for a null plan — showing e.g. Business by
  // default would falsely imply an active subscription. currentPlanEntry
  // is only defined (and only read) when user.plan is set; see the
  // no-active-plan branch below for the null case.
  const currentPlanEntry = currentPlanIdx >= 0 ? plans[currentPlanIdx]! : null;
  const currentLocale = currentPlanEntry?.locale ?? null;
  const renewalDate = user.current_period_end
    ? new Date(user.current_period_end).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
    : null;

  // Real current billing period, derived from the most recent invoice's
  // period_start/period_end (Stripe returns invoices newest-first) —
  // deliberately not a new profiles.current_period_start column, since
  // the most recent invoice already carries this without adding schema.
  // Omitted entirely (not a guessed placeholder) when there's no invoice
  // to derive it from yet.
  const latestInvoice = invoices?.[0] ?? null;
  const billingPeriodLabel = latestInvoice
    ? `Billing period: ${formatInvoiceDate(latestInvoice.periodStart)} – ${formatInvoiceDate(latestInvoice.periodEnd)}`
    : null;

  async function handleChoosePlan(plan: SelfServePlan) {
    setActionError('');
    setPendingPlan(plan);
    const result = await callCreateCheckoutSession(plan);
    setPendingPlan(null);
    if (!result.ok) {
      setActionError(result.message);
      return;
    }
    window.location.href = result.url;
  }

  async function handleManageSubscription() {
    setActionError('');
    setPortalPending(true);
    const result = await callCreateBillingPortalSession();
    setPortalPending(false);
    if (!result.ok) {
      setActionError(result.message);
      return;
    }
    window.location.href = result.url;
  }

  return (
    <div className="clt-billing">

      {checkoutResult === 'success' && (
        <div className="jw-success" style={{ marginBottom: 16 }}>
          Subscription updated. It can take a few moments for your plan and quota to refresh here — reload the
          page if you don't see the change yet.
        </div>
      )}
      {checkoutResult === 'cancelled' && (
        <div className="clt-billing-section__sub" style={{ marginBottom: 16 }}>
          Checkout was cancelled — your plan hasn't changed.
        </div>
      )}
      {actionError && (
        <div className="jw-auth-error" style={{ marginBottom: 16 }}>
          {actionError}
        </div>
      )}

      {/* Current plan */}
      <section className="clt-billing-section">
        <h2 className="clt-section-title">{t('dashboard.billing.currentPlan')}</h2>
        {!currentPlanEntry || !currentLocale ? (
          <div className="clt-plan-current">
            <div className="clt-plan-current__left">
              <div className="clt-plan-current__name">No active plan</div>
              <p className="clt-plan-current__desc">
                You don't have an active plan yet — choose one below to start generating documents.
              </p>
            </div>
          </div>
        ) : (
          <div className="clt-plan-current">
            <div className="clt-plan-current__left">
              <div className="clt-plan-current__badge">{currentLocale.badge}</div>
              <div className="clt-plan-current__name">{currentPlanEntry.name}</div>
              <div className="clt-plan-current__price">
                <span className="clt-plan-current__amount">
                  {currentPlanEntry.key === 'enterprise'
                    ? currentLocale.price
                    : priceFor(currentPlanEntry.key) !== null
                      ? `€${priceFor(currentPlanEntry.key)}`
                      : '…'}
                </span>
                {currentLocale.period && <span className="clt-plan-current__period">{currentLocale.period}</span>}
              </div>
              <p className="clt-plan-current__desc">{currentLocale.desc}</p>
              {renewalDate ? (
                <p className="clt-plan-current__renew">
                  Renews on <strong>{renewalDate}</strong>
                </p>
              ) : (
                <p className="clt-plan-current__renew">No active billing subscription yet.</p>
              )}
              {user.subscription_status && (
                <p className="clt-plan-current__renew">
                  Subscription status: <strong>{user.subscription_status}</strong>
                </p>
              )}
            </div>
            <div className="clt-plan-current__right">
              <p className="clt-plan-current__group-label">{t('pricing.groups.monitoring')}</p>
              <ul className="clt-plan-current__flist">
                {currentLocale.g1.map(f => <PlanFeature key={f} text={f} />)}
                {currentLocale.g1x.map(f => <PlanFeature key={f} text={f} no />)}
              </ul>
              <p className="clt-plan-current__group-label" style={{ marginTop: 12 }}>{t('pricing.groups.ai')}</p>
              <ul className="clt-plan-current__flist">
                {currentLocale.g2ai.map(f => <PlanFeature key={f} text={f} ai />)}
                {currentLocale.g2.map(f => <PlanFeature key={f} text={f} />)}
              </ul>
            </div>
            <div className="clt-plan-current__actions">
              <button
                className="jw-btn jw-btn-outline jw-btn-sm"
                disabled={portalPending || !user.stripe_customer_id}
                onClick={() => void handleManageSubscription()}
              >
                {portalPending ? 'Opening…' : 'Manage subscription'}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Usage this cycle */}
      <section className="clt-billing-section">
        <h2 className="clt-section-title">{t('dashboard.billing.usageThisCycle')}</h2>
        {billingPeriodLabel && <p className="clt-billing-section__sub">{billingPeriodLabel}</p>}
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
            const isCurrent = plan.key === user.plan;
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
                  <strong>
                    {isEnterprise ? lp.price : priceFor(plan.key) !== null ? `€${priceFor(plan.key)}` : '…'}
                  </strong>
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
                  {lp.g2ai.map(f => <PlanFeature key={f} text={f} ai />)}
                  {lp.g2.map(f => <PlanFeature key={f} text={f} />)}
                </ul>

                <div className="clt-plan-card__cta">
                  {isEnterprise ? (
                    <button
                      className="jw-btn jw-btn-outline jw-btn-sm clt-plan-card__cta-btn"
                      onClick={() => setEnterpriseModalOpen(true)}
                    >
                      Contact us
                    </button>
                  ) : isCurrent ? (
                    <button className="jw-btn jw-btn-outline jw-btn-sm clt-plan-card__cta-btn" disabled>
                      Current plan
                    </button>
                  ) : (
                    <button
                      className={`jw-btn jw-btn-sm clt-plan-card__cta-btn${plan.key === 'premium' ? ' jw-btn-primary' : ' jw-btn-outline'}`}
                      disabled={pendingPlan !== null}
                      onClick={() => void handleChoosePlan(plan.key as SelfServePlan)}
                    >
                      {pendingPlan === plan.key
                        ? 'Redirecting…'
                        : currentPlanIdx < 0
                          ? 'Choose'
                          : idx > currentPlanIdx
                            ? 'Upgrade'
                            : 'Downgrade'}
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

      {/* Invoice history — real Stripe invoices, no local table (Audit 7) */}
      <section className="clt-billing-section">
        <h2 className="clt-section-title">{t('dashboard.billing.invoices')}</h2>
        {invoicesError && <p className="jw-auth-error">{invoicesError}</p>}
        {invoices === null ? (
          <p className="clt-billing-section__sub">Loading invoices…</p>
        ) : invoices.length === 0 ? (
          <p className="clt-billing-section__sub">No invoices yet.</p>
        ) : (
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
                {invoices.map(inv => (
                  <tr key={inv.id}>
                    <td><code style={{ fontSize: 12 }}>{inv.number ?? inv.id}</code></td>
                    <td>{formatInvoiceDate(inv.created)}</td>
                    <td>{inv.planLabel ?? '—'}</td>
                    <td><strong>{formatInvoiceAmount(inv.amountPaid, inv.currency)}</strong></td>
                    <td>
                      <span className={`clt-status ${invoiceStatusClass(inv.status)}`}>
                        {inv.status.charAt(0).toUpperCase() + inv.status.slice(1)}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {inv.invoicePdf && (
                          <button
                            type="button"
                            className="jw-btn jw-btn-outline jw-btn-sm jw-btn-download"
                            style={{ fontSize: 12 }}
                            onClick={() => window.open(inv.invoicePdf!, '_blank', 'noopener,noreferrer')}
                          >
                            <Download size={13} className="jw-btn-download__icon" aria-hidden="true" />
                            <span>Download</span>
                          </button>
                        )}
                        {inv.hostedInvoiceUrl && (
                          <button
                            type="button"
                            className="jw-btn jw-btn-outline jw-btn-sm jw-btn-view"
                            style={{ fontSize: 12 }}
                            onClick={() => window.open(inv.hostedInvoiceUrl!, '_blank', 'noopener,noreferrer')}
                          >
                            <ExternalLink size={13} className="jw-btn-view__icon" aria-hidden="true" />
                            <span>View</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {enterpriseModalOpen && (
        <EnterpriseInquiryModal
          defaultName={user.name}
          defaultEmail={user.email}
          defaultCompany={user.company ?? ''}
          onClose={() => setEnterpriseModalOpen(false)}
        />
      )}

    </div>
  );
}
