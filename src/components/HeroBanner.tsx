import { Camera, Loader2, Play } from 'lucide-react';
import { COMMERCIAL_EV_TARIFF_PKR } from '../../lib/config';

export interface HeroMetrics {
  hostsOnline: number;
  feedersInOutage: number;
  sessionsThisRun: number;
  rsSavedForRiders: number;
}

interface HeroBannerProps {
  metrics: HeroMetrics;
  isConnecting: boolean;
  demoActive: boolean;
  isBusyPhoto: boolean;
  onRunDemo: () => void;
  onTryOnePhoto: () => void;
}

export function HeroBanner({
  metrics,
  isConnecting,
  demoActive,
  isBusyPhoto,
  onRunDemo,
  onTryOnePhoto,
}: HeroBannerProps) {
  const metricCards = [
    {
      label: 'Hosts online',
      value: isConnecting ? '--' : String(metrics.hostsOnline),
      tone: 'text-[var(--volti-emerald)]',
    },
    {
      label: 'Feeders in outage',
      value: isConnecting ? '--' : String(metrics.feedersInOutage),
      tone:
        !isConnecting && metrics.feedersInOutage > 0
          ? 'text-[var(--volti-crimson)]'
          : 'text-[var(--volti-ink)]',
    },
    {
      label: 'Sessions this run',
      value: isConnecting ? '--' : String(metrics.sessionsThisRun),
      tone: 'text-[var(--volti-ink)]',
    },
    {
      label: `Rs saved vs Rs ${COMMERCIAL_EV_TARIFF_PKR}/kWh public charger`,
      value: isConnecting
        ? '--'
        : `Rs ${Math.round(metrics.rsSavedForRiders).toLocaleString()}`,
      tone: 'text-[var(--volti-emerald)]',
    },
  ];

  return (
    <section
      aria-label="VOLTI overview"
      className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] p-5 sm:p-7 space-y-5"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl space-y-2">
          {isConnecting && (
            <div
              role="status"
              aria-live="polite"
              className="inline-flex min-h-[28px] items-center gap-1.5 rounded-md border border-[var(--volti-amber)]/50 bg-[var(--volti-amber)]/10 px-2.5 py-1 text-xs font-semibold text-[var(--volti-amber)]"
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>Connecting...</span>
            </div>
          )}

          <h1 className="font-display text-3xl font-extrabold tracking-tight text-[var(--volti-ink)] sm:text-4xl text-balance">
            Your roof powers their ride.
          </h1>
          <p className="text-sm leading-relaxed text-[var(--volti-ink-muted)] sm:text-base">
            Agents match e-bike riders with rooftop solar, check load-shedding, and lock a safe charging slot in seconds.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={demoActive}
            onClick={onRunDemo}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--volti-emerald-fill)] px-5 py-2.5 text-sm font-bold text-white whitespace-nowrap transition-opacity hover:opacity-95 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
          >
            <Play className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Run 3-minute demo</span>
          </button>

          <button
            type="button"
            disabled={isBusyPhoto}
            onClick={onTryOnePhoto}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] px-4 py-2.5 text-sm font-bold text-[var(--volti-ink)] whitespace-nowrap transition-colors hover:border-[var(--volti-emerald)] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-emerald)]"
          >
            <Camera className="h-4 w-4 shrink-0 text-[var(--volti-emerald)]" aria-hidden="true" />
            <span>Try one photo</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 border-t border-[var(--volti-border)] pt-4 lg:grid-cols-4">
        {metricCards.map((card) => (
          <div
            key={card.label}
            className="rounded-lg border border-[var(--volti-border)] bg-[var(--volti-bg)] px-3.5 py-3"
          >
            <p className="text-xs font-medium text-[var(--volti-ink-muted)]">
              {card.label}
            </p>
            <p className={`mt-1 font-mono-tabular text-xl font-extrabold sm:text-2xl ${card.tone}`}>
              {card.value}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
