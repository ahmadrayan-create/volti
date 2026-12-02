import { CheckCircle2, ClipboardCheck, RotateCcw, X } from 'lucide-react';

interface DemoClosingSummaryCardProps {
  metrics: {
    totalKwhDelivered: number;
    totalPkrMoved: number;
    realToolCallsCount: number;
    sessionsCount: number;
  };
  onReplay: () => void;
  onOpenJudgeProof: () => void;
  onExitDemo: () => void;
}

export function DemoClosingSummaryCard({
  metrics,
  onReplay,
  onOpenJudgeProof,
  onExitDemo,
}: DemoClosingSummaryCardProps) {
  return (
    <section
      aria-label="Demo closing summary"
      className="rounded-xl border-2 border-[var(--volti-emerald)] bg-[var(--volti-surface)] p-6 space-y-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[var(--volti-emerald)]">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>3-MINUTE STAGE RUN VERIFIED</span>
          </div>
          <h2 className="font-display text-2xl font-extrabold text-[var(--volti-ink)] text-balance">
            Your roof powers their ride.
          </h2>
          <p className="text-xs text-[var(--volti-ink-muted)]">
            Live autonomous dispatch, DISCO feeder outage rerouting, and rooftop P2P escrow reconciliation complete.
          </p>
        </div>

        <button
          type="button"
          onClick={onExitDemo}
          aria-label="Return to manual mode"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] px-3.5 py-2 text-xs font-semibold text-[var(--volti-ink)] whitespace-nowrap shrink-0"
        >
          <X className="h-4 w-4" aria-hidden="true" />
          <span>Return to Manual Mode</span>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-4">
          <p className="text-[11px] text-[var(--volti-ink-muted)]">Total kWh Delivered</p>
          <p className="mt-1 font-mono-tabular text-2xl font-extrabold text-[var(--volti-emerald)]">
            {metrics.totalKwhDelivered.toFixed(2)} kWh
          </p>
        </div>
        <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-4">
          <p className="text-[11px] text-[var(--volti-ink-muted)]">Total PKR Moved</p>
          <p className="mt-1 font-mono-tabular text-2xl font-extrabold text-[var(--volti-ink)]">
            Rs {metrics.totalPkrMoved.toFixed(2)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-4">
          <p className="text-[11px] text-[var(--volti-ink-muted)]">Real Agent Tool Calls</p>
          <p className="mt-1 font-mono-tabular text-2xl font-extrabold text-[var(--volti-emerald)]">
            {metrics.realToolCallsCount}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-bg)] p-4">
          <p className="text-[11px] text-[var(--volti-ink-muted)]">Escrow Sessions</p>
          <p className="mt-1 font-mono-tabular text-2xl font-extrabold text-[var(--volti-ink)]">
            {metrics.sessionsCount}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onReplay}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--volti-border-strong)] bg-[var(--volti-surface-alt)] px-4 py-2 text-xs font-bold text-[var(--volti-ink)]"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>Replay 3-Min Demo</span>
        </button>

        <button
          type="button"
          onClick={onOpenJudgeProof}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--volti-emerald-fill)] px-4 py-2 text-xs font-bold text-white"
        >
          <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
          <span>Open Judge Proof Mode (/judge-proof)</span>
        </button>
      </div>
    </section>
  );
}
