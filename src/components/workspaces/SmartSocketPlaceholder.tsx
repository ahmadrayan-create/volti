import { ShieldAlert, Lock } from 'lucide-react';

export function SmartSocketPlaceholder() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[var(--volti-amber)]">
            Workspace B · Digital Twin Hardware & Chaos Recovery
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--volti-ink)] sm:text-3xl text-balance">
            Smart Socket Digital Twin & Chaos Simulator
          </h1>
        </div>
        <p className="text-sm text-[var(--volti-ink-muted)]">
          Escrow Split: 85% Host Payout · 15% Platform Fee
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Smart Socket Telemetry Card */}
        <div className="rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] p-6 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--volti-border)] pb-4">
            <div>
              <h2 className="font-display text-base font-bold text-[var(--volti-ink)]">
                Smart Socket Adapter Twin — Standby
              </h2>
              <p className="mt-0.5 text-xs text-[var(--volti-ink-muted)]">
                Awaiting 4-digit PIN unlock from Agent 3 Escrow Guardian
              </p>
            </div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--volti-ink-muted)]">
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span className="font-mono-tabular">PIN: ----</span>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] p-4">
              <p className="text-xs text-[var(--volti-ink-muted)]">Line Voltage</p>
              <p className="mt-2 font-mono-tabular text-2xl font-bold text-[var(--volti-ink)]">
                0.0 V
              </p>
            </div>
            <div className="rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] p-4">
              <p className="text-xs text-[var(--volti-ink-muted)]">Charge Current</p>
              <p className="mt-2 font-mono-tabular text-2xl font-bold text-[var(--volti-ink)]">
                0.0 A
              </p>
            </div>
            <div className="rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] p-4">
              <p className="text-xs text-[var(--volti-ink-muted)]">Delivered Energy</p>
              <p className="mt-2 font-mono-tabular text-2xl font-bold text-[var(--volti-ink)]">
                0.00 kWh
              </p>
            </div>
            <div className="rounded-lg border border-[var(--volti-border)] bg-[var(--volti-surface-alt)] p-4">
              <p className="text-xs text-[var(--volti-ink-muted)]">Escrow Burn</p>
              <p className="mt-2 font-mono-tabular text-2xl font-bold text-[var(--volti-ink)]">
                Rs 0.00
              </p>
            </div>
          </div>

          <div className="mt-6 space-y-2">
            <div className="flex items-center justify-between text-xs text-[var(--volti-ink-muted)]">
              <span>Session Metering Progress</span>
              <span className="font-mono-tabular font-semibold text-[var(--volti-ink)]">
                0.00 / 0.00 kWh
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--volti-surface-alt)]">
              <div className="h-full w-0 bg-[var(--volti-emerald)]" />
            </div>
          </div>
        </div>

        {/* Chaos Simulator Panel with explicitly disabled button */}
        <div className="flex flex-col justify-between rounded-xl border border-[var(--volti-border)] bg-[var(--volti-surface)] p-6 lg:col-span-4">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--volti-ink)]">
              Autonomous Chaos Simulator
            </h2>
            <p className="mt-1.5 text-sm text-[var(--volti-ink-muted)]">
              Injects a sudden DISCO feeder trip during an active grid-tied session so Agent 3 refunds undelivered escrow and re-books a hybrid_storage host automatically.
            </p>
          </div>

          <div className="mt-6 border-t border-[var(--volti-border)] pt-5">
            <button
              type="button"
              disabled
              aria-disabled="true"
              title="Chaos simulator activates in Prompt 3 when an active escrow session is running"
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg border border-[var(--volti-crimson)]/40 bg-[var(--volti-surface-alt)] px-4 py-3 text-sm font-semibold text-[var(--volti-ink-muted)] opacity-60 cursor-not-allowed whitespace-nowrap"
            >
              <ShieldAlert className="h-4 w-4 text-[var(--volti-crimson)]" aria-hidden="true" />
              <span>Simulate Feeder Outage</span>
            </button>
            <p className="mt-2 text-xs text-[var(--volti-ink-muted)]">
              Disabled in Prompt 1 skeleton — wired to Agent 3 in Prompt 3.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
