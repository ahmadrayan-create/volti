import { ShieldAlert, Loader2, ZapOff } from 'lucide-react';
import type { EscrowSession, SolarHostWithFeeder } from '../../lib/types';
import { useVoltiPreferences } from '../contexts/VoltiPreferencesContext';

interface ChaosSimulatorButtonProps {
  session: EscrowSession | null;
  host: SolarHostWithFeeder | null;
  isBusy: boolean;
  onSimulateFeederOutage: () => void;
  onSimulateHostFault: () => void;
}

export function ChaosSimulatorButton({
  session,
  host,
  isBusy,
  onSimulateFeederOutage,
  onSimulateHostFault,
}: ChaosSimulatorButtonProps) {
  const { t, language } = useVoltiPreferences();
  const isActive = session?.status === 'active';

  return (
    <div
      dir={language === 'ur' ? 'rtl' : 'ltr'}
      className="flex flex-col justify-between rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] p-5 sm:p-6 space-y-5"
    >
      <div className="space-y-3">
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--volti-crimson)]">
          {t.chaosKicker}
        </p>
        <h2 className="font-display text-lg font-bold text-[var(--volti-ink)]">
          {t.chaosTitle}
        </h2>
        <p className="text-sm text-[var(--volti-ink-muted)] leading-relaxed">
          <span className="font-mono-tabular font-semibold text-[var(--volti-ink)]">
            {host?.feeder_code ?? 'MEPCO-F14'}
          </span>{' '}
          — {t.chaosDesc}
        </p>
      </div>

      <div className="space-y-3 border-t border-[var(--volti-border)] pt-4">
        <button
          type="button"
          disabled={!isActive || isBusy}
          onClick={onSimulateFeederOutage}
          aria-label={t.simulateOutageBtn}
          className={`inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-extrabold transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--volti-crimson)] focus-visible:ring-offset-2 ${
            isActive && !isBusy
              ? 'bg-red-600 text-white hover:bg-red-700 active:scale-[0.98]'
              : 'border border-[var(--volti-crimson)]/40 bg-[var(--volti-surface-alt)] text-[var(--volti-ink-muted)] opacity-55 cursor-not-allowed'
          }`}
        >
          {isBusy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>{t.evaluatingOutage}</span>
            </>
          ) : (
            <>
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              <span>{t.simulateOutageBtn}</span>
            </>
          )}
        </button>

        <button
          type="button"
          disabled={!isActive || isBusy}
          onClick={onSimulateHostFault}
          aria-label={t.simulateFaultBtn}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-3 py-2 text-xs font-semibold text-[var(--volti-ink-muted)] hover:border-[var(--volti-crimson)] hover:text-[var(--volti-ink)] disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--volti-crimson)] focus-visible:ring-offset-2"
        >
          <ZapOff className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t.simulateFaultBtn}</span>
        </button>

        <p className="text-xs text-[var(--volti-ink-muted)]">
          {isActive ? t.chaosActiveHint : t.chaosLockedHint}
        </p>
      </div>
    </div>
  );
}
