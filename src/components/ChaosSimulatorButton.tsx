import { ShieldAlert, Loader2, ZapOff } from 'lucide-react';
import type { EscrowSession, SolarHostWithFeeder } from '../../lib/types';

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
  const isActive = session?.status === 'active';

  return (
    <div className="flex flex-col justify-between rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] p-5 sm:p-6 space-y-5">
      <div className="space-y-3">
        <p className="text-xs font-bold uppercase tracking-wider text-[var(--volti-crimson)]">
          Judge Chaos Simulator
        </p>
        <h2 className="font-display text-lg font-bold text-[var(--volti-ink)]">
          Autonomous Grid-Trip Recovery
        </h2>
        <p className="text-sm text-[var(--volti-ink-muted)] leading-relaxed">
          Injects a sudden DISCO feeder outage onto{' '}
          <span className="font-mono-tabular font-semibold text-[var(--volti-ink)]">
            {host?.feeder_code ?? 'MEPCO-F14'}
          </span>
          . Agent 3 inspects inverter class: if{' '}
          <span className="font-mono-tabular text-[var(--volti-emerald)]">
            hybrid_storage
          </span>
          , it proves outage immunity; if{' '}
          <span className="font-mono-tabular text-[var(--volti-amber)]">
            grid_tied
          </span>
          , it reconciles partial escrow and autonomously re-books the nearest hybrid host.
        </p>
      </div>

      <div className="space-y-3 border-t border-[var(--volti-border)] pt-4">
        <button
          type="button"
          disabled={!isActive || isBusy}
          onClick={onSimulateFeederOutage}
          className={`inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-extrabold transition-all whitespace-nowrap ${
            isActive && !isBusy
              ? 'bg-red-600 text-white hover:bg-red-700 active:scale-[0.98]'
              : 'border border-[var(--volti-crimson)]/40 bg-[var(--volti-surface-alt)] text-[var(--volti-ink-muted)] opacity-55 cursor-not-allowed'
          }`}
        >
          {isBusy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Agent 3 Evaluating Outage…</span>
            </>
          ) : (
            <>
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              <span>Simulate Feeder Outage / Grid Trip</span>
            </>
          )}
        </button>

        <button
          type="button"
          disabled={!isActive || isBusy}
          onClick={onSimulateHostFault}
          className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] px-3 py-2 text-xs font-semibold text-[var(--volti-ink-muted)] hover:border-[var(--volti-crimson)] hover:text-[var(--volti-ink)] disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <ZapOff className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Simulate Host / Earthing Fault (Test Refund)</span>
        </button>

        <p className="text-xs text-[var(--volti-ink-muted)]">
          {isActive
            ? 'Session is active — click red trigger to run Agent 3 chaos recovery.'
            : 'Enabled once the rider enters the 4-digit PIN and session status is active.'}
        </p>
      </div>
    </div>
  );
}
