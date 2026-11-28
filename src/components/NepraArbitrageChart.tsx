import { useEffect, useState } from 'react';
import { useVoltiPreferences } from '../contexts/VoltiPreferencesContext';

interface NepraArbitrageChartProps {
  voltiRatePkr: number;
  hostName: string;
}

const NEPRA_RATE = 8.13;
const COMMERCIAL_RATE = 42.0;

export function NepraArbitrageChart({
  voltiRatePkr,
  hostName,
}: NepraArbitrageChartProps) {
  const { t } = useVoltiPreferences();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  const maxAxis = Math.max(48, Math.ceil((voltiRatePkr + 6) / 5) * 5);
  const svgW = 540;
  const svgH = 270;
  const baselineY = 220;
  const maxBarH = 148;

  const hostGainPct = Math.round(((voltiRatePkr - NEPRA_RATE) / NEPRA_RATE) * 100);
  const riderSavingsPct = Math.round(
    ((COMMERCIAL_RATE - voltiRatePkr) / COMMERCIAL_RATE) * 100,
  );
  const commercialMarkupPct = Math.round(
    ((COMMERCIAL_RATE - NEPRA_RATE) / NEPRA_RATE) * 100,
  );

  const bars = [
    {
      id: 'nepra',
      label: t.barNepraLabel,
      rate: NEPRA_RATE,
      fill: '#64748b',
      chipText: '0% Baseline',
      chipSub: null as string | null,
      chipColor: '#94a3b8',
      x: 52,
    },
    {
      id: 'volti',
      label: t.barVoltiLabel,
      rate: voltiRatePkr,
      fill: '#10b981',
      chipText: `${hostGainPct >= 0 ? '+' : ''}${hostGainPct}% ${t.hostGainChip}`,
      chipSub: `${riderSavingsPct}% ${t.riderSavingsChip}`,
      chipColor: '#10b981',
      x: 215,
    },
    {
      id: 'commercial',
      label: t.barCommercialLabel,
      rate: COMMERCIAL_RATE,
      fill: '#f59e0b',
      chipText: `+${commercialMarkupPct}% ${t.gridMarkupChip}`,
      chipSub: null as string | null,
      chipColor: '#f59e0b',
      x: 378,
    },
  ];

  const barWidth = 108;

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
          <p className="mt-0.5 text-xs text-[var(--volti-ink-muted)]">
            {hostName} · {t.nepraChartSubtitle}
          </p>
        </div>
        <span className="font-mono-tabular text-xs font-bold text-[var(--volti-emerald)]">
          Rs {voltiRatePkr.toFixed(2)}/kWh
        </span>
      </div>

      <div className="w-full overflow-hidden rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-3">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="h-64 w-full"
          role="img"
          aria-label={`Comparison bar chart: NEPRA Rs ${NEPRA_RATE}, Volti Rs ${voltiRatePkr.toFixed(2)}, Commercial Rs ${COMMERCIAL_RATE}`}
        >
          {/* Reference horizontal lines */}
          {[0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = baselineY - maxBarH * ratio;
            return (
              <line
                key={ratio}
                x1="28"
                y1={y}
                x2={svgW - 24}
                y2={y}
                stroke="currentColor"
                strokeOpacity="0.09"
                strokeDasharray="3 4"
              />
            );
          })}

          {/* Baseline */}
          <line
            x1="28"
            y1={baselineY}
            x2={svgW - 24}
            y2={baselineY}
            stroke="currentColor"
            strokeOpacity="0.28"
            strokeWidth="1.5"
          />

          {bars.map((bar, index) => {
            const targetH = Math.max(12, (bar.rate / maxAxis) * maxBarH);
            const barTopY = baselineY - targetH;
            const centerX = bar.x + barWidth / 2;

            return (
              <g key={bar.id}>
                {/* Derived percentage chip above the bar */}
                <text
                  x={centerX}
                  y={Math.max(18, barTopY - (bar.chipSub ? 38 : 24))}
                  textAnchor="middle"
                  fill={bar.chipColor}
                  fontSize="11"
                  fontWeight="700"
                >
                  {bar.chipText}
                </text>
                {bar.chipSub && (
                  <text
                    x={centerX}
                    y={Math.max(30, barTopY - 24)}
                    textAnchor="middle"
                    fill="currentColor"
                    fillOpacity="0.72"
                    fontSize="10"
                    fontWeight="600"
                  >
                    {bar.chipSub}
                  </text>
                )}

                {/* PKR value readout */}
                <text
                  x={centerX}
                  y={Math.max(44, barTopY - 8)}
                  textAnchor="middle"
                  fill="currentColor"
                  fontSize="13"
                  fontWeight="800"
                  className="font-mono-tabular"
                >
                  Rs {bar.rate.toFixed(2)}
                </text>

                {/* Animated growing bar (compositor-only transform: scaleY from baseline) */}
                <g
                  style={{
                    transformOrigin: `${centerX}px ${baselineY}px`,
                    transform: mounted ? 'scaleY(1)' : 'scaleY(0.02)',
                    transition: `transform 680ms cubic-bezier(0.16, 1, 0.3, 1) ${index * 110}ms`,
                  }}
                >
                  <rect
                    x={bar.x}
                    y={barTopY}
                    width={barWidth}
                    height={targetH}
                    rx="8"
                    fill={bar.fill}
                    fillOpacity={bar.id === 'volti' ? '0.95' : '0.82'}
                  />
                </g>

                {/* X-axis label */}
                <text
                  x={centerX}
                  y={baselineY + 22}
                  textAnchor="middle"
                  fill="currentColor"
                  fontSize="11.5"
                  fontWeight="700"
                >
                  {bar.label}
                </text>
                <text
                  x={centerX}
                  y={baselineY + 38}
                  textAnchor="middle"
                  fill="currentColor"
                  fillOpacity="0.6"
                  fontSize="10"
                >
                  per kWh
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
