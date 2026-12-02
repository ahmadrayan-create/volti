import { AlertTriangle, Loader2, ShieldAlert, ZapOff } from 'lucide-react';
import { useVoltiPreferences } from '../contexts/VoltiPreferencesContext';

interface ChaosSimulatorButtonProps {
  canTriggerChaos: boolean;
  isBusy: boolean;
  feederStatus?: string | null;
  onTriggerFeederOutage: () => void;
  onTriggerHostFault: () => void;
}

export function ChaosSimulatorButton({
  canTriggerChaos,
  isBusy,
  feederStatus,
  onTriggerFeederOutage,
  onTriggerHostFault,
}: ChaosSimulatorButtonProps) {
  const { t } = useVoltiPreferences();
  const feederTripped = feederStatus === 'scheduled_outage';

  return (
    <section
      aria-label={t.chaosTitle}
      className="rounded-xl border border-[var(--volti-crimson)]/45 bg-[var(--volti-surface)] p-5 sm:p-6 space-y-4"
    >
      <div className="space-y-1.5">
        <p className="text-xs font-bold text-[var(--volti-crimson)]">
          {t.chaosKicker}
        </p>
        <h2 className="font-display text-lg font-bold text-[var(--volti-ink)]">
          {t.chaosTitle}
        </h2>
        <p className="text-xs leading-relaxed text-[var(--volti-ink-muted)]">
          {t.chaosDesc}
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          disabled={!canTriggerChaos || isBusy}
          onClick={onTriggerFeederOutage}
          className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--volti-crimson-fill)] px-4 py-3 text-sm font-bold text-white transition-opacity hover:opacity-95 disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-crimson)]"
        >
          {isBusy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>{t.evaluatingOutage}</span>
            </>
          ) : (
            <>
              <ZapOff className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t.simulateOutageBtn}</span>
            </>
          )}
        </button>

        <button
          type="button"
          disabled={!canTriggerChaos || isBusy}
          onClick={onTriggerHostFault}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[var(--volti-amber)] bg-[var(--volti-amber)]/10 px-4 py-3 text-xs font-bold text-[var(--volti-amber)] transition-colors hover:bg-[var(--volti-amber)]/20 disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--volti-amber)]"
        >
          <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t.simulateFaultBtn}</span>
        </button>
      </div>

      <p className="flex items-center gap-1.5 text-xs text-[var(--volti-ink-muted)]">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[var(--volti-amber)]" aria-hidden="true" />
        <span>
          {feederTripped && canTriggerChaos
            ? 'Feeder set to outage via POST /api/chaos-trip — 3s GET /api/watchdog scan will evaluate Agent 3 recovery.'
            : canTriggerChaos
              ? t.chaosActiveHint
              : t.chaosLockedHint}
        </span>
      </p>
    </section>
  );
}
