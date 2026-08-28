import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fetchPlans, formatAmount, type PlanRow } from '../../shared/lib/plans';
import { PLAN_KEYS, PLAN_NAMES, type LocalePlan } from '../../shared/lib/planConstants';

export const Route = createFileRoute('/admin/plans')({
  component: AdminPlansRouteGate,
});

// Billing cleanup phase: plans/subscriptions are no longer the generation
// gate (pay-per-document, R2), so this page is gated off rather than
// deleted outright — same "comment out, don't delete" spirit as
// dashboard/billing.tsx's own gate. The full `AdminPlans` implementation
// below is left completely intact so it can be restored by simply
// removing this redirect if plans/subscriptions come back later.
function AdminPlansRouteGate() {
  const navigate = useNavigate();
  useEffect(() => {
    void navigate({ to: '/admin', replace: true });
  }, [navigate]);
  return null;
}

// Same small presentational bullet as the client Billing page's plan
// cards (src/routes/dashboard/billing.tsx) — duplicated rather than
// shared since neither file exports it, matching how the marketing
// pricing page/section each keep their own copy too.
function PlanFeature({ text, no, ai }: { text: string; no?: boolean; ai?: boolean }) {
  return (
    <li className={`clt-plan-feat-item${no ? ' no' : ai ? ' ai' : ''}`}>
      <span className="clt-plan-feat-tick" aria-hidden="true">{no ? '✕' : '✓'}</span>
      <span>{text}</span>
    </li>
  );
}

// Phase 10: read-only visibility only — no edit UI, no edge function. A
// real price change is a manual Stripe dashboard action + a manual SQL
// update to public.plans; that's simple enough not to need a feature.
// Mirrors the client Billing page's own plan cards (badge/price/features)
// rather than a plain data table, just without any action buttons.
function AdminPlans() {
  const { t } = useTranslation();
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void fetchPlans(true).then(rows => {
      setPlans(rows);
      setLoading(false);
    });
  }, []);

  const opts = { returnObjects: true } as const;

  return (
    <div className="adm-clients">
      <div className="adm-section-header">
        <h2>Plans</h2>
      </div>

      {!loading && (
        <div className="clt-plans-grid">
          {PLAN_KEYS.map(key => {
            const row = plans.find(p => p.id === key);
            if (!row) return null;
            const lp = t(`pricing.plans.${key}`, opts) as unknown as LocalePlan;
            const amount = formatAmount(row);
            return (
              <div key={key} className={`clt-plan-card${key === 'premium' ? ' clt-plan-card--featured' : ''}`}>
                <div className="clt-plan-card__badge">{lp.badge}</div>
                <h3 className="clt-plan-card__name">{PLAN_NAMES[key]}</h3>
                <div className="clt-plan-card__price">
                  <strong>{amount !== null ? `€${amount}` : lp.price}</strong>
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

                <div className="clt-plan-card__sep" />
                <p className="clt-plan-card__group">Entitlements</p>
                <ul className="clt-plan-card__flist">
                  <PlanFeature text={`Languages: ${row.allowed_languages.join(', ') || '—'}`} />
                  <PlanFeature
                    text={`Jurisdictions: ${row.fixed_jurisdictions.join(', ') || '(custom per client)'}`}
                  />
                  <PlanFeature
                    text={
                      row.choosable_jurisdiction_count > 0
                        ? `+ ${row.choosable_jurisdiction_count} client-chosen jurisdiction(s)`
                        : 'No client-chosen jurisdictions'
                    }
                  />
                </ul>

                <div className="clt-plan-card__cta" style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
                  <span className={`adm-badge adm-badge--${row.self_serve_checkout ? 'approved' : 'pending'}`}>
                    {row.self_serve_checkout ? 'Self-serve' : 'Manual onboarding'}
                  </span>
                  <span className={`adm-badge adm-badge--${row.active ? 'approved' : 'rejected'}`}>
                    {row.active ? 'Active' : 'Inactive'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
