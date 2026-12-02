import {
  COMMERCIAL_EV_TARIFF_PKR,
  HOST_SHARE_RATE,
  NEPRA_NET_BILLING_PKR,
} from '../../lib/config';
import { useVoltiPreferences } from '../contexts/VoltiPreferencesContext';

interface NepraArbitrageChartProps {
  voltiRatePkr: number;
  hostName: string;
}

export function NepraArbitrageChart({
  voltiRatePkr,
  hostName,
}: NepraArbitrageChartProps) {
  const { t } = useVoltiPreferences();
  const hostNetPkr = Number((voltiRatePkr * HOST_SHARE_RATE).toFixed(2));
  const riderSavedPkr = Number(
    Math.max(0, COMMERCIAL_EV_TARIFF_PKR - voltiRatePkr).toFixed(2),
  );
  const maxScale = Math.max(100, COMMERCIAL_EV_TARIFF_PKR + 10);

  const bars = [
    {
      label: 'NEPRA Buyback',
      value: NEPRA_NET_BILLING_PKR,
      color: '#64748b',
      sub: 'DISCO Net-Billing',
    },
    {
      label: `Host Net (${Math.round(HOST_SHARE_RATE * 100)}%)`,
      value: hostNetPkr,
      color: '#10b981',
      sub: hostName.split('—')[0].trim(),
    },
    {
      label: 'VOLTI EV Tariff',
      value: voltiRatePkr,
      color: '#059669',
      sub: 'Rider Pays',
    },
    {
      label: 'Public EV charger retail (reported, Nov 2026)',
      value: COMMERCIAL_EV_TARIFF_PKR,
      color: '#f59e0b',
      sub: 'Commercial Fast',
    },
  ];

  return (
    <section
      aria-label={t.nepraChartTitle}
      className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--volti-border)] pb-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[var(--volti-ink)]">
            {t.nepraChartTitle}
          </h2>
          <p className="text-xs text-[var(--volti-ink-muted)]">
            {t.nepraChartSubtitle}
          </p>
        </div>
        <span className="font-mono-tabular text-xs font-bold text-[var(--volti-emerald)]">
          Rider saves Rs {riderSavedPkr.toFixed(0)}/kWh
        </span>
      </div>

      <div className="space-y-3">
        {bars.map((bar) => {
          const widthPct = Math.min(100, Math.max(6, (bar.value / maxScale) * 100));
          return (
            <div key={bar.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--volti-ink)]">
                  {bar.label}{' '}
                  <span className="font-normal text-[var(--volti-ink-muted)]">
                    · {bar.sub}
                  </span>
                </span>
                <span className="font-mono-tabular font-bold text-[var(--volti-ink)]">
                  Rs {bar.value.toFixed(2)}/kWh
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-md bg-[var(--volti-surface-alt)]">
                <div
                  className="h-full rounded-md transition-all duration-200"
                  style={{ width: `${widthPct}%`, backgroundColor: bar.color }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-[var(--volti-ink-muted)]">
        {t.nepraChartFootnote}
      </p>
    </section>
  );
}
